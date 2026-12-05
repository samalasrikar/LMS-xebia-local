package com.lms.backend.storage;

import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.channels.SeekableByteChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.util.Objects;
import java.util.Optional;

import org.springframework.core.io.AbstractResource;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;

import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.storage.MediaRangeSupport.ResolvedByteRange;
import com.lms.backend.storage.MediaStorageModels.MediaAccessUrlResponse;
import com.lms.backend.storage.MediaStorageModels.MediaDownload;
import com.lms.backend.storage.MediaStorageModels.PresignedUploadResponse;
import com.lms.backend.storage.MediaStorageModels.StoredMediaResult;

/**
 * Local filesystem implementation of {@link MediaStorageService} used for local dev, tests,
 * and backward-compatible legacy media reads.
 */
public class LocalMediaStorageService implements MediaStorageService {

    private final Path uploadRoot;
    private final MediaFileValidator fileValidator;

    public LocalMediaStorageService(@NonNull String uploadDir, @NonNull MediaFileValidator fileValidator) {
        this.uploadRoot = Paths.get(uploadDir).toAbsolutePath().normalize();
        this.fileValidator = fileValidator;
    }

    @Override
    @NonNull
    public String getProviderName() {
        return "local";
    }

    @Override
    @NonNull
    public StoredMediaResult store(
            @NonNull String filename,
            @NonNull InputStream content,
            long contentLength,
            @NonNull String contentType) throws IOException {
        Files.createDirectories(uploadRoot);
        Path targetPath = resolveSafePath(filename);
        Files.copy(content, targetPath, StandardCopyOption.REPLACE_EXISTING);
        long storedSize = Files.size(targetPath);
        return new StoredMediaResult(
                filename,
                "/uploads/" + filename,
                filename,
                contentType,
                storedSize,
                getProviderName());
    }

    @Override
    @NonNull
    public PresignedUploadResponse createPresignedUpload(
            @NonNull String filename,
            @NonNull String contentType,
            long sizeBytes) {
        return new PresignedUploadResponse(
                false,
                "POST",
                "/api/files/upload",
                "/uploads/" + filename,
                filename,
                filename,
                contentType,
                0L,
                getProviderName());
    }

    @Override
    @NonNull
    public MediaAccessUrlResponse createAccessUrl(@NonNull String filename) {
        resolveExistingFile(filename);
        return new MediaAccessUrlResponse(
                false,
                "/api/files/" + filename,
                filename,
                0L,
                getProviderName());
    }

    @Override
    @NonNull
    public MediaDownload load(@NonNull String filename, @Nullable String rangeHeader) throws IOException {
        Path targetPath = resolveExistingFile(filename);
        long totalLength = Files.size(targetPath);
        String detectedContentType = Files.probeContentType(targetPath);
        String resolvedContentType = fileValidator.resolveContentTypeFromFilename(filename, detectedContentType);
        MediaType mediaType = MediaType.parseMediaType(resolvedContentType);

        Optional<ResolvedByteRange> resolvedRange = MediaRangeSupport.resolve(rangeHeader, totalLength);
        if (resolvedRange.isPresent()) {
            ResolvedByteRange range = resolvedRange.get();
            Resource rangeResource = new LocalRangeResource(targetPath, range.start(), range.length());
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

        Resource resource = new UrlResource(Objects.requireNonNull(targetPath.toUri()));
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

    public boolean exists(@NonNull String filename) {
        Path targetPath = uploadRoot.resolve(filename).normalize();
        return targetPath.startsWith(uploadRoot) && Files.isRegularFile(targetPath);
    }

    @NonNull
    private Path resolveSafePath(@NonNull String filename) {
        Path targetPath = uploadRoot.resolve(filename).normalize();
        if (!targetPath.startsWith(uploadRoot)) {
            throw new ResourceNotFoundException("Invalid file path");
        }
        return targetPath;
    }

    @NonNull
    private Path resolveExistingFile(@NonNull String filename) {
        Path targetPath = resolveSafePath(filename);
        if (!Files.isRegularFile(targetPath)) {
            throw new ResourceNotFoundException("Requested file does not exist");
        }
        return targetPath;
    }

    private static final class LocalRangeResource extends AbstractResource {

        private final Path filePath;
        private final long start;
        private final long length;

        private LocalRangeResource(@NonNull Path filePath, long start, long length) {
            this.filePath = filePath;
            this.start = start;
            this.length = length;
        }

        @Override
        @NonNull
        public String getDescription() {
            return "Local file range [" + filePath.getFileName() + ":" + start + "+" + length + "]";
        }

        @Override
        public long contentLength() {
            return length;
        }

        @Override
        @NonNull
        public InputStream getInputStream() throws IOException {
            SeekableByteChannel channel = Files.newByteChannel(filePath, StandardOpenOption.READ);
            try {
                channel.position(start);
                return new BoundedChannelInputStream(channel, length);
            } catch (IOException | RuntimeException ex) {
                channel.close();
                throw ex;
            }
        }
    }

    private static final class BoundedChannelInputStream extends InputStream {

        private final SeekableByteChannel channel;
        private long remaining;

        private BoundedChannelInputStream(@NonNull SeekableByteChannel channel, long length) {
            this.channel = channel;
            this.remaining = length;
        }

        @Override
        public int read() throws IOException {
            if (remaining <= 0L) {
                return -1;
            }
            ByteBuffer single = ByteBuffer.allocate(1);
            int bytesRead = channel.read(single);
            if (bytesRead <= 0) {
                remaining = 0L;
                return -1;
            }
            remaining--;
            return single.get(0) & 0xFF;
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            if (len == 0) {
                return 0;
            }
            if (remaining <= 0L) {
                return -1;
            }
            int toRead = (int) Math.min(len, remaining);
            ByteBuffer buffer = ByteBuffer.wrap(b, off, toRead);
            int bytesRead = channel.read(buffer);
            if (bytesRead <= 0) {
                remaining = 0L;
                return -1;
            }
            remaining -= bytesRead;
            return bytesRead;
        }

        @Override
        public void close() throws IOException {
            channel.close();
        }
    }
}
