package com.lms.backend.security;

import com.lms.backend.exception.BadRequestException;
import org.springframework.lang.Nullable;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Shared password strength validation and cryptographically random temporary password generation.
 */
public final class PasswordPolicyUtils {

    public static final int MIN_PASSWORD_LENGTH = 12;
    public static final int MAX_PASSWORD_LENGTH = 72;

    private static final String UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final String LOWER = "abcdefghijkmnopqrstuvwxyz";
    private static final String DIGITS = "23456789";
    private static final String SYMBOLS = "@#$%&*!";
    private static final String ALL_ALLOWED = UPPER + LOWER + DIGITS + SYMBOLS;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private PasswordPolicyUtils() {
    }

    public static void validateNewPassword(
            @Nullable String newPassword,
            @Nullable String confirmPassword,
            @Nullable String currentEncodedPassword,
            @Nullable String phoneNumber,
            PasswordEncoder passwordEncoder) {
        if (newPassword == null || newPassword.isEmpty()) {
            throw new BadRequestException("New password is required");
        }
        if (newPassword.length() < MIN_PASSWORD_LENGTH) {
            throw new BadRequestException("New password must be at least " + MIN_PASSWORD_LENGTH + " characters long");
        }
        if (newPassword.length() > MAX_PASSWORD_LENGTH) {
            throw new BadRequestException("New password must not exceed " + MAX_PASSWORD_LENGTH + " characters");
        }
        if (confirmPassword == null || !newPassword.equals(confirmPassword)) {
            throw new BadRequestException("New password and confirmation password do not match");
        }
        if (currentEncodedPassword != null && passwordEncoder.matches(newPassword, currentEncodedPassword)) {
            throw new BadRequestException("New password must differ from your current or temporary password");
        }
        if (phoneNumber != null && !phoneNumber.isBlank() && newPassword.equals(phoneNumber.trim())) {
            throw new BadRequestException("New password must differ from your registered phone number");
        }
        boolean hasLetter = false;
        boolean hasDigit = false;
        for (int i = 0; i < newPassword.length(); i++) {
            char c = newPassword.charAt(i);
            if (Character.isLetter(c)) {
                hasLetter = true;
            } else if (Character.isDigit(c)) {
                hasDigit = true;
            }
        }
        if (!hasLetter || !hasDigit) {
            throw new BadRequestException("New password must contain both letters and numbers");
        }
    }

    public static String generateRandomTemporaryPassword() {
        int length = 14;
        List<Character> chars = new ArrayList<>(length);
        chars.add(pick(UPPER));
        chars.add(pick(UPPER));
        chars.add(pick(LOWER));
        chars.add(pick(LOWER));
        chars.add(pick(DIGITS));
        chars.add(pick(DIGITS));
        chars.add(pick(SYMBOLS));
        for (int i = chars.size(); i < length; i++) {
            chars.add(pick(ALL_ALLOWED));
        }
        Collections.shuffle(chars, SECURE_RANDOM);
        StringBuilder sb = new StringBuilder(length);
        for (Character c : chars) {
            sb.append(c);
        }
        return sb.toString();
    }

    private static char pick(String pool) {
        return pool.charAt(SECURE_RANDOM.nextInt(pool.length()));
    }
}
