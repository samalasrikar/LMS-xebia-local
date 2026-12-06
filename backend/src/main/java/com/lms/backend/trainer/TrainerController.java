package com.lms.backend.trainer;

import com.lms.backend.common.ApiResponse;
import com.lms.backend.security.PasswordResetAudit;
import com.lms.backend.security.dto.AccountStatusRequest;
import com.lms.backend.student.dto.PasswordResetResponse;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.BatchCourseAssignmentUpdateRequest;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.CourseContentPermissionRequest;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.TrainerAssignmentConflictsResponse;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.TrainerAssignmentsBulkUpdateRequest;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.TrainerAssignmentsWorkspaceResponse;
import com.lms.backend.trainer.dto.TrainerRequest;
import com.lms.backend.trainer.dto.TrainerResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/trainers")
public class TrainerController {

    private final TrainerService trainerService;
    private final TrainerAssignmentService trainerAssignmentService;

    public TrainerController(TrainerService trainerService, TrainerAssignmentService trainerAssignmentService) {
        this.trainerService = trainerService;
        this.trainerAssignmentService = trainerAssignmentService;
    }

    @GetMapping
    public ApiResponse<?> getAllTrainers(
            @RequestParam(required = false) @Nullable String q,
            @RequestParam(required = false) @Nullable String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "name") String sortBy,
            @RequestParam(defaultValue = "asc") String sortDir,
            @RequestParam(defaultValue = "false") boolean all) {

        Sort sort = sortDir.equalsIgnoreCase("desc")
                ? Sort.by(sortBy).descending()
                : Sort.by(sortBy).ascending();

        if (all) {
            return new ApiResponse<>(trainerService.getTrainers(q, status, sort));
        }

        Pageable pageable = PageRequest.of(page, size, sort);
        return new ApiResponse<>(trainerService.getTrainersPaginated(q, status, pageable));
    }

    @GetMapping("/stats")
    public ApiResponse<Map<String, Object>> getTrainerStats() {
        return new ApiResponse<>(trainerService.getTrainerStats());
    }

    @GetMapping("/assignment-conflicts")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<TrainerAssignmentConflictsResponse>> getAssignmentConflicts() {
        return ResponseEntity.ok(new ApiResponse<>(trainerAssignmentService.getAssignmentConflicts()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<TrainerResponse>> getTrainerById(@PathVariable @NonNull String id) {
        return trainerService.getTrainerById(id)
                .map(trainer -> ResponseEntity.ok(new ApiResponse<>(trainer)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<TrainerResponse>> createTrainer(
            @Valid @RequestBody @NonNull TrainerRequest request) {
        TrainerResponse created = trainerService.createTrainer(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(new ApiResponse<>(created));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'TRAINER')")
    public ResponseEntity<ApiResponse<TrainerResponse>> updateTrainer(
            @PathVariable @NonNull String id,
            @Valid @RequestBody @NonNull TrainerRequest request) {
        return trainerService.updateTrainer(id, request)
                .map(updated -> ResponseEntity.ok(new ApiResponse<>(updated)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<TrainerResponse>> updateTrainerStatus(
            @PathVariable @NonNull String id,
            @Valid @RequestBody AccountStatusRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(
                trainerService.updateTrainerStatus(id, Boolean.TRUE.equals(request.getActive()))));
    }

    @PostMapping("/{id}/reset-password")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<PasswordResetResponse>> resetTrainerPassword(
            @PathVariable @NonNull String id) {
        return ResponseEntity.ok(new ApiResponse<>(trainerService.resetTrainerPassword(id)));
    }

    @GetMapping("/{id}/assignments")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<TrainerAssignmentsWorkspaceResponse>> getTrainerAssignments(
            @PathVariable @NonNull String id) {
        return ResponseEntity.ok(new ApiResponse<>(trainerAssignmentService.getTrainerAssignmentsWorkspace(id)));
    }

    @PutMapping("/{id}/assignments")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<TrainerAssignmentsWorkspaceResponse>> replaceTrainerAssignments(
            @PathVariable @NonNull String id,
            @RequestBody(required = false) @Nullable TrainerAssignmentsBulkUpdateRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(
                trainerAssignmentService.replaceTrainerAssignments(id, request != null ? request.batches() : List.of())));
    }

    @PutMapping("/{id}/assignments/batch/{batchId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<TrainerAssignmentsWorkspaceResponse>> setTrainerBatchCourses(
            @PathVariable @NonNull String id,
            @PathVariable @NonNull String batchId,
            @RequestBody(required = false) @Nullable BatchCourseAssignmentUpdateRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(
                trainerAssignmentService.setBatchCoursesForTrainer(
                        id, batchId, request != null ? request.courseIds() : List.of())));
    }

    @PatchMapping("/{id}/content-permission")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<TrainerResponse>> updateContentPermission(
            @PathVariable @NonNull String id,
            @RequestBody(required = false) @Nullable CourseContentPermissionRequest request) {
        boolean canEdit = request != null && Boolean.TRUE.equals(request.canEditCourseContent());
        return ResponseEntity.ok(new ApiResponse<>(trainerService.updateCourseContentEditPermission(id, canEdit)));
    }

    @PutMapping("/{id}/batches")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<TrainerResponse>> assignTrainerBatches(
            @PathVariable @NonNull String id,
            @RequestBody @Nullable BatchAssignmentRequest request) {
        List<String> batchIds = request != null ? request.batchIds() : null;
        return ResponseEntity.ok(new ApiResponse<>(trainerService.assignBatches(id, batchIds)));
    }

    @GetMapping("/{id}/password-reset-audits")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<PasswordResetAudit>>> getPasswordResetAudits(
            @PathVariable @NonNull String id) {
        return ResponseEntity.ok(new ApiResponse<>(trainerService.getPasswordResetAudits(id)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Boolean>> deleteTrainer(@PathVariable @NonNull String id) {
        boolean deleted = trainerService.deleteTrainer(id);
        if (deleted) {
            return ResponseEntity.ok(new ApiResponse<>(true));
        }
        return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
    }

    public record BatchAssignmentRequest(List<String> batchIds) {}
}
