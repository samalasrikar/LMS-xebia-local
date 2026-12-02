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
import com.lms.backend.student.dto.CertificateResponse;
import com.lms.backend.student.dto.GradeResponse;
import com.lms.backend.student.dto.StudentAnalyticsResponse;

import lombok.RequiredArgsConstructor;

@RestController
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class StudentController {

    private final StudentService studentService;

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
    public com.lms.backend.common.ApiResponse<?> getStudents(
            @RequestParam(required = false) String batch,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String dept,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "name") String sortBy,
            @RequestParam(defaultValue = "asc") String sortDir,
            @RequestParam(defaultValue = "false") boolean all) {

        Sort sort = sortDir.equalsIgnoreCase("desc")
                ? Sort.by(sortBy).descending()
                : Sort.by(sortBy).ascending();

        if (all) {
            return new com.lms.backend.common.ApiResponse<>(studentService.getStudents(q, dept, batch, sort));
        }

        Pageable pageable = PageRequest.of(page, size, sort);
        return new com.lms.backend.common.ApiResponse<>(studentService.getStudentsPaginated(q, dept, batch, pageable));
    }

    @GetMapping("/api/students/stats")
    public com.lms.backend.common.ApiResponse<Map<String, Object>> getStudentStats() {
        return new com.lms.backend.common.ApiResponse<>(studentService.getStudentStats());
    }

    @GetMapping("/api/students/{id}")
    public ResponseEntity<com.lms.backend.common.ApiResponse<Student>> getStudentById(@PathVariable @NonNull String id) {
        return studentService.getStudentById(id)
                .map(student -> ResponseEntity.ok(new com.lms.backend.common.ApiResponse<>(student)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @PostMapping("/api/students")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<com.lms.backend.common.ApiResponse<Student>> createStudent(@RequestBody Student student) {
        Student created = studentService.createStudent(student);
        return ResponseEntity.status(HttpStatus.CREATED).body(new com.lms.backend.common.ApiResponse<>(created));
    }
}
