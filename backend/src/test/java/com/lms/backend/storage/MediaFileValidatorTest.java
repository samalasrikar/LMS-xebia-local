package com.lms.backend.storage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import com.lms.backend.exception.BadRequestException;
import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.storage.MediaFileValidator.ValidatedUpload;

@SuppressWarnings("null")
class MediaFileValidatorTest {

    private final StorageProperties properties = new StorageProperties();
    private final MediaFileValidator validator = new MediaFileValidator(properties);

    @Test
    void validateEventImage_acceptsValidImageAndRejectsDisguisedScript() {
        MockMultipartFile validPng = new MockMultipartFile(
                "file", "event-banner.PNG", "image/png", "png-bytes".getBytes());
        ValidatedUpload validated = validator.validateEventImage(validPng);
        assertEquals("image/png", validated.contentType());
        assertTrue(validated.uniqueFilename().endsWith(".png"));

        MockMultipartFile disguisedHtml = new MockMultipartFile(
                "file", "payload.html", "image/png", "<script>alert(1)</script>".getBytes());
        assertThrows(BadRequestException.class, () -> validator.validateEventImage(disguisedHtml));
    }

    @Test
    void validateGeneralUpload_acceptsVideoAndImageAndRejectsExecutable() {
        ValidatedUpload video = validator.validateGeneralUpload(
                "lesson.mp4", null, 1024L, MediaCategory.VIDEO);
        assertEquals("video/mp4", video.contentType());
        assertTrue(video.uniqueFilename().endsWith(".mp4"));

        ValidatedUpload image = validator.validateGeneralUpload(
                "thumb.webp", "image/webp", 512L, MediaCategory.IMAGE);
        assertEquals("image/webp", image.contentType());
        assertTrue(image.uniqueFilename().endsWith(".webp"));

        assertThrows(BadRequestException.class, () ->
                validator.validateGeneralUpload("script.svg", "image/svg+xml", 128L, MediaCategory.IMAGE));
        assertThrows(BadRequestException.class, () ->
                validator.validateGeneralUpload("malware.exe", "application/octet-stream", 128L, MediaCategory.GENERAL));
    }

    @Test
    void sanitizeRequestedFilename_blocksTraversal() {
        assertEquals("video.mp4", validator.sanitizeRequestedFilename("video.mp4"));
        assertThrows(ResourceNotFoundException.class, () -> validator.sanitizeRequestedFilename("../secret.txt"));
        assertThrows(ResourceNotFoundException.class, () -> validator.sanitizeRequestedFilename("sub/file.png"));
        assertThrows(ResourceNotFoundException.class, () -> validator.sanitizeRequestedFilename(" "));
    }

    @Test
    void storageProperties_autoAndStrictModesBehaveCorrectly() {
        StorageProperties props = new StorageProperties();
        assertFalse(props.shouldUseR2());

        props.setProvider("r2");
        assertThrows(IllegalStateException.class, props::shouldUseR2);

        props.getR2().setAccountId("acct-123");
        props.getR2().setBucket("lms-media");
        props.getR2().setAccessKeyId("ak");
        props.getR2().setSecretAccessKey("sk");

        assertTrue(props.shouldUseR2());
        assertEquals("https://acct-123.r2.cloudflarestorage.com", props.resolveR2Endpoint());

        props.setProvider("local");
        assertFalse(props.shouldUseR2());

        props.setProvider("auto");
        assertTrue(props.shouldUseR2());
    }
}
