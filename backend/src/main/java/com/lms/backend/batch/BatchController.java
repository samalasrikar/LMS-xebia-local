package com.lms.backend.batch;

import com.lms.backend.common.ApiResponse;
import com.lms.backend.trainer.TrainerAssignmentService;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.BatchCourseTrainersWorkspaceResponse;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.CourseTrainersUpdateRequest;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/batches")
public class BatchController {

    private final BatchService batchService;
    private final TrainerAssignmentService trainerAssignmentService;

    public BatchController(BatchService batchService, TrainerAssignmentService trainerAssignmentService) {
        this.batchService = batchService;
        this.trainerAssignmentService = trainerAssignmentService;
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ApiResponse<String>> handleValidation(IllegalArgumentException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(new ApiResponse<>(ex.getMessage()));
    }

    @GetMapping
    public ApiResponse<?> getBatches(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "name") String sortBy,
            @RequestParam(defaultValue = "asc") String sortDir,
            @RequestParam(defaultValue = "false") boolean all) {

        Sort sort = sortDir.equalsIgnoreCase("desc")
                ? Sort.by(sortBy).descending()
                : Sort.by(sortBy).ascending();

        if (all) {
            return new ApiResponse<>(batchService.getBatches(q, status, sort));
        }

        Pageable pageable = PageRequest.of(page, size, sort);
        return new ApiResponse<>(batchService.getBatchesPaginated(q, status, pageable));
    }

    @GetMapping("/stats")
    public ApiResponse<Map<String, Object>> getBatchStats() {
        return new ApiResponse<>(batchService.getBatchStats());
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<Batch>> getBatchById(@PathVariable @NonNull String id) {
        return batchService.getBatchById(id)
                .map(batch -> ResponseEntity.ok(new ApiResponse<>(batch)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Batch>> createBatch(@RequestBody Batch batch) {
        Batch created = batchService.createBatch(batch);
        return ResponseEntity.status(HttpStatus.CREATED).body(new ApiResponse<>(created));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Batch>> updateBatch(@PathVariable @NonNull String id, @RequestBody Batch batch) {
        return batchService.updateBatch(id, batch)
                .map(updated -> ResponseEntity.ok(new ApiResponse<>(updated)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Boolean>> deleteBatch(@PathVariable @NonNull String id) {
        boolean deleted = batchService.deleteBatch(id);
        if (deleted) {
            return ResponseEntity.ok(new ApiResponse<>(true));
        } else {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        }
    }

    @GetMapping("/{id}/trainer-assignments")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<BatchCourseTrainersWorkspaceResponse>> getBatchTrainerAssignments(
            @PathVariable @NonNull String id) {
        return ResponseEntity.ok(new ApiResponse<>(trainerAssignmentService.getBatchCourseTrainersWorkspace(id)));
    }

    @PutMapping("/{id}/courses/{courseId}/trainers")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<BatchCourseTrainersWorkspaceResponse>> assignTrainersToBatchCourse(
            @PathVariable @NonNull String id,
            @PathVariable @NonNull Long courseId,
            @RequestBody(required = false) CourseTrainersUpdateRequest request) {
        return ResponseEntity.ok(new ApiResponse<>(
                trainerAssignmentService.setTrainersForBatchCourse(
                        id,
                        courseId,
                        request != null ? request.trainerIds() : java.util.List.of())));
    }
}
