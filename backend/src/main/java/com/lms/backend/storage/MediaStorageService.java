package com.lms.backend.storage;

import java.io.IOException;
import java.io.InputStream;

import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;

import com.lms.backend.storage.MediaStorageModels.MediaAccessUrlResponse;
import com.lms.backend.storage.MediaStorageModels.MediaDownload;
import com.lms.backend.storage.MediaStorageModels.PresignedUploadResponse;
import com.lms.backend.storage.MediaStorageModels.StoredMediaResult;

/**
 * Abstraction for LMS media persistence and protected retrieval (Cloudflare R2 or local disk).
 */
public interface MediaStorageService {

    @NonNull
    String getProviderName();

    @NonNull
    StoredMediaResult store(
            @NonNull String filename,
            @NonNull InputStream content,
            long contentLength,
            @NonNull String contentType) throws IOException;

    @NonNull
    PresignedUploadResponse createPresignedUpload(
            @NonNull String filename,
            @NonNull String contentType,
            long sizeBytes);

    @NonNull
    MediaAccessUrlResponse createAccessUrl(@NonNull String filename);

    @NonNull
    MediaDownload load(@NonNull String filename, @Nullable String rangeHeader) throws IOException;
}
