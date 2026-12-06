package com.lms.backend.storage;

import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;

/**
 * Shared DTOs and value types for LMS media storage operations.
 */
public final class MediaStorageModels {

    private MediaStorageModels() {
    }

    public record StoredMediaResult(
            @NonNull String filename,
            @NonNull String url,
            @NonNull String objectKey,
            @NonNull String contentType,
            long size,
            @NonNull String storageProvider) {
    }

    public record PresignedUploadRequest(
            @NotBlank(message = "Filename is required") String filename,
            @Nullable String contentType,
            @Positive(message = "File size must be positive") long sizeBytes,
            @Nullable String category,
            @Nullable Long courseId) {
        public PresignedUploadRequest(
                @NotBlank(message = "Filename is required") String filename,
                @Nullable String contentType,
                @Positive(message = "File size must be positive") long sizeBytes,
                @Nullable String category) {
            this(filename, contentType, sizeBytes, category, null);
        }
    }

    public record PresignedUploadResponse(
            boolean directUpload,
            @NonNull String method,
            @NonNull String uploadUrl,
            @NonNull String url,
            @NonNull String objectKey,
            @NonNull String filename,
            @NonNull String contentType,
            long expiresInSeconds,
            @NonNull String storageProvider) {
    }

    public record MediaAccessUrlResponse(
            boolean presigned,
            @NonNull String url,
            @NonNull String filename,
            long expiresInSeconds,
            @NonNull String storageProvider) {
    }

    public record MediaDownload(
            @NonNull Resource resource,
            @NonNull MediaType mediaType,
            long contentLength,
            long totalLength,
            boolean partial,
            long rangeStart,
            long rangeLength,
            @Nullable String contentRange) {
    }
}
