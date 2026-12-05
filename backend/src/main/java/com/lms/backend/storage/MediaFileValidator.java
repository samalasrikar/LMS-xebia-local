package com.lms.backend.storage;

import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import com.lms.backend.exception.BadRequestException;
import com.lms.backend.exception.ResourceNotFoundException;

/**
 * Centralizes upload filename sanitization, extension/MIME validation, and canonical key generation.
 */
@Component
public class MediaFileValidator {

    private static final Set<String> IMAGE_EXTENSIONS = Set.of(".jpg", ".jpeg", ".png", ".gif", ".webp");
    private static final Set<String> IMAGE_CONTENT_TYPES = Set.of(
            "image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp");

    private static final Set<String> VIDEO_EXTENSIONS = Set.of(".mp4", ".webm", ".mov", ".m4v", ".ogv", ".ogg", ".mkv");
    private static final Set<String> VIDEO_CONTENT_TYPES = Set.of(
            "video/mp4", "video/webm", "video/quicktime", "video/x-m4v", "video/ogg", "video/x-matroska");

    private static final Set<String> AUDIO_EXTENSIONS = Set.of(".mp3", ".wav", ".ogg", ".m4a", ".aac");
    private static final Set<String> AUDIO_CONTENT_TYPES = Set.of(
            "audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/ogg", "audio/mp4", "audio/aac", "audio/x-m4a");

    private static final Set<String> DOCUMENT_EXTENSIONS = Set.of(
            ".pdf", ".txt", ".csv", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx", ".zip");
    private static final Set<String> DOCUMENT_CONTENT_TYPES = Set.of(
            "application/pdf",
            "text/plain",
            "text/csv",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.ms-powerpoint",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "application/vnd.ms-excel",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/zip",
            "application/x-zip-compressed");

    private static final Map<String, String> EXTENSION_TO_DEFAULT_MIME = Map.ofEntries(
            Map.entry(".jpg", "image/jpeg"),
            Map.entry(".jpeg", "image/jpeg"),
            Map.entry(".png", "image/png"),
            Map.entry(".gif", "image/gif"),
            Map.entry(".webp", "image/webp"),
            Map.entry(".mp4", "video/mp4"),
            Map.entry(".webm", "video/webm"),
            Map.entry(".mov", "video/quicktime"),
            Map.entry(".m4v", "video/x-m4v"),
            Map.entry(".ogv", "video/ogg"),
            Map.entry(".mkv", "video/x-matroska"),
            Map.entry(".mp3", "audio/mpeg"),
            Map.entry(".wav", "audio/wav"),
            Map.entry(".ogg", "audio/ogg"),
            Map.entry(".m4a", "audio/mp4"),
            Map.entry(".aac", "audio/aac"),
            Map.entry(".pdf", "application/pdf"),
            Map.entry(".txt", "text/plain"),
            Map.entry(".csv", "text/csv"),
            Map.entry(".doc", "application/msword"),
            Map.entry(".docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
            Map.entry(".ppt", "application/vnd.ms-powerpoint"),
            Map.entry(".pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
            Map.entry(".xls", "application/vnd.ms-excel"),
            Map.entry(".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            Map.entry(".zip", "application/zip"));

    private final StorageProperties storageProperties;

    public MediaFileValidator(@NonNull StorageProperties storageProperties) {
        this.storageProperties = storageProperties;
    }

    public record ValidatedUpload(
            @NonNull String originalFilename,
            @NonNull String uniqueFilename,
            @NonNull String contentType,
            long sizeBytes) {
    }

    @NonNull
    public ValidatedUpload validateEventImage(@NonNull MultipartFile file) {
        if (file.isEmpty() || file.getSize() <= 0) {
            throw new BadRequestException("File is empty");
        }
        if (file.getSize() > storageProperties.getMaxImageBytes()) {
            throw new BadRequestException("File size exceeds the 5MB limit");
        }

        String originalName = safeOriginalFilename(file.getOriginalFilename(), "image.png");
        String extension = extractNormalizedExtension(originalName);
        String rawMime = normalizeMimeType(file.getContentType());

        boolean extAllowed = !extension.isEmpty() && IMAGE_EXTENSIONS.contains(extension);
        boolean mimeAllowed = rawMime != null && IMAGE_CONTENT_TYPES.contains(rawMime);

        // Reject mismatched extension or mismatched non-generic MIME (e.g. text/html disguised as .png).
        if ((!extension.isEmpty() && !extAllowed)
                || (rawMime != null && !"application/octet-stream".equals(rawMime) && !mimeAllowed)
                || (!extAllowed && !mimeAllowed)) {
            throw new BadRequestException("Only JPEG, PNG, GIF, and WEBP image files are allowed");
        }

        String resolvedExt = !extension.isEmpty() ? extension : defaultExtensionForImageMime(rawMime);
        String resolvedMime = resolveCanonicalContentType(rawMime, resolvedExt);
        String uniqueFilename = UUID.randomUUID() + resolvedExt;
        return new ValidatedUpload(originalName, uniqueFilename, resolvedMime, file.getSize());
    }

    @NonNull
    public ValidatedUpload validateGeneralUpload(
            @Nullable String rawFilename,
            @Nullable String rawContentType,
            long sizeBytes,
            @NonNull MediaCategory category) {
        if (sizeBytes <= 0) {
            throw new BadRequestException("File is empty");
        }
        long maxAllowed = category == MediaCategory.IMAGE
                ? storageProperties.getMaxImageBytes()
                : storageProperties.getMaxFileBytes();
        if (sizeBytes > maxAllowed) {
            long maxMb = Math.max(1L, maxAllowed / (1024L * 1024L));
            throw new BadRequestException("File size exceeds the maximum limit of " + maxMb + "MB");
        }

        String originalName = safeOriginalFilename(rawFilename, "upload.bin");
        String extension = extractNormalizedExtension(originalName);
        String normalizedMime = normalizeMimeType(rawContentType);

        if (extension.isEmpty()) {
            throw new BadRequestException("File must include a supported file extension");
        }
        if (!isExtensionAllowedForCategory(extension, category)) {
            throw new BadRequestException("Unsupported file type for " + category.name().toLowerCase(Locale.ROOT) + " upload: " + extension);
        }
        if (normalizedMime != null
                && !"application/octet-stream".equals(normalizedMime)
                && !isContentTypeAllowedForCategory(normalizedMime, category)) {
            throw new BadRequestException("Unsupported MIME type: " + normalizedMime);
        }

        String resolvedMime = resolveCanonicalContentType(normalizedMime, extension);
        String uniqueFilename = UUID.randomUUID() + extension;
        return new ValidatedUpload(originalName, uniqueFilename, resolvedMime, sizeBytes);
    }

    @NonNull
    public String sanitizeRequestedFilename(@Nullable String filename) {
        if (filename == null || filename.isBlank()) {
            throw new ResourceNotFoundException("File not found");
        }
        if (filename.contains("/") || filename.contains("\\") || filename.contains("..")) {
            throw new ResourceNotFoundException("Invalid file name");
        }
        Path fileNamePath = Paths.get(filename).getFileName();
        if (fileNamePath == null) {
            throw new ResourceNotFoundException("Invalid file name");
        }
        String safeName = fileNamePath.toString().trim();
        if (safeName.isBlank() || safeName.contains("..")) {
            throw new ResourceNotFoundException("Invalid file name");
        }
        return safeName;
    }

    @NonNull
    public String resolveContentTypeFromFilename(@NonNull String filename, @Nullable String detectedMime) {
        String normalized = normalizeMimeType(detectedMime);
        if (normalized != null && !"application/octet-stream".equals(normalized)) {
            return normalized;
        }
        String ext = extractNormalizedExtension(filename);
        String mapped = EXTENSION_TO_DEFAULT_MIME.get(ext);
        return mapped != null ? mapped : "application/octet-stream";
    }

    private static boolean isExtensionAllowedForCategory(@NonNull String extension, @NonNull MediaCategory category) {
        return switch (category) {
            case IMAGE -> IMAGE_EXTENSIONS.contains(extension);
            case VIDEO -> VIDEO_EXTENSIONS.contains(extension);
            case AUDIO -> AUDIO_EXTENSIONS.contains(extension);
            case DOCUMENT -> DOCUMENT_EXTENSIONS.contains(extension);
            case GENERAL -> IMAGE_EXTENSIONS.contains(extension)
                    || VIDEO_EXTENSIONS.contains(extension)
                    || AUDIO_EXTENSIONS.contains(extension)
                    || DOCUMENT_EXTENSIONS.contains(extension);
        };
    }

    private static boolean isContentTypeAllowedForCategory(@NonNull String mime, @NonNull MediaCategory category) {
        return switch (category) {
            case IMAGE -> IMAGE_CONTENT_TYPES.contains(mime);
            case VIDEO -> VIDEO_CONTENT_TYPES.contains(mime);
            case AUDIO -> AUDIO_CONTENT_TYPES.contains(mime);
            case DOCUMENT -> DOCUMENT_CONTENT_TYPES.contains(mime);
            case GENERAL -> IMAGE_CONTENT_TYPES.contains(mime)
                    || VIDEO_CONTENT_TYPES.contains(mime)
                    || AUDIO_CONTENT_TYPES.contains(mime)
                    || DOCUMENT_CONTENT_TYPES.contains(mime);
        };
    }

    @NonNull
    private static String safeOriginalFilename(@Nullable String rawFilename, @NonNull String fallback) {
        if (rawFilename == null || rawFilename.isBlank()) {
            return fallback;
        }
        String normalized = rawFilename.replace('\\', '/');
        int lastSlash = normalized.lastIndexOf('/');
        String leaf = lastSlash >= 0 ? normalized.substring(lastSlash + 1) : normalized;
        leaf = leaf.trim();
        return leaf.isEmpty() ? fallback : leaf;
    }

    // JDK String.substring/toLowerCase lack @NonNull return annotations under Eclipse JDT.
    @SuppressWarnings("null")
    @NonNull
    private static String extractNormalizedExtension(@NonNull String filename) {
        int dot = filename.lastIndexOf('.');
        if (dot <= 0 || dot == filename.length() - 1) {
            return "";
        }
        return filename.substring(dot).toLowerCase(Locale.ROOT);
    }

    @Nullable
    private static String normalizeMimeType(@Nullable String rawMime) {
        if (rawMime == null || rawMime.isBlank()) {
            return null;
        }
        int semicolon = rawMime.indexOf(';');
        String base = semicolon >= 0 ? rawMime.substring(0, semicolon) : rawMime;
        String trimmed = base.trim().toLowerCase(Locale.ROOT);
        if ("image/jpg".equals(trimmed)) {
            return "image/jpeg";
        }
        return trimmed.isEmpty() ? null : trimmed;
    }

    @NonNull
    private static String resolveCanonicalContentType(@Nullable String normalizedMime, @NonNull String extension) {
        if (normalizedMime != null && !"application/octet-stream".equals(normalizedMime)) {
            return normalizedMime;
        }
        String mapped = EXTENSION_TO_DEFAULT_MIME.get(extension);
        return mapped != null ? mapped : "application/octet-stream";
    }

    @NonNull
    private static String defaultExtensionForImageMime(@Nullable String mime) {
        if (mime == null) {
            return ".png";
        }
        return switch (mime) {
            case "image/jpeg" -> ".jpg";
            case "image/gif" -> ".gif";
            case "image/webp" -> ".webp";
            default -> ".png";
        };
    }
}
