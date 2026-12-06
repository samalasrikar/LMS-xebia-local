package com.lms.backend.student;

import java.util.List;
import java.util.Map;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import com.lms.backend.common.response.ApiResponse;
import com.lms.backend.common.response.ResponseBuilder;
import com.lms.backend.progress.LessonProgressService;
import com.lms.backend.progress.dto.LessonCompletionDto;
import com.lms.backend.progress.dto.StudentCourseProgressDto;
import com.lms.backend.progress.dto.StudentDashboardDto;
import com.lms.backend.progress.dto.StudentWorkspaceDto;
import com.lms.backend.security.PasswordResetAudit;
import com.lms.backend.student.dto.CertificateResponse;
import com.lms.backend.student.dto.GradeResponse;
import com.lms.backend.student.dto.LearnerRequest;
import com.lms.backend.student.dto.LearnerResponse;
import com.lms.backend.student.dto.LearnerStatusRequest;
import com.lms.backend.student.dto.PasswordResetResponse;
import com.lms.backend.student.dto.StudentAnalyticsResponse;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class StudentController {

    private final StudentService studentService;
    private final LearnerManagementService learnerManagementService;
    private final LessonProgressService lessonProgressService;

    @GetMapping("/api/student/dashboard")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<ApiResponse<StudentDashboardDto>> getStudentDashboard() {
        return ResponseEntity.ok(
                ResponseBuilder.success("Student dashboard loaded", lessonProgressService.getStudentDashboard(), 200));
    }

    @GetMapping("/api/student/courses")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<ApiResponse<List<StudentCourseProgressDto>>> getStudentCourses() {
        return ResponseEntity.ok(
                ResponseBuilder.success("Enrolled courses loaded", lessonProgressService.getEnrolledCourses(), 200));
    }

    @GetMapping("/api/student/progress")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<ApiResponse<List<StudentCourseProgressDto>>> getStudentProgress() {
        return ResponseEntity.ok(
                ResponseBuilder.success("Student progress loaded", lessonProgressService.getEnrolledCourses(), 200));
    }

    @GetMapping("/api/student/courses/{courseId}/workspace")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<ApiResponse<StudentWorkspaceDto>> getCourseWorkspace(@PathVariable @NonNull Long courseId) {
        return ResponseEntity.ok(
                ResponseBuilder.success("Course workspace loaded", lessonProgressService.getCourseWorkspace(courseId), 200));
    }

    @PostMapping("/api/student/lessons/{subModuleId}/access")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<ApiResponse<LessonCompletionDto>> recordLessonAccess(@PathVariable @NonNull Long subModuleId) {
        return ResponseEntity.ok(
                ResponseBuilder.success("Lesson access recorded", lessonProgressService.recordLessonAccess(subModuleId), 200));
    }

    @PostMapping("/api/student/lessons/{subModuleId}/complete")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<ApiResponse<LessonCompletionDto>> markLessonCompleted(
            @PathVariable @NonNull Long subModuleId,
            @RequestBody(required = false) LessonCompletionRequest request) {
        boolean completed = request == null || request.completed() == null || request.completed();
        return ResponseEntity.ok(
                ResponseBuilder.success("Lesson progress updated",
                        lessonProgressService.markLessonCompleted(subModuleId, completed), 200));
    }

    /* ─── Portal Analytics Endpoints ─── */

    @GetMapping("/api/student/grades")
    public ResponseEntity<ApiResponse<List<GradeResponse>>> getGrades(
            @RequestParam(required = false) String studentId) {
        return ResponseEntity.ok(
                ResponseBuilder.success(
                        "Student grades fetched successfully",
                        studentService.getGrades(studentId),
                        200
                )
        );
    }

    @GetMapping("/api/student/certificates")
    public ResponseEntity<ApiResponse<List<CertificateResponse>>> getCertificates(
            @RequestParam(required = false) String studentId) {
        return ResponseEntity.ok(
                ResponseBuilder.success(
                        "Student certificates fetched successfully",
                        studentService.getCertificates(studentId),
                        200
                )
        );
    }

    @GetMapping("/api/student/analytics")
    public ResponseEntity<ApiResponse<StudentAnalyticsResponse>> getAnalytics(
            @RequestParam(required = false) String studentId) {
        return ResponseEntity.ok(
                ResponseBuilder.success(
                        "Student analytics metrics fetched successfully",
                        studentService.getAnalytics(studentId),
                        200
                )
        );
    }

    /* ─── Roster/Directory Management Endpoints ─── */

    @GetMapping("/api/students")
    @PreAuthorize("hasAnyRole('ADMIN', 'TRAINER')")
    public com.lms.backend.common.ApiResponse<?> getStudents(
            @RequestParam(required = false) String batch,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String dept,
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
            return new com.lms.backend.common.ApiResponse<>(
                    learnerManagementService.getLearners(q, dept, batch, status, sort));
        }

        Pageable pageable = PageRequest.of(page, size, sort);
        return new com.lms.backend.common.ApiResponse<>(
                learnerManagementService.getLearnersPaginated(q, dept, batch, status, pageable));
    }

    @GetMapping("/api/students/stats")
    @PreAuthorize("hasAnyRole('ADMIN', 'TRAINER')")
    public com.lms.backend.common.ApiResponse<Map<String, Object>> getStudentStats() {
        return new com.lms.backend.common.ApiResponse<>(studentService.getStudentStats());
    }

    @GetMapping("/api/students/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'TRAINER', 'STUDENT')")
    public ResponseEntity<com.lms.backend.common.ApiResponse<LearnerResponse>> getStudentById(
            @PathVariable @NonNull String id) {
        return ResponseEntity.ok(new com.lms.backend.common.ApiResponse<>(learnerManagementService.getLearnerById(id)));
    }

    @PostMapping("/api/students")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<com.lms.backend.common.ApiResponse<LearnerResponse>> createStudent(
            @RequestBody @NonNull LearnerRequest request) {
        LearnerResponse created = learnerManagementService.createLearner(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(new com.lms.backend.common.ApiResponse<>(created));
    }

    @PutMapping("/api/students/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<com.lms.backend.common.ApiResponse<LearnerResponse>> updateStudent(
            @PathVariable @NonNull String id,
            @RequestBody @NonNull LearnerRequest request) {
        return ResponseEntity.ok(new com.lms.backend.common.ApiResponse<>(learnerManagementService.updateLearner(id, request)));
    }

    @PatchMapping("/api/students/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<com.lms.backend.common.ApiResponse<LearnerResponse>> updateStudentStatus(
            @PathVariable @NonNull String id,
            @Valid @RequestBody LearnerStatusRequest request) {
        LearnerResponse updated = learnerManagementService.updateLearnerStatus(id, Boolean.TRUE.equals(request.getActive()));
        return ResponseEntity.ok(new com.lms.backend.common.ApiResponse<>(updated));
    }

    @PostMapping("/api/students/{id}/reset-password")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<com.lms.backend.common.ApiResponse<PasswordResetResponse>> resetStudentPassword(
            @PathVariable @NonNull String id) {
        return ResponseEntity.ok(new com.lms.backend.common.ApiResponse<>(learnerManagementService.resetLearnerPassword(id)));
    }

    @PutMapping("/api/students/{id}/batches")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<com.lms.backend.common.ApiResponse<LearnerResponse>> assignStudentBatches(
            @PathVariable @NonNull String id,
            @RequestBody BatchAssignmentRequest request) {
        List<String> batchIds = request != null ? request.batchIds() : List.of();
        return ResponseEntity.ok(new com.lms.backend.common.ApiResponse<>(learnerManagementService.assignBatches(id, batchIds)));
    }

    @PutMapping("/api/students/{id}/courses")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<com.lms.backend.common.ApiResponse<LearnerResponse>> assignStudentCourses(
            @PathVariable @NonNull String id,
            @RequestBody CourseAssignmentRequest request) {
        List<Long> courseIds = request != null ? request.courseIds() : List.of();
        return ResponseEntity.ok(new com.lms.backend.common.ApiResponse<>(learnerManagementService.assignDirectCourses(id, courseIds)));
    }

    @GetMapping("/api/students/{id}/password-reset-audits")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<com.lms.backend.common.ApiResponse<List<PasswordResetAudit>>> getPasswordResetAudits(
            @PathVariable @NonNull String id) {
        return ResponseEntity.ok(new com.lms.backend.common.ApiResponse<>(learnerManagementService.getPasswordResetAudits(id)));
    }

    @DeleteMapping("/api/students/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<com.lms.backend.common.ApiResponse<Boolean>> deleteStudent(@PathVariable @NonNull String id) {
        boolean deleted = learnerManagementService.deleteLearner(id);
        if (deleted) {
            return ResponseEntity.ok(new com.lms.backend.common.ApiResponse<>(true));
        }
        return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
    }

    public record BatchAssignmentRequest(List<String> batchIds) {}

    public record CourseAssignmentRequest(List<Long> courseIds) {}

    public record LessonCompletionRequest(Boolean completed) {}
}
