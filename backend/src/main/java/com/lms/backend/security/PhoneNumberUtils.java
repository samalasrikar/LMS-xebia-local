package com.lms.backend.security;

import com.lms.backend.exception.BadRequestException;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;

import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Validates and normalizes Indian 10-digit mobile numbers stored as strings.
 */
public final class PhoneNumberUtils {

    private static final Pattern INDIAN_MOBILE_PATTERN = Pattern.compile("^[6-9]\\d{9}$");

    private PhoneNumberUtils() {
    }

    public static Optional<String> tryNormalizeIndianMobile(@Nullable String rawPhone) {
        if (rawPhone == null || rawPhone.isBlank() || rawPhone.contains("@")) {
            return Optional.empty();
        }
        String compact = rawPhone.replaceAll("[\\s\\-().]", "");
        if (compact.startsWith("+91")) {
            compact = compact.substring(3);
        } else if (compact.startsWith("91") && compact.length() == 12) {
            compact = compact.substring(2);
        } else if (compact.startsWith("0") && compact.length() == 11) {
            compact = compact.substring(1);
        }
        return INDIAN_MOBILE_PATTERN.matcher(compact).matches() ? Optional.of(compact) : Optional.empty();
    }

    @NonNull
    public static String normalizeIndianMobile(@Nullable String rawPhone) {
        if (rawPhone == null || rawPhone.isBlank()) {
            throw new BadRequestException("Phone number is required");
        }
        String normalized = tryNormalizeIndianMobile(rawPhone).orElse(null);
        if (normalized == null) {
            throw new BadRequestException("Enter a valid 10-digit Indian mobile number starting with 6-9");
        }
        return normalized;
    }
}
