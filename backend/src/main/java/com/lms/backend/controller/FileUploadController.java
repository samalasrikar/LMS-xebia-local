package com.lms.backend.controller;

import com.lms.backend.enrolment.EnrolmentService;
import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.learning.content.ContentRepository;
import com.lms.backend.security.AuthContextUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@RestController
@CrossOrigin(origins = "*")
@Tag(name = "File Upload", description = "Protected file upload and delivery APIs")
public class FileUploadController {

    private final ContentRepository contentRepository;
    private final EnrolmentService enrolmentService;
    private final String uploadDir;

    public FileUploadController(
            ContentRepository contentRepository,
            EnrolmentService enrolmentService,
            @Value("${app.upload.dir:uploads}") String uploadDir) {
        this.contentRepository = contentRepository;
        this.enrolmentService = enrolmentService;
        this.uploadDir = uploadDir;
    }

    @Operation(summary = "Upload a file (image, PDF, video, etc.)")
    @PostMapping("/api/files/upload")
    @PreAuthorize("hasAnyRole('ADMIN', 'TRAINER')")
    public ResponseEntity<Map<String, String>> uploadFile(
            @RequestParam("file") MultipartFile file) throws IOException {

        if (file.isEmpty()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "File is empty"));
        }

        Path uploadPath = Paths.get(uploadDir).toAbsolutePath().normalize();
        Files.createDirectories(uploadPath);

        String originalFilename = file.getOriginalFilename();
        String extension = "";
        if (originalFilename != null && originalFilename.contains(".")) {
            extension = originalFilename.substring(originalFilename.lastIndexOf("."));
        }
        String uniqueFilename = UUID.randomUUID() + extension;

        Path targetPath = uploadPath.resolve(uniqueFilename).normalize();
        if (!targetPath.startsWith(uploadPath)) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "Invalid file path"));
        }

        try (InputStream inputStream = file.getInputStream()) {
            Files.copy(inputStream, targetPath, StandardCopyOption.REPLACE_EXISTING);
        }

        String fileUrl = "/uploads/" + uniqueFilename;
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(Map.of(
                        "url", fileUrl,
                        "filename", originalFilename != null ? originalFilename : uniqueFilename,
                        "size", String.valueOf(file.getSize())
                ));
    }

    @Operation(summary = "Serve protected uploaded file after authentication and enrolment verification")
    @GetMapping({"/api/files/{filename:.+}", "/uploads/{filename:.+}"})
    public ResponseEntity<Resource> serveProtectedFile(@PathVariable String filename) throws IOException {
        if (filename == null || filename.isBlank()) {
            throw new ResourceNotFoundException("File not found");
        }

        String safeName = Paths.get(filename).getFileName().toString();
        if (safeName.isBlank() || safeName.contains("..")) {
            throw new ResourceNotFoundException("Invalid file name");
        }

        Path uploadPath = Paths.get(uploadDir).toAbsolutePath().normalize();
        Path targetPath = uploadPath.resolve(safeName).normalize();
        if (!targetPath.startsWith(uploadPath) || !Files.isRegularFile(targetPath)) {
            throw new ResourceNotFoundException("Requested file does not exist");
        }

        if (!AuthContextUtils.isAdmin()) {
            List<Long> referencingCourseIds = contentRepository.findCourseIdsReferencingFile(
                    "%" + safeName.toLowerCase(Locale.ROOT) + "%");
            if (!referencingCourseIds.isEmpty()) {
                boolean allowed = false;
                for (Long cid : referencingCourseIds) {
                    if (enrolmentService.canCurrentUserAccessCourse(cid)) {
                        allowed = true;
                        break;
                    }
                }
                if (!allowed) {
                    throw new AccessDeniedException("You do not have active course access to view this media");
                }
            }
        }

        Resource resource = new UrlResource(Objects.requireNonNull(targetPath.toUri()));
        String detectedContentType = Files.probeContentType(targetPath);
        MediaType mediaType = detectedContentType != null
                ? MediaType.parseMediaType(detectedContentType)
                : MediaType.APPLICATION_OCTET_STREAM;

        return ResponseEntity.ok()
                .contentType(mediaType)
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + safeName.replace("\"", "") + "\"")
                .body(resource);
    }
}
