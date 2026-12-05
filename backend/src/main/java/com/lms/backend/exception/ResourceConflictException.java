package com.lms.backend.exception;

import org.springframework.lang.Nullable;

public class ResourceConflictException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    @Nullable
    private final transient Object details;

    public ResourceConflictException(String message) {
        this(message, null);
    }

    public ResourceConflictException(String message, @Nullable Object details) {
        super(message);
        this.details = details;
    }

    @Nullable
    public Object getDetails() {
        return details;
    }
}
