package com.lms.backend.storage;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.InputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.storage.MediaStorageModels.MediaAccessUrlResponse;
import com.lms.backend.storage.MediaStorageModels.MediaDownload;
import com.lms.backend.storage.MediaStorageModels.PresignedUploadResponse;
import com.lms.backend.storage.MediaStorageModels.StoredMediaResult;

import software.amazon.awssdk.core.ResponseInputStream;
import software.amazon.awssdk.core.exception.SdkClientException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.http.AbortableInputStream;
import software.amazon.awssdk.http.SdkHttpFullRequest;
import software.amazon.awssdk.http.SdkHttpMethod;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectResponse;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectResponse;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

@ExtendWith(MockitoExtension.class)
@SuppressWarnings("null")
class R2MediaStorageServiceTest {

    @Mock
    private S3Client s3Client;

    @Mock
    private S3Presigner s3Presigner;

    @TempDir
    Path tempUploadDir;

    private StorageProperties properties;
    private MediaFileValidator validator;
    private LocalMediaStorageService localFallback;
    private R2MediaStorageService r2Service;

    @BeforeEach
    void setUp() {
        properties = new StorageProperties();
        properties.setProvider("r2");
        properties.getR2().setAccountId("acct-123");
        properties.getR2().setBucket("lms-media");
        properties.getR2().setAccessKeyId("ak");
        properties.getR2().setSecretAccessKey("sk");
        properties.getR2().setKeyPrefix("uploads");
        properties.getR2().setPresignTtlSeconds(600L);

        validator = new MediaFileValidator(properties);
        localFallback = new LocalMediaStorageService(tempUploadDir.toString(), validator);
        r2Service = new R2MediaStorageService(s3Client, s3Presigner, properties, validator, localFallback);
    }

    @Test
    void store_uploadsObjectToR2WithExpectedBucketAndPrefix() throws Exception {
        byte[] payload = "video-stream-bytes".getBytes(StandardCharsets.UTF_8);
        when(s3Client.putObject(any(PutObjectRequest.class), any(RequestBody.class)))
                .thenReturn(PutObjectResponse.builder().build());

        StoredMediaResult result = r2Service.store(
                "clip.mp4",
                new ByteArrayInputStream(payload),
                payload.length,
                "video/mp4");

        ArgumentCaptor<PutObjectRequest> captor = ArgumentCaptor.forClass(PutObjectRequest.class);
        verify(s3Client).putObject(captor.capture(), any(RequestBody.class));
        assertEquals("lms-media", captor.getValue().bucket());
        assertEquals("uploads/clip.mp4", captor.getValue().key());
        assertEquals("video/mp4", captor.getValue().contentType());
        assertEquals(payload.length, captor.getValue().contentLength());

        assertEquals("/uploads/clip.mp4", result.url());
        assertEquals("uploads/clip.mp4", result.objectKey());
        assertEquals("r2", result.storageProvider());
    }

    @Test
    void store_allowsMultiPassReadsForNonMarkableServletStreamsExceedingMarkLimit() throws Exception {
        byte[] payload = new byte[256 * 1024];
        for (int i = 0; i < payload.length; i++) {
            payload[i] = (byte) (i & 0xFF);
        }
        InputStream nonMarkableStream = new FilterInputStream(new ByteArrayInputStream(payload)) {
            @Override
            public boolean markSupported() {
                return false;
            }
        };

        when(s3Client.putObject(any(PutObjectRequest.class), any(RequestBody.class))).thenAnswer(inv -> {
            RequestBody body = inv.getArgument(1);
            // Simulate AWS SDK two-pass read: (1) SigV4 SHA-256 / checksum, (2) HTTP PUT body
            try (InputStream pass1 = body.contentStreamProvider().newStream()) {
                assertArrayEquals(payload, pass1.readAllBytes());
            }
            try (InputStream pass2 = body.contentStreamProvider().newStream()) {
                assertArrayEquals(payload, pass2.readAllBytes());
            }
            return PutObjectResponse.builder().build();
        });

        StoredMediaResult result = r2Service.store("banner.png", nonMarkableStream, payload.length, "image/png");
        assertEquals(payload.length, result.size());
        assertEquals("uploads/banner.png", result.objectKey());

        when(s3Client.putObject(any(PutObjectRequest.class), any(RequestBody.class)))
                .thenThrow(SdkClientException.create("R2 unreachable"));
        assertThrows(MediaStorageException.class, () ->
                r2Service.store("banner.png", new ByteArrayInputStream(payload), payload.length, "image/png"));
    }

    @Test
    void createPresignedUpload_respectsDirectUploadToggle() {
        properties.getR2().setDirectUploadEnabled(false);
        PresignedUploadResponse proxyMode = r2Service.createPresignedUpload("img.png", "image/png", 1024L);
        assertFalse(proxyMode.directUpload());
        assertEquals("POST", proxyMode.method());
        assertEquals("/api/files/upload", proxyMode.uploadUrl());
        assertEquals("/uploads/img.png", proxyMode.url());

        properties.getR2().setDirectUploadEnabled(true);
        PresignedPutObjectRequest sdkPresigned = PresignedPutObjectRequest.builder()
                .expiration(Instant.now().plusSeconds(600))
                .isBrowserExecutable(true)
                .signedHeaders(Map.of("content-type", java.util.List.of("video/mp4")))
                .httpRequest(SdkHttpFullRequest.builder()
                        .uri(URI.create("https://acct-123.r2.cloudflarestorage.com/lms-media/uploads/demo.mp4?X-Amz-Signature=sig"))
                        .method(SdkHttpMethod.PUT)
                        .build())
                .build();
        when(s3Presigner.presignPutObject(any(PutObjectPresignRequest.class))).thenReturn(sdkPresigned);

        PresignedUploadResponse directMode = r2Service.createPresignedUpload("demo.mp4", "video/mp4", 2048L);
        assertTrue(directMode.directUpload());
        assertEquals("PUT", directMode.method());
        assertTrue(directMode.uploadUrl().contains("r2.cloudflarestorage.com"));
        assertEquals(600L, directMode.expiresInSeconds());
        assertEquals("r2", directMode.storageProvider());
    }

    @Test
    void createAccessUrl_presignsR2ObjectAndFallsBackToLegacyLocalFile() throws Exception {
        when(s3Client.headObject(any(HeadObjectRequest.class)))
                .thenReturn(HeadObjectResponse.builder().contentLength(512L).contentType("video/mp4").build());

        PresignedGetObjectRequest sdkGet = PresignedGetObjectRequest.builder()
                .expiration(Instant.now().plusSeconds(600))
                .isBrowserExecutable(true)
                .signedHeaders(Map.of("host", java.util.List.of("acct-123.r2.cloudflarestorage.com")))
                .httpRequest(SdkHttpFullRequest.builder()
                        .uri(URI.create("https://acct-123.r2.cloudflarestorage.com/lms-media/uploads/lesson.mp4?X-Amz-Signature=get"))
                        .method(SdkHttpMethod.GET)
                        .build())
                .build();
        when(s3Presigner.presignGetObject(any(GetObjectPresignRequest.class))).thenReturn(sdkGet);

        MediaAccessUrlResponse r2Url = r2Service.createAccessUrl("lesson.mp4");
        assertTrue(r2Url.presigned());
        assertTrue(r2Url.url().contains("X-Amz-Signature=get"));
        assertEquals("r2", r2Url.storageProvider());

        // Missing from R2, present on local disk -> falls back cleanly to local endpoint
        Files.writeString(tempUploadDir.resolve("legacy.png"), "legacy-image");
        when(s3Client.headObject(any(HeadObjectRequest.class)))
                .thenThrow(NoSuchKeyException.builder().message("missing").build());

        MediaAccessUrlResponse localUrl = r2Service.createAccessUrl("legacy.png");
        assertFalse(localUrl.presigned());
        assertEquals("/api/files/legacy.png", localUrl.url());
        assertEquals("local", localUrl.storageProvider());

        assertThrows(ResourceNotFoundException.class, () -> r2Service.createAccessUrl("absent.mp4"));
    }

    @Test
    void load_supportsR2ByteRangeAndLocalByteRangeFallback() throws Exception {
        when(s3Client.headObject(any(HeadObjectRequest.class)))
                .thenReturn(HeadObjectResponse.builder().contentLength(10L).contentType("video/mp4").build());
        when(s3Client.getObject(any(GetObjectRequest.class)))
                .thenAnswer(inv -> new ResponseInputStream<>(
                        GetObjectResponse.builder().contentLength(4L).contentType("video/mp4").build(),
                        AbortableInputStream.create(new ByteArrayInputStream("0123".getBytes(StandardCharsets.UTF_8)))));

        MediaDownload r2Range = r2Service.load("lesson.mp4", "bytes=0-3");
        assertTrue(r2Range.partial());
        assertEquals("bytes 0-3/10", r2Range.contentRange());
        assertEquals(4L, r2Range.contentLength());
        try (InputStream is = r2Range.resource().getInputStream()) {
            assertArrayEquals("0123".getBytes(StandardCharsets.UTF_8), is.readAllBytes());
        }

        // Legacy local file range support
        Files.write(tempUploadDir.resolve("legacy.mp4"), "ABCDEFGHIJ".getBytes(StandardCharsets.UTF_8));
        when(s3Client.headObject(any(HeadObjectRequest.class)))
                .thenThrow(NoSuchKeyException.builder().message("missing").build());

        MediaDownload localRange = r2Service.load("legacy.mp4", "bytes=2-5");
        assertTrue(localRange.partial());
        assertEquals("bytes 2-5/10", localRange.contentRange());
        assertEquals(4L, localRange.contentLength());
        try (InputStream is = localRange.resource().getInputStream()) {
            assertArrayEquals("CDEF".getBytes(StandardCharsets.UTF_8), is.readAllBytes());
        }
    }
}
