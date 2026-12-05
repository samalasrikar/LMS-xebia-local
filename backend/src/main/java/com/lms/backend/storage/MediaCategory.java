package com.lms.backend.storage;

import java.util.Locale;

import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;

import com.lms.backend.exception.BadRequestException;

/**
 * Logical media categories supported by LMS upload endpoints.
 */
public enum MediaCategory {
    IMAGE,
    VIDEO,
    AUDIO,
    DOCUMENT,
    GENERAL;

    @NonNull
    public static MediaCategory fromRaw(@Nullable String raw) {
        if (raw == null || raw.isBlank()) {
            return GENERAL;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "IMAGE" -> IMAGE;
            case "VIDEO" -> VIDEO;
            case "AUDIO" -> AUDIO;
            case "DOCUMENT", "PDF", "FILE" -> DOCUMENT;
            case "GENERAL" -> GENERAL;
            default -> throw new BadRequestException("Unsupported media category: " + raw);
        };
    }
}
