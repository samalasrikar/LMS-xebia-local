package com.lms.backend.event;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.Map;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.lms.backend.common.ApiResponse;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.storage.MediaFileValidator;
import com.lms.backend.storage.MediaFileValidator.ValidatedUpload;
import com.lms.backend.storage.MediaStorageModels.StoredMediaResult;
import com.lms.backend.storage.MediaStorageService;

@RestController
@RequestMapping("/api/events")
public class EventController {

    private final EventService eventService;
    private final MediaStorageService mediaStorageService;
    private final MediaFileValidator mediaFileValidator;

    public EventController(
            @NonNull EventService eventService,
            @NonNull MediaStorageService mediaStorageService,
            @NonNull MediaFileValidator mediaFileValidator) {
        this.eventService = eventService;
        this.mediaStorageService = mediaStorageService;
        this.mediaFileValidator = mediaFileValidator;
    }

    @PostMapping("/upload-image")
    @PreAuthorize("hasAnyRole('ADMIN', 'TRAINER')")
    public ResponseEntity<ApiResponse<Map<String, String>>> uploadImage(
            @RequestParam("file") @NonNull MultipartFile file) {
        ValidatedUpload validated = mediaFileValidator.validateEventImage(file);
        try (InputStream inputStream = file.getInputStream()) {
            StoredMediaResult stored = mediaStorageService.store(
                    validated.uniqueFilename(),
                    inputStream,
                    validated.sizeBytes(),
                    validated.contentType());
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(new ApiResponse<>(Map.of(
                            "url", stored.url(),
                            "objectKey", stored.objectKey(),
                            "storageProvider", stored.storageProvider())));
        } catch (IOException e) {
            throw new BadRequestException("Upload failed: " + e.getMessage());
        }
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'TRAINER')")
    public ResponseEntity<ApiResponse<Event>> createEvent(@RequestBody Event event) {
        Event created = eventService.createEvent(event);
        return ResponseEntity.status(HttpStatus.CREATED).body(new ApiResponse<>(created));
    }

    @GetMapping
    public ApiResponse<Page<Event>> getEvents(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") @NonNull String sortBy,
            @RequestParam(defaultValue = "DESC") @NonNull String direction) {
        Sort sort = Sort.by(Sort.Direction.fromString(direction), sortBy);
        Pageable pageable = PageRequest.of(page, size, sort);
        return new ApiResponse<>(eventService.getEventsPaginated(pageable));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<Event>> getEventById(@PathVariable @NonNull String id) {
        return eventService.getEventById(id)
                .map(event -> ResponseEntity.ok(new ApiResponse<>(event)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'TRAINER')")
    public ResponseEntity<ApiResponse<Event>> updateEvent(@PathVariable @NonNull String id, @RequestBody Event event) {
        return eventService.updateEvent(id, event)
                .map(updated -> ResponseEntity.ok(new ApiResponse<>(updated)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'TRAINER')")
    public ResponseEntity<ApiResponse<Boolean>> deleteEvent(@PathVariable @NonNull String id) {
        boolean deleted = eventService.deleteEvent(id);
        if (deleted) {
            return ResponseEntity.ok(new ApiResponse<>(true));
        }
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ApiResponse<>(false));
    }

    @PostMapping("/{id}/register")
    public ResponseEntity<ApiResponse<EventRegistration>> registerStudent(
            @PathVariable @NonNull String id,
            @RequestParam(required = false) String studentId,
            @RequestBody(required = false) Map<String, String> body) {

        String targetStudentId = studentId;
        if ((targetStudentId == null || targetStudentId.trim().isEmpty()) && body != null) {
            targetStudentId = body.get("studentId");
        }
        if ((targetStudentId == null || targetStudentId.trim().isEmpty()) && AuthContextUtils.isAuthenticated()) {
            targetStudentId = AuthContextUtils.getCurrentUserId().orElse(null);
        }

        if (targetStudentId == null || targetStudentId.trim().isEmpty()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(new ApiResponse<>(null));
        }

        EventRegistration registration = eventService.registerStudent(id, targetStudentId);
        return ResponseEntity.status(HttpStatus.CREATED).body(new ApiResponse<>(registration));
    }

    @GetMapping("/{id}/my-registration")
    public ResponseEntity<ApiResponse<Map<String, Boolean>>> getMyRegistrationStatus(@PathVariable @NonNull String id) {
        boolean registered = eventService.isCurrentStudentRegistered(id);
        Map<String, Boolean> payload = new java.util.LinkedHashMap<>();
        payload.put("registered", registered);
        return ResponseEntity.ok(new ApiResponse<>(payload));
    }

    @GetMapping("/{id}/registrations")
    @PreAuthorize("hasAnyRole('ADMIN', 'TRAINER')")
    public ResponseEntity<ApiResponse<List<EventRegistrationDto>>> getRegistrations(@PathVariable @NonNull String id) {
        List<EventRegistrationDto> registrations = eventService.getRegistrationsForEvent(id);
        return ResponseEntity.ok(new ApiResponse<>(registrations));
    }
}
