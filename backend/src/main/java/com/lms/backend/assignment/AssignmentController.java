package com.lms.backend.assignment;

import com.lms.backend.common.ApiResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.NonNull;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/assignments")
public class AssignmentController {

    @Autowired
    private AssignmentService assignmentService;

    @GetMapping
    public ApiResponse<List<Assignment>> getAssignments(@RequestParam(required = false) String studentId) {
        if (studentId != null && !studentId.trim().isEmpty()) {
            return new ApiResponse<>(assignmentService.getAssignmentsForStudent(studentId));
        }
        return new ApiResponse<>(assignmentService.getAllAssignments());
    }

    @GetMapping("/paginated")
    public ApiResponse<org.springframework.data.domain.Page<Assignment>> getAssignmentsPaginated(
            @RequestParam @NonNull String studentId,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        org.springframework.data.domain.Pageable pageable = org.springframework.data.domain.PageRequest.of(page, size);
        return new ApiResponse<>(assignmentService.getAssignmentsForStudentPaginated(studentId, q, status, pageable));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<Assignment>> getAssignmentById(@PathVariable @NonNull String id) {
        return assignmentService.getAssignmentById(id)
                .map(assignment -> ResponseEntity.ok(new ApiResponse<>(assignment)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @PostMapping
    public ResponseEntity<ApiResponse<Assignment>> createAssignment(@RequestBody Assignment assignment) {
        Assignment created = assignmentService.createAssignment(assignment);
        return ResponseEntity.status(HttpStatus.CREATED).body(new ApiResponse<>(created));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<Assignment>> updateAssignment(@PathVariable @NonNull String id, @RequestBody Assignment assignment) {
        return assignmentService.updateAssignment(id, assignment)
                .map(updated -> ResponseEntity.ok(new ApiResponse<>(updated)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Boolean>> deleteAssignment(@PathVariable @NonNull String id) {
        boolean deleted = assignmentService.deleteAssignment(id);
        if (deleted) {
            return ResponseEntity.ok(new ApiResponse<>(true));
        } else {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        }
    }

    @GetMapping("/student/{studentId}/stats")
    public ApiResponse<java.util.Map<String, Long>> getStudentAssignmentStats(@PathVariable @NonNull String studentId) {
        List<Assignment> assignments = assignmentService.getAssignmentsForStudent(studentId);
        long pending = assignments.stream()
                .filter(a -> "Pending".equalsIgnoreCase(a.getDisplayStatus())
                        || "Needs Revision".equalsIgnoreCase(a.getDisplayStatus())
                        || "Rejected".equalsIgnoreCase(a.getDisplayStatus()))
                .count();
        long submitted = assignments.stream()
                .filter(a -> "Submitted".equalsIgnoreCase(a.getDisplayStatus())
                        || "Resubmitted".equalsIgnoreCase(a.getDisplayStatus())
                        || "Under Review".equalsIgnoreCase(a.getDisplayStatus()))
                .count();
        long reviewed = assignments.stream()
                .filter(a -> "Reviewed".equalsIgnoreCase(a.getDisplayStatus()))
                .count();
        long rejected = assignments.stream()
                .filter(a -> "Rejected".equalsIgnoreCase(a.getDisplayStatus()))
                .count();
        long resubmitted = assignments.stream()
                .filter(a -> "Resubmitted".equalsIgnoreCase(a.getDisplayStatus()))
                .count();
        long underReview = assignments.stream()
                .filter(a -> "Under Review".equalsIgnoreCase(a.getDisplayStatus()))
                .count();
        long overdue = assignments.stream()
                .filter(a -> "Overdue".equalsIgnoreCase(a.getDisplayStatus()))
                .count();
        long lateSubmitted = assignments.stream()
                .filter(a -> "Late Submitted".equalsIgnoreCase(a.getDisplayStatus()))
                .count();

        java.util.Map<String, Long> stats = new java.util.HashMap<>();
        stats.put("pending", pending);
        stats.put("submitted", submitted);
        stats.put("reviewed", reviewed);
        stats.put("rejected", rejected);
        stats.put("resubmitted", resubmitted);
        stats.put("underReview", underReview);
        stats.put("overdue", overdue);
        stats.put("lateSubmitted", lateSubmitted);
        return new ApiResponse<>(stats);
    }
}
