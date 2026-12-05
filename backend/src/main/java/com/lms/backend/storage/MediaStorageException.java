package com.lms.backend.storage;

import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;

/**
 * Domain exception indicating an upstream media storage failure without exposing raw credentials or internals.
 */
public class MediaStorageException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public MediaStorageException(@NonNull String message) {
        super(message);
    }

    public MediaStorageException(@NonNull String message, @Nullable Throwable cause) {
        super(message, cause);
    }
}
