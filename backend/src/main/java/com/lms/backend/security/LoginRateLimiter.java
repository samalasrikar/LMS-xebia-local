package com.lms.backend.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Bounded in-memory sliding-window login rate limiter keyed by client IP + normalized email.
 */
@Component
public class LoginRateLimiter {

    private static final int MAX_TRACKED_KEYS = 10_000;

    private final int maxFailedAttempts;
    private final long windowMs;
    private final Map<String, AttemptWindow> attempts = new ConcurrentHashMap<>();

    public LoginRateLimiter(
            @Value("${app.security.login-rate-limit.max-attempts:10}") int maxFailedAttempts,
            @Value("${app.security.login-rate-limit.window-minutes:15}") long windowMinutes) {
        this.maxFailedAttempts = Math.max(1, maxFailedAttempts);
        this.windowMs = Math.max(1L, windowMinutes) * 60_000L;
    }

    public boolean isBlocked(String clientIp, String normalizedEmail) {
        String key = buildKey(clientIp, normalizedEmail);
        AttemptWindow window = attempts.get(key);
        if (window == null) {
            return false;
        }
        long now = System.currentTimeMillis();
        synchronized (window) {
            if (now - window.windowStartMs > windowMs) {
                attempts.remove(key, window);
                return false;
            }
            return window.failures >= maxFailedAttempts;
        }
    }

    public void recordFailure(String clientIp, String normalizedEmail) {
        long now = System.currentTimeMillis();
        if (attempts.size() >= MAX_TRACKED_KEYS) {
            evictExpired(now);
            if (attempts.size() >= MAX_TRACKED_KEYS) {
                attempts.clear();
            }
        }
        String key = buildKey(clientIp, normalizedEmail);
        AttemptWindow window = attempts.computeIfAbsent(key, k -> new AttemptWindow(now));
        synchronized (window) {
            if (now - window.windowStartMs > windowMs) {
                window.windowStartMs = now;
                window.failures = 1;
            } else {
                window.failures++;
            }
        }
    }

    public void recordSuccess(String clientIp, String normalizedEmail) {
        attempts.remove(buildKey(clientIp, normalizedEmail));
    }

    private void evictExpired(long now) {
        attempts.entrySet().removeIf(entry -> {
            AttemptWindow w = entry.getValue();
            synchronized (w) {
                return now - w.windowStartMs > windowMs;
            }
        });
    }

    private static String buildKey(String clientIp, String normalizedEmail) {
        String safeIp = clientIp != null ? clientIp.trim() : "unknown";
        String safeEmail = normalizedEmail != null ? normalizedEmail.trim() : "";
        return safeIp + "|" + safeEmail;
    }

    private static final class AttemptWindow {
        private long windowStartMs;
        private int failures;

        private AttemptWindow(long windowStartMs) {
            this.windowStartMs = windowStartMs;
        }
    }
}
