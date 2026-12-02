package com.lms.backend.student.certificate;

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

@RestController
@RequestMapping("/api/certificates")
@CrossOrigin(origins = "*")
public class CertificateController {

    @Autowired
    private CertificateService service;

    @GetMapping
    public ApiResponse<Page<Certificate>> getCertificates(
            @RequestParam(required = false) String studentId,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "title") String sortBy,
            @RequestParam(defaultValue = "asc") String sortDir) {

        Sort sort = sortDir.equalsIgnoreCase("desc")
                ? Sort.by(sortBy).descending()
                : Sort.by(sortBy).ascending();
        Pageable pageable = PageRequest.of(page, size, sort);

        return new ApiResponse<>(service.getCertificatesPaginated(studentId, type, q, pageable));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<Certificate>> getCertificateById(@PathVariable @NonNull String id) {
        return service.getCertificateById(id)
                .map(cert -> ResponseEntity.ok(new ApiResponse<>(cert)))
                .orElse(ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TRAINER')")
    public ResponseEntity<ApiResponse<Certificate>> issueCertificate(@RequestBody Certificate certificate) {
        Certificate created = service.issueCertificate(certificate);
        return ResponseEntity.status(HttpStatus.CREATED).body(new ApiResponse<>(created));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<ApiResponse<Boolean>> deleteCertificate(@PathVariable @NonNull String id) {
        boolean deleted = service.deleteCertificate(id);
        return deleted
                ? ResponseEntity.ok(new ApiResponse<>(true))
                : ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ApiResponse<>(false));
    }
}
