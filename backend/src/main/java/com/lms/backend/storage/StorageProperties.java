package com.lms.backend.storage;

import java.util.Locale;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;

/**
 * Externalized media storage properties supporting local filesystem and Cloudflare R2 (S3 API).
 */
@ConfigurationProperties(prefix = "app.storage")
public class StorageProperties {

    private String provider = "auto";
    private long maxImageBytes = 5L * 1024L * 1024L;
    private long maxFileBytes = 200L * 1024L * 1024L;
    @NonNull
    private R2Properties r2 = new R2Properties();

    public String getProvider() {
        return provider != null && !provider.isBlank() ? provider.trim() : "auto";
    }

    public void setProvider(@Nullable String provider) {
        this.provider = provider != null ? provider : "auto";
    }

    public long getMaxImageBytes() {
        return maxImageBytes > 0 ? maxImageBytes : 5L * 1024L * 1024L;
    }

    public void setMaxImageBytes(long maxImageBytes) {
        this.maxImageBytes = maxImageBytes;
    }

    public long getMaxFileBytes() {
        return maxFileBytes > 0 ? maxFileBytes : 200L * 1024L * 1024L;
    }

    public void setMaxFileBytes(long maxFileBytes) {
        this.maxFileBytes = maxFileBytes;
    }

    @NonNull
    public R2Properties getR2() {
        return r2;
    }

    public void setR2(@Nullable R2Properties r2) {
        this.r2 = r2 != null ? r2 : new R2Properties();
    }

    public boolean isR2Configured() {
        return resolveR2Endpoint() != null
                && isNonBlank(r2.getBucket())
                && isNonBlank(r2.getAccessKeyId())
                && isNonBlank(r2.getSecretAccessKey());
    }

    public boolean shouldUseR2() {
        String normalized = getProvider().toLowerCase(Locale.ROOT);
        return switch (normalized) {
            case "local" -> false;
            case "auto" -> isR2Configured();
            case "r2" -> {
                if (!isR2Configured()) {
                    throw new IllegalStateException(
                            "app.storage.provider=r2 requires CLOUDFLARE_R2_BUCKET, CLOUDFLARE_R2_ACCESS_KEY_ID, "
                                    + "CLOUDFLARE_R2_SECRET_ACCESS_KEY, and CLOUDFLARE_R2_ACCOUNT_ID (or CLOUDFLARE_R2_ENDPOINT).");
                }
                yield true;
            }
            default -> throw new IllegalStateException(
                    "Unsupported app.storage.provider '" + provider + "'. Expected auto, local, or r2.");
        };
    }

    @Nullable
    public String resolveR2Endpoint() {
        String explicitEndpoint = r2.getEndpoint();
        if (explicitEndpoint != null && !explicitEndpoint.isBlank()) {
            return explicitEndpoint.trim();
        }
        String accountId = r2.getAccountId();
        if (accountId != null && !accountId.isBlank()) {
            return "https://" + accountId.trim() + ".r2.cloudflarestorage.com";
        }
        return null;
    }

    private static boolean isNonBlank(@Nullable String value) {
        return value != null && !value.isBlank();
    }

    public static class R2Properties {

        @Nullable
        private String accountId = "";

        @Nullable
        private String accessKeyId = "";

        @Nullable
        private String secretAccessKey = "";

        @Nullable
        private String bucket = "";

        @Nullable
        private String endpoint = "";

        private String keyPrefix = "uploads";
        private long presignTtlSeconds = 900L;
        private boolean directUploadEnabled = false;
        private long connectTimeoutSeconds = 10L;
        private long socketTimeoutSeconds = 120L;

        @Nullable
        public String getAccountId() {
            return accountId;
        }

        public void setAccountId(@Nullable String accountId) {
            this.accountId = accountId;
        }

        @Nullable
        public String getAccessKeyId() {
            return accessKeyId;
        }

        public void setAccessKeyId(@Nullable String accessKeyId) {
            this.accessKeyId = accessKeyId;
        }

        @Nullable
        public String getSecretAccessKey() {
            return secretAccessKey;
        }

        public void setSecretAccessKey(@Nullable String secretAccessKey) {
            this.secretAccessKey = secretAccessKey;
        }

        @Nullable
        public String getBucket() {
            return bucket;
        }

        public void setBucket(@Nullable String bucket) {
            this.bucket = bucket != null ? bucket.trim() : null;
        }

        @Nullable
        public String getEndpoint() {
            return endpoint;
        }

        public void setEndpoint(@Nullable String endpoint) {
            this.endpoint = endpoint;
        }

        @NonNull
        public String getKeyPrefix() {
            if (keyPrefix == null || keyPrefix.isBlank()) {
                return "";
            }
            String trimmed = keyPrefix.trim();
            while (trimmed.startsWith("/")) {
                trimmed = trimmed.substring(1);
            }
            while (trimmed.endsWith("/")) {
                trimmed = trimmed.substring(0, trimmed.length() - 1);
            }
            return trimmed;
        }

        public void setKeyPrefix(@Nullable String keyPrefix) {
            this.keyPrefix = keyPrefix != null ? keyPrefix : "";
        }

        public long getPresignTtlSeconds() {
            if (presignTtlSeconds < 1L) {
                return 60L;
            }
            return Math.min(presignTtlSeconds, 604800L);
        }

        public void setPresignTtlSeconds(long presignTtlSeconds) {
            this.presignTtlSeconds = presignTtlSeconds;
        }

        public boolean isDirectUploadEnabled() {
            return directUploadEnabled;
        }

        public void setDirectUploadEnabled(boolean directUploadEnabled) {
            this.directUploadEnabled = directUploadEnabled;
        }

        public long getConnectTimeoutSeconds() {
            return connectTimeoutSeconds > 0 ? connectTimeoutSeconds : 10L;
        }

        public void setConnectTimeoutSeconds(long connectTimeoutSeconds) {
            this.connectTimeoutSeconds = connectTimeoutSeconds;
        }

        public long getSocketTimeoutSeconds() {
            return socketTimeoutSeconds > 0 ? socketTimeoutSeconds : 120L;
        }

        public void setSocketTimeoutSeconds(long socketTimeoutSeconds) {
            this.socketTimeoutSeconds = socketTimeoutSeconds;
        }
    }
}
