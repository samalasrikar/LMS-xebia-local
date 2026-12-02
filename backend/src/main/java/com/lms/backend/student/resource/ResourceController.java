package com.lms.backend.student.resource;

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

@RestController
@RequestMapping("/api/resources")
@CrossOrigin(origins = "*")
public class ResourceController {

    @Autowired
    private ResourceService service;

    @GetMapping
    public ApiResponse<Page<Resource>> getResources(
            @RequestParam(required = false) String fileType,
            @RequestParam(required = false) String courseName,
            @RequestParam(required = false) String instructor,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "uploadDate") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir) {

        Sort sort = sortDir.equalsIgnoreCase("desc")
                ? Sort.by(sortBy).descending()
                : Sort.by(sortBy).ascending();
        Pageable pageable = PageRequest.of(page, size, sort);

        return new ApiResponse<>(service.getResourcesPaginated(fileType, courseName, instructor, q, pageable));
    }

    @GetMapping("/stats")
    public ApiResponse<Map<String, Object>> getResourceStats() {
        return new ApiResponse<>(service.getResourceStats());
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<Resource>> getResourceById(@PathVariable @NonNull Long id) {
        return service.getResourceById(id)
                .map(resource -> ResponseEntity.ok(new ApiResponse<>(resource)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TRAINER')")
    public ResponseEntity<ApiResponse<Resource>> createResource(@RequestBody Resource resource) {
        Resource created = service.createResource(resource);
        return ResponseEntity.status(HttpStatus.CREATED).body(new ApiResponse<>(created));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TRAINER')")
    public ResponseEntity<ApiResponse<Resource>> updateResource(@PathVariable @NonNull Long id, @RequestBody Resource resource) {
        return service.updateResource(id, resource)
                .map(updated -> ResponseEntity.ok(new ApiResponse<>(updated)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @PostMapping("/{id}/download")
    public ResponseEntity<ApiResponse<Resource>> recordDownload(@PathVariable @NonNull Long id) {
        return service.recordDownload(id)
                .map(updated -> ResponseEntity.ok(new ApiResponse<>(updated)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TRAINER')")
    public ResponseEntity<ApiResponse<Boolean>> deleteResource(@PathVariable @NonNull Long id) {
        boolean deleted = service.deleteResource(id);
        return deleted
                ? ResponseEntity.ok(new ApiResponse<>(true))
                : ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ApiResponse<>(false));
    }
}
