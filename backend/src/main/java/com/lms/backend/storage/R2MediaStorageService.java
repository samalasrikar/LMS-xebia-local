package com.lms.backend.storage;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.core.io.AbstractResource;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;

import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.storage.MediaRangeSupport.ResolvedByteRange;
import com.lms.backend.storage.MediaStorageModels.MediaAccessUrlResponse;
import com.lms.backend.storage.MediaStorageModels.MediaDownload;
import com.lms.backend.storage.MediaStorageModels.PresignedUploadResponse;
import com.lms.backend.storage.MediaStorageModels.StoredMediaResult;

import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.http.ContentStreamProvider;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectResponse;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

/**
 * Cloudflare R2 (S3-compatible API) implementation of {@link MediaStorageService}.
 * Streams uploads and range downloads directly without heap-buffering full media blobs,
 * and falls back to {@link LocalMediaStorageService} on reads for pre-migration local files.
 */
public class R2MediaStorageService implements MediaStorageService, DisposableBean {

    private static final Logger log = LoggerFactory.getLogger(R2MediaStorageService.class);

    @NonNull
    private final S3Client s3Client;
    @NonNull
    private final S3Presigner s3Presigner;
    private final StorageProperties storageProperties;
    private final MediaFileValidator fileValidator;
    private final LocalMediaStorageService localFallback;

    public R2MediaStorageService(
            @NonNull S3Client s3Client,
            @NonNull S3Presigner s3Presigner,
            @NonNull StorageProperties storageProperties,
            @NonNull MediaFileValidator fileValidator,
            @NonNull LocalMediaStorageService localFallback) {
        this.s3Client = s3Client;
        this.s3Presigner = s3Presigner;
        this.storageProperties = storageProperties;
        this.fileValidator = fileValidator;
        this.localFallback = localFallback;
    }

    @Override
    @NonNull
    public String getProviderName() {
        return "r2";
    }

    @Override
    @NonNull
    public StoredMediaResult store(
            @NonNull String filename,
            @NonNull InputStream content,
            long contentLength,
            @NonNull String contentType) throws IOException {
        String bucket = requireBucket();
        String objectKey = buildObjectKey(filename);
        // Spool to a temp file so AWS SDK single-chunk SigV4 hashing, checksums, and retries can
        // re-read non-markable servlet streams (e.g. Tomcat ChannelInputStream) without 128KB limits or heap bloat.
        Path tempFile = Files.createTempFile("lms-r2-upload-", ".tmp");
        try (TempFileStreamProvider streamProvider = new TempFileStreamProvider(tempFile)) {
            Files.copy(content, tempFile, StandardCopyOption.REPLACE_EXISTING);
            long resolvedLength = Files.size(tempFile);
            PutObjectRequest putRequest = PutObjectRequest.builder()
                    .bucket(bucket)
                    .key(objectKey)
                    .contentType(contentType)
                    .contentLength(resolvedLength)
                    .build();
            s3Client.putObject(putRequest, RequestBody.fromContentProvider(streamProvider, resolvedLength, contentType));
            return new StoredMediaResult(
                    filename,
                    "/uploads/" + filename,
                    objectKey,
                    contentType,
                    resolvedLength,
                    getProviderName());
        } catch (UncheckedIOException ex) {
            IOException cause = ex.getCause();
            throw cause != null ? cause : new IOException("Failed to read staged upload stream", ex);
        } catch (SdkException ex) {
            log.error("Failed to store object '{}' in Cloudflare R2 bucket '{}'", objectKey, bucket, ex);
            throw new MediaStorageException("Failed to store media object in Cloudflare R2", ex);
        } finally {
            streamProviderDeleteQuietly(tempFile);
        }
    }

    @Override
    @NonNull
    public PresignedUploadResponse createPresignedUpload(
            @NonNull String filename,
            @NonNull String contentType,
            long sizeBytes) {
        String bucket = requireBucket();
        String objectKey = buildObjectKey(filename);
        StorageProperties.R2Properties r2 = storageProperties.getR2();
        if (!r2.isDirectUploadEnabled()) {
            return new PresignedUploadResponse(
                    false,
                    "POST",
                    "/api/files/upload",
                    "/uploads/" + filename,
                    objectKey,
                    filename,
                    contentType,
                    0L,
                    getProviderName());
        }

        long ttlSeconds = r2.getPresignTtlSeconds();
        try {
            PutObjectPresignRequest presignRequest = PutObjectPresignRequest.builder()
                    .signatureDuration(Duration.ofSeconds(ttlSeconds))
                    .putObjectRequest(builder -> builder
                            .bucket(bucket)
                            .key(objectKey)
                            .contentType(contentType)
                            .build())
                    .build();
            PresignedPutObjectRequest presigned = s3Presigner.presignPutObject(presignRequest);
            return new PresignedUploadResponse(
                    true,
                    "PUT",
                    urlToNonNullString(presigned.url()),
                    "/uploads/" + filename,
                    objectKey,
                    filename,
                    contentType,
                    ttlSeconds,
                    getProviderName());
        } catch (SdkException ex) {
            log.error("Failed to generate R2 presigned PUT URL for key '{}'", objectKey, ex);
            throw new MediaStorageException("Failed to prepare Cloudflare R2 upload URL", ex);
        }
    }

    @Override
    @NonNull
    public MediaAccessUrlResponse createAccessUrl(@NonNull String filename) {
        String bucket = requireBucket();
        String objectKey = buildObjectKey(filename);
        HeadObjectResponse head = headObjectOrNull(bucket, objectKey);
        if (head == null) {
            if (localFallback.exists(filename)) {
                return localFallback.createAccessUrl(filename);
            }
            throw new ResourceNotFoundException("Requested file does not exist");
        }

        long ttlSeconds = storageProperties.getR2().getPresignTtlSeconds();
        String contentType = fileValidator.resolveContentTypeFromFilename(filename, head.contentType());
        String disposition = "inline; filename=\"" + filename.replace("\"", "") + "\"";
        try {
            GetObjectPresignRequest presignRequest = GetObjectPresignRequest.builder()
                    .signatureDuration(Duration.ofSeconds(ttlSeconds))
                    .getObjectRequest(builder -> builder
                            .bucket(bucket)
                            .key(objectKey)
                            .responseContentType(contentType)
                            .responseContentDisposition(disposition)
                            .build())
                    .build();
            PresignedGetObjectRequest presigned = s3Presigner.presignGetObject(presignRequest);
            return new MediaAccessUrlResponse(
                    true,
                    urlToNonNullString(presigned.url()),
                    filename,
                    ttlSeconds,
                    getProviderName());
        } catch (SdkException ex) {
            log.error("Failed to generate R2 presigned GET URL for key '{}'", objectKey, ex);
            throw new MediaStorageException("Failed to generate Cloudflare R2 access URL", ex);
        }
    }

    @Override
    @NonNull
    public MediaDownload load(@NonNull String filename, @Nullable String rangeHeader) throws IOException {
        String bucket = requireBucket();
        String objectKey = buildObjectKey(filename);
        HeadObjectResponse head = headObjectOrNull(bucket, objectKey);
        if (head == null) {
            if (localFallback.exists(filename)) {
                return localFallback.load(filename, rangeHeader);
            }
            throw new ResourceNotFoundException("Requested file does not exist");
        }

        long totalLength = head.contentLength() != null ? head.contentLength() : 0L;
        String resolvedContentType = fileValidator.resolveContentTypeFromFilename(filename, head.contentType());
        MediaType mediaType = MediaType.parseMediaType(resolvedContentType);

        Optional<ResolvedByteRange> resolvedRange = MediaRangeSupport.resolve(rangeHeader, totalLength);
        if (resolvedRange.isPresent()) {
            ResolvedByteRange range = resolvedRange.get();
            GetObjectRequest getRequest = GetObjectRequest.builder()
                    .bucket(bucket)
                    .key(objectKey)
                    .range("bytes=" + range.start() + "-" + range.end())
                    .build();
            Resource rangeResource = new R2ObjectResource(s3Client, getRequest, range.length(), objectKey);
            return new MediaDownload(
                    rangeResource,
                    mediaType,
                    range.length(),
                    totalLength,
                    true,
                    range.start(),
                    range.length(),
                    range.contentRangeHeader());
        }

        GetObjectRequest getRequest = GetObjectRequest.builder()
                .bucket(bucket)
                .key(objectKey)
                .build();
        Resource resource = new R2ObjectResource(s3Client, getRequest, totalLength, objectKey);
        return new MediaDownload(
                resource,
                mediaType,
                totalLength,
                totalLength,
                false,
                0L,
                totalLength,
                null);
    }

    @Override
    public void destroy() {
        try {
            s3Presigner.close();
        } finally {
            s3Client.close();
        }
    }

    @Nullable
    private HeadObjectResponse headObjectOrNull(@NonNull String bucket, @NonNull String objectKey) {
        try {
            HeadObjectRequest request = HeadObjectRequest.builder()
                    .bucket(bucket)
                    .key(objectKey)
                    .build();
            return s3Client.headObject(request);
        } catch (NoSuchKeyException ex) {
            return null;
        } catch (S3Exception ex) {
            if (ex.statusCode() == 404) {
                return null;
            }
            log.error("R2 headObject failed for key '{}' in bucket '{}' (HTTP {})",
                    objectKey, bucket, ex.statusCode(), ex);
            throw new MediaStorageException("Failed to inspect media object in Cloudflare R2", ex);
        } catch (SdkException ex) {
            log.error("R2 headObject failed for key '{}' in bucket '{}'", objectKey, bucket, ex);
            throw new MediaStorageException("Failed to inspect media object in Cloudflare R2", ex);
        }
    }

    @NonNull
    String buildObjectKey(@NonNull String filename) {
        String prefix = storageProperties.getR2().getKeyPrefix();
        return prefix.isEmpty() ? filename : prefix + "/" + filename;
    }

    // AWS SDK PresignedRequest.url() and java.net.URL.toString() lack @NonNull annotations under Eclipse JDT.
    @SuppressWarnings("null")
    @NonNull
    private static String urlToNonNullString(java.net.URL url) {
        return url.toString();
    }

    @NonNull
    private String requireBucket() {
        String bucket = storageProperties.getR2().getBucket();
        if (bucket == null || bucket.isBlank()) {
            throw new IllegalStateException("Cloudflare R2 bucket name must be configured");
        }
        return bucket;
    }

    private static void streamProviderDeleteQuietly(@Nullable Path tempFile) {
        if (tempFile == null) {
            return;
        }
        try {
            Files.deleteIfExists(tempFile);
        } catch (IOException ex) {
            log.warn("Failed to delete temporary R2 upload staging file '{}'", tempFile, ex);
        }
    }

    private static final class TempFileStreamProvider implements ContentStreamProvider, AutoCloseable {

        private final Path filePath;
        @Nullable
        private InputStream currentStream;

        private TempFileStreamProvider(Path filePath) {
            this.filePath = filePath;
        }

        @Override
        public InputStream newStream() {
            closeCurrentStreamQuietly();
            try {
                InputStream opened = Files.newInputStream(filePath);
                this.currentStream = opened;
                return opened;
            } catch (IOException ex) {
                throw new UncheckedIOException(ex);
            }
        }

        @Override
        public void close() {
            closeCurrentStreamQuietly();
        }

        private void closeCurrentStreamQuietly() {
            InputStream stream = this.currentStream;
            this.currentStream = null;
            if (stream != null) {
                try {
                    stream.close();
                } catch (IOException ignored) {
                    // Best-effort stream close before temporary staging file removal.
                }
            }
        }
    }

    private static final class R2ObjectResource extends AbstractResource {

        @NonNull
        private final S3Client s3Client;
        private final GetObjectRequest getRequest;
        private final long contentLength;
        @NonNull
        private final String objectKey;

        private R2ObjectResource(
                @NonNull S3Client s3Client,
                GetObjectRequest getRequest,
                long contentLength,
                @NonNull String objectKey) {
            this.s3Client = s3Client;
            this.getRequest = getRequest;
            this.contentLength = contentLength;
            this.objectKey = objectKey;
        }

        @Override
        @NonNull
        public String getDescription() {
            return "Cloudflare R2 object [" + objectKey + "]";
        }

        @Override
        public long contentLength() {
            return contentLength;
        }

        // AWS SDK S3Client.getObject(GetObjectRequest) lacks @NonNull return annotation under Eclipse JDT.
        @SuppressWarnings("null")
        @Override
        @NonNull
        public InputStream getInputStream() throws IOException {
            try {
                return s3Client.getObject(getRequest);
            } catch (NoSuchKeyException ex) {
                throw new ResourceNotFoundException("Requested file does not exist");
            } catch (SdkException ex) {
                throw new IOException("Failed to stream object '" + objectKey + "' from Cloudflare R2", ex);
            }
        }
    }
}
