package com.lms.backend.student.grade;

import com.lms.backend.common.ApiResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/grades")
@CrossOrigin(origins = "*")
public class GradeController {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "id", "course", "instructor", "grade", "percentage", "semester", "academicYear", "status"
    );

    @Autowired
    private GradeService service;

    @GetMapping
    public ApiResponse<Page<Grade>> getGrades(
            @RequestParam(required = false) String studentId,
            @RequestParam(required = false) String semester,
            @RequestParam(required = false) String academicYear,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "course") String sortBy,
            @RequestParam(defaultValue = "asc") String sortDir) {

        String safeSortField = ALLOWED_SORT_FIELDS.contains(sortBy) ? sortBy : "course";
        Sort sort = sortDir.equalsIgnoreCase("desc")
                ? Sort.by(safeSortField).descending()
                : Sort.by(safeSortField).ascending();
        Pageable pageable = PageRequest.of(page, size, sort);

        return new ApiResponse<>(service.getGradesPaginated(studentId, semester, academicYear, q, pageable));
    }

    @GetMapping("/stats")
    public ApiResponse<Map<String, Object>> getGradeStats(@RequestParam(required = false) String studentId) {
        return new ApiResponse<>(service.getGradeStats(studentId));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'TRAINER')")
    public ResponseEntity<ApiResponse<Grade>> createGrade(@RequestBody Grade grade) {
        Grade created = service.createGrade(grade);
        return ResponseEntity.status(HttpStatus.CREATED).body(new ApiResponse<>(created));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'TRAINER')")
    public ResponseEntity<ApiResponse<Grade>> updateGrade(@PathVariable @NonNull Long id, @RequestBody Grade grade) {
        return service.updateGrade(id, grade)
                .map(updated -> ResponseEntity.ok(new ApiResponse<>(updated)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Boolean>> deleteGrade(@PathVariable @NonNull Long id) {
        boolean deleted = service.deleteGrade(id);
        return deleted
                ? ResponseEntity.ok(new ApiResponse<>(true))
                : ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ApiResponse<>(false));
    }
}
