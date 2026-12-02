package com.lms.backend.notification;

import com.lms.backend.common.ApiResponse;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.exception.ResourceNotFoundException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;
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

import java.util.Locale;
import java.util.Set;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private static final int MAX_PAGE_SIZE = 100;
    private static final Set<String> VALID_RECIPIENT_ROLES = Set.of("student", "trainer", "manager", "admin");
    private static final Set<String> VALID_CATEGORIES = Set.of("reminder", "system", "community");

    private final NotificationService service;

    public NotificationController(NotificationService service) {
        this.service = service;
    }

    /**
     * Retrieve paginated notifications scoped to the authenticated user
     * (admins may optionally query another role/userId).
     */
    @GetMapping
    public ApiResponse<Page<Notification>> getNotifications(
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String userId,
            @RequestParam(required = false) String category,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        if (page < 0) {
            throw new BadRequestException("Page index must be zero or greater");
        }
        int boundedSize = Math.max(1, Math.min(size, MAX_PAGE_SIZE));
        Pageable pageable = PageRequest.of(page, boundedSize, Sort.by(Sort.Direction.DESC, "createdAt"));
        return new ApiResponse<>(service.getNotifications(role, userId, category, pageable));
    }

    /**
     * Retrieve unread notification count scoped to the authenticated user.
     */
    @GetMapping("/unread-count")
    public ApiResponse<Long> getUnreadCount(
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String userId) {
        return new ApiResponse<>(service.getUnreadCount(role, userId));
    }

    /**
     * Create a notification targeting a user (restricted to Admin, Manager, or Trainer).
     */
    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TRAINER')")
    public ResponseEntity<ApiResponse<Notification>> createNotification(
            @Valid @RequestBody CreateNotificationRequest request) {
        String recipientRole = request.getRecipientRole().trim().toLowerCase(Locale.ROOT);
        if (!VALID_RECIPIENT_ROLES.contains(recipientRole)) {
            throw new BadRequestException("Invalid recipient role: " + request.getRecipientRole());
        }
        String category = request.getCategory().trim().toLowerCase(Locale.ROOT);
        if (!VALID_CATEGORIES.contains(category)) {
            throw new BadRequestException("Invalid notification category: " + request.getCategory());
        }

        String recipientId = request.getRecipientId().trim();
        String icon = (request.getIcon() != null && !request.getIcon().isBlank())
                ? request.getIcon().trim()
                : "Megaphone";
        String description = request.getDescription() != null ? request.getDescription().trim() : null;
        String targetType = (request.getTargetType() != null && !request.getTargetType().isBlank())
                ? request.getTargetType().trim()
                : null;
        String targetId = (request.getTargetId() != null && !request.getTargetId().isBlank())
                ? request.getTargetId().trim()
                : null;

        Notification created = service.createNotification(
                recipientId,
                recipientRole,
                category,
                icon,
                request.getTitle().trim(),
                description,
                targetType,
                targetId
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(new ApiResponse<>(created));
    }

    /**
     * Mark a single notification as read after verifying recipient ownership.
     */
    @PutMapping("/{id}/read")
    public ResponseEntity<ApiResponse<Notification>> markAsRead(@PathVariable @NonNull String id) {
        Notification updated = service.markAsRead(id)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found with ID: " + id));
        return ResponseEntity.ok(new ApiResponse<>(updated));
    }

    /**
     * Mark all notifications as read for the authenticated user.
     */
    @PutMapping("/mark-all-read")
    public ResponseEntity<ApiResponse<Void>> markAllRead(
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String userId) {
        service.markAllRead(role, userId);
        return ResponseEntity.ok(new ApiResponse<>(null));
    }

    /**
     * Delete a notification after verifying recipient ownership.
     */
    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteNotification(@PathVariable @NonNull String id) {
        service.deleteNotification(id);
        return ResponseEntity.ok(new ApiResponse<>(null));
    }

    @Data
    public static class CreateNotificationRequest {
        @NotBlank(message = "Recipient ID is required")
        @Size(max = 100, message = "Recipient ID must not exceed 100 characters")
        private String recipientId;

        @NotBlank(message = "Recipient role is required")
        @Size(max = 30, message = "Recipient role must not exceed 30 characters")
        private String recipientRole;

        @NotBlank(message = "Category is required")
        @Size(max = 50, message = "Category must not exceed 50 characters")
        private String category;

        @Size(max = 50, message = "Icon must not exceed 50 characters")
        private String icon;

        @NotBlank(message = "Title is required")
        @Size(max = 255, message = "Title must not exceed 255 characters")
        private String title;

        @Size(max = 1000, message = "Description must not exceed 1000 characters")
        private String description;

        @Size(max = 50, message = "Target type must not exceed 50 characters")
        private String targetType;

        @Size(max = 100, message = "Target ID must not exceed 100 characters")
        private String targetId;
    }
}
