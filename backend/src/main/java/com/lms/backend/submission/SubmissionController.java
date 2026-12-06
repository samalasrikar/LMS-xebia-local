package com.lms.backend.submission;

import com.lms.backend.common.ApiResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.NonNull;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.List;

@RestController
@RequestMapping("/api")
public class SubmissionController {

    @Autowired
    private SubmissionService submissionService;

    @GetMapping("/submissions")
    public ApiResponse<?> getSubmissions(
            @RequestParam(required = false) String assignmentId,
            @RequestParam(required = false) String batchId,
            @RequestParam(required = false) String courseId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        if (page != null || size != null) {
            int safePage = page != null ? Math.max(0, page) : 0;
            int safeSize = size != null ? Math.min(100, Math.max(1, size)) : 10;
            Pageable pageable = PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "submittedDateRaw", "id"));
            return new ApiResponse<>(submissionService.getSubmissionsPaginated(
                    assignmentId, batchId, courseId, status, q, pageable));
        }
        return new ApiResponse<>(submissionService.getSubmissions(assignmentId, batchId, courseId, status, q));
    }

    @GetMapping("/submissions/stats")
    public ApiResponse<Map<String, Object>> getGradebookStats(
            @RequestParam(required = false) String assignmentId,
            @RequestParam(required = false) String batchId,
            @RequestParam(required = false) String courseId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "false") boolean includeSubmittedKeys) {
        return new ApiResponse<>(submissionService.getGradebookStats(
                assignmentId, batchId, courseId, status, q, includeSubmittedKeys));
    }

    @GetMapping("/submissions/{id}")
    public ResponseEntity<ApiResponse<Submission>> getSubmissionById(@PathVariable @NonNull String id) {
        return submissionService.getSubmissionById(id)
                .map(submission -> ResponseEntity.ok(new ApiResponse<>(submission)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @GetMapping("/student/{studentId}/submissions")
    public ApiResponse<List<Submission>> getStudentSubmissions(@PathVariable String studentId) {
        return new ApiResponse<>(submissionService.getStudentSubmissions(studentId));
    }

    @PostMapping("/submissions/{id}/grade")
    public ResponseEntity<ApiResponse<Submission>> gradeSubmission(@PathVariable @NonNull String id, @RequestBody Submission gradeData) {
        return submissionService.gradeSubmission(id, gradeData)
                .map(graded -> ResponseEntity.ok(new ApiResponse<>(graded)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @PostMapping("/submissions/{id}/reject")
    public ResponseEntity<ApiResponse<Submission>> rejectSubmission(@PathVariable @NonNull String id, @RequestBody Submission gradeData) {
        return submissionService.rejectSubmission(id, gradeData)
                .map(rejected -> ResponseEntity.ok(new ApiResponse<>(rejected)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @PostMapping("/student/{studentId}/submit")
    public ResponseEntity<ApiResponse<Submission>> submitAssignment(@PathVariable @NonNull String studentId, @RequestBody Submission submissionData) {
        Submission created = submissionService.submitAssignment(studentId, submissionData);
        return ResponseEntity.status(HttpStatus.CREATED).body(new ApiResponse<>(created));
    }
}
