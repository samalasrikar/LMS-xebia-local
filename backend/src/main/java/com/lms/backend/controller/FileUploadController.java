package com.lms.backend.controller;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.lms.backend.common.response.ApiResponse;
import com.lms.backend.common.response.ResponseBuilder;
import com.lms.backend.enrolment.EnrolmentService;
import com.lms.backend.learning.CurriculumAccessGuard;
import com.lms.backend.learning.content.ContentRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.storage.MediaCategory;
import com.lms.backend.storage.MediaFileValidator;
import com.lms.backend.storage.MediaFileValidator.ValidatedUpload;
import com.lms.backend.storage.MediaStorageModels.MediaAccessUrlResponse;
import com.lms.backend.storage.MediaStorageModels.MediaDownload;
import com.lms.backend.storage.MediaStorageModels.PresignedUploadRequest;
import com.lms.backend.storage.MediaStorageModels.PresignedUploadResponse;
import com.lms.backend.storage.MediaStorageModels.StoredMediaResult;
import com.lms.backend.storage.MediaStorageService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@RestController
@CrossOrigin(origins = "*")
@Tag(name = "File Upload", description = "Protected file upload and delivery APIs (Cloudflare R2 & local)")
public class FileUploadController {

    private final ContentRepository contentRepository;
    private final EnrolmentService enrolmentService;
    private final MediaStorageService mediaStorageService;
    private final MediaFileValidator mediaFileValidator;
    private @Nullable CurriculumAccessGuard curriculumAccessGuard;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setCurriculumAccessGuard(@Nullable CurriculumAccessGuard curriculumAccessGuard) {
        this.curriculumAccessGuard = curriculumAccessGuard;
    }

    public FileUploadController(
            @NonNull ContentRepository contentRepository,
            @NonNull EnrolmentService enrolmentService,
            @NonNull MediaStorageService mediaStorageService,
            @NonNull MediaFileValidator mediaFileValidator) {
        this.contentRepository = contentRepository;
        this.enrolmentService = enrolmentService;
        this.mediaStorageService = mediaStorageService;
        this.mediaFileValidator = mediaFileValidator;
    }

    @Operation(summary = "Upload a file (image, PDF, video, audio, etc.)")
    @PostMapping("/api/files/upload")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TRAINER') and hasAuthority('PERM_COURSE_CONTENT_EDIT'))")
    public ResponseEntity<Map<String, String>> uploadFile(
            @RequestParam("file") @NonNull MultipartFile file,
            @RequestParam(value = "category", required = false) @Nullable String category,
            @RequestParam(value = "courseId", required = false) @Nullable Long courseId) throws IOException {
        enforceUploadPermission(courseId);

        ValidatedUpload validated = mediaFileValidator.validateGeneralUpload(
                file.getOriginalFilename(),
                file.getContentType(),
                file.getSize(),
                MediaCategory.fromRaw(category));

        StoredMediaResult stored;
        try (InputStream inputStream = file.getInputStream()) {
            stored = mediaStorageService.store(
                    validated.uniqueFilename(),
                    inputStream,
                    validated.sizeBytes(),
                    validated.contentType());
        }

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(Map.of(
                        "url", stored.url(),
                        "filename", validated.originalFilename(),
                        "size", String.valueOf(stored.size()),
                        "contentType", stored.contentType(),
                        "objectKey", stored.objectKey(),
                        "storageProvider", stored.storageProvider()));
    }

    @Operation(summary = "Create a short-lived presigned upload URL for direct browser-to-R2 media uploads")
    @PostMapping("/api/files/presign-upload")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('TRAINER') and hasAuthority('PERM_COURSE_CONTENT_EDIT'))")
    public ResponseEntity<ApiResponse<PresignedUploadResponse>> presignUpload(
            @Valid @RequestBody PresignedUploadRequest request) {
        enforceUploadPermission(request.courseId());
        ValidatedUpload validated = mediaFileValidator.validateGeneralUpload(
                request.filename(),
                request.contentType(),
                request.sizeBytes(),
                MediaCategory.fromRaw(request.category()));

        PresignedUploadResponse response = mediaStorageService.createPresignedUpload(
                validated.uniqueFilename(),
                validated.contentType(),
                validated.sizeBytes());

        return ResponseEntity.ok(ResponseBuilder.success("Upload URL generated", response, HttpStatus.OK.value()));
    }

    private void enforceUploadPermission(@Nullable Long courseId) {
        if (curriculumAccessGuard != null) {
            curriculumAccessGuard.verifyCanUploadCurriculumMedia(courseId);
            return;
        }
        AuthContextUtils.requireCourseContentEditIfAuthenticated();
    }

    @Operation(summary = "Obtain an authenticated playback or download URL (presigned R2 GET when active)")
    @GetMapping("/api/files/{filename}/access-url")
    public ResponseEntity<ApiResponse<MediaAccessUrlResponse>> getMediaAccessUrl(
            @PathVariable @NonNull String filename) {
        String safeName = mediaFileValidator.sanitizeRequestedFilename(filename);
        verifyCourseAccessIfReferenced(safeName);

        MediaAccessUrlResponse accessUrl = mediaStorageService.createAccessUrl(safeName);
        return ResponseEntity.ok(ResponseBuilder.success("Media access URL generated", accessUrl, HttpStatus.OK.value()));
    }

    @Operation(summary = "Serve protected uploaded file after authentication and enrolment verification")
    @GetMapping({"/api/files/{filename:.+}", "/uploads/{filename:.+}"})
    public ResponseEntity<org.springframework.core.io.Resource> serveProtectedFile(
            @PathVariable String filename,
            @RequestHeader(value = HttpHeaders.RANGE, required = false) @Nullable String rangeHeader) throws IOException {
        String safeName = mediaFileValidator.sanitizeRequestedFilename(filename);
        verifyCourseAccessIfReferenced(safeName);

        MediaDownload download = mediaStorageService.load(safeName, rangeHeader);
        ResponseEntity.BodyBuilder builder = download.partial()
                ? ResponseEntity.status(HttpStatus.PARTIAL_CONTENT)
                        .header(HttpHeaders.CONTENT_RANGE, download.contentRange())
                : ResponseEntity.ok();

        return builder
                .contentType(download.mediaType())
                .contentLength(download.contentLength())
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + safeName.replace("\"", "") + "\"")
                .body(download.resource());
    }

    private void verifyCourseAccessIfReferenced(@NonNull String safeName) {
        if (AuthContextUtils.isAdmin()) {
            return;
        }
        List<Long> referencingCourseIds = contentRepository.findCourseIdsReferencingFile(
                "%" + safeName.toLowerCase(Locale.ROOT) + "%");
        if (referencingCourseIds.isEmpty()) {
            return;
        }
        boolean allowed = false;
        for (Long cid : referencingCourseIds) {
            if (cid != null && enrolmentService.canCurrentUserAccessCourse(cid)) {
                allowed = true;
                break;
            }
        }
        if (!allowed) {
            throw new AccessDeniedException("You do not have active course access to view this media");
        }
    }
}
