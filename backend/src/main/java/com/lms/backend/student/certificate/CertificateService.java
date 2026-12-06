package com.lms.backend.student.certificate;

import com.lms.backend.exception.BadRequestException;
import com.lms.backend.notification.NotificationService;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.student.StudentAccessResolver;
import jakarta.persistence.criteria.Predicate;
import org.hibernate.Hibernate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class CertificateService {

    private static final DateTimeFormatter DISPLAY_DATE_FORMATTER = DateTimeFormatter.ofPattern("MMMM d, yyyy", Locale.US);

    @Autowired
    private CertificateRepository repository;

    @Autowired(required = false)
    private StudentAccessResolver accessResolver;

    @Autowired(required = false)
    private NotificationService notificationService;

    @Transactional(readOnly = true)
    public Page<Certificate> getCertificatesPaginated(
            @Nullable String studentId,
            @Nullable String type,
            @Nullable String query,
            @NonNull Pageable pageable) {
        Set<String> scopedIds = resolveScopedStudentIds(studentId);
        Page<Certificate> page = repository.findAll(buildSpec(scopedIds, studentId, type, query), pageable);
        for (Certificate cert : page.getContent()) {
            if (cert != null && cert.getTags() != null) {
                Hibernate.initialize(cert.getTags());
            }
        }
        return page;
    }

    @Transactional(readOnly = true)
    public Optional<Certificate> getCertificateById(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        return repository.findById(id).map(cert -> {
            verifyCanView(cert);
            if (cert.getTags() != null) {
                Hibernate.initialize(cert.getTags());
            }
            return cert;
        });
    }

    @Transactional
    public Certificate issueCertificate(@Nullable Certificate certificate) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (certificate == null) {
            throw new BadRequestException("Certificate payload is required");
        }
        if (certificate.getStudentId() == null || certificate.getStudentId().isBlank()) {
            throw new BadRequestException("Student ID is required");
        }
        if (certificate.getTitle() == null || certificate.getTitle().isBlank()) {
            throw new BadRequestException("Certificate title is required");
        }
        if (certificate.getId() == null || certificate.getId().isBlank()) {
            certificate.setId("LL-" + (10000 + Math.abs(UUID.randomUUID().hashCode() % 90000)));
        }
        if (certificate.getDate() == null || certificate.getDate().isBlank()) {
            certificate.setDate(LocalDate.now().format(DISPLAY_DATE_FORMATTER));
        }
        if (certificate.getType() == null || certificate.getType().isBlank()) {
            certificate.setType("Course Completion");
        }
        Certificate saved = repository.save(certificate);
        if (notificationService != null) {
            try {
                notificationService.createNotification(
                        saved.getStudentId(),
                        "student",
                        "system",
                        "Megaphone",
                        "New Certificate Earned: " + saved.getTitle(),
                        "Congratulations! Your certificate (" + saved.getId() + ") has been issued."
                );
            } catch (Exception ignored) {
            }
        }
        return saved;
    }

    @Transactional
    public boolean deleteCertificate(@NonNull String id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        if (id == null || id.isBlank()) {
            return false;
        }
        if (repository.existsById(id)) {
            repository.deleteById(id);
            return true;
        }
        return false;
    }

    @Nullable
    private Set<String> resolveScopedStudentIds(@Nullable String requestedStudentId) {
        if (accessResolver == null) {
            return null;
        }
        if (AuthContextUtils.isStudent()) {
            accessResolver.resolveEffectiveStudentId(requestedStudentId);
            return accessResolver.resolveAccessibleStudentIds();
        }
        if (AuthContextUtils.isTrainer()) {
            if (requestedStudentId != null && !requestedStudentId.isBlank()) {
                String validId = accessResolver.resolveEffectiveStudentId(requestedStudentId);
                return validId != null ? Set.of(validId) : Set.of();
            }
            return accessResolver.resolveAccessibleStudentIds();
        }
        return null;
    }

    @NonNull
    private Specification<Certificate> buildSpec(
            @Nullable Set<String> scopedIds,
            @Nullable String requestedStudentId,
            @Nullable String type,
            @Nullable String query) {
        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (scopedIds != null) {
                if (scopedIds.isEmpty()) {
                    predicates.add(cb.disjunction());
                } else {
                    predicates.add(root.get("studentId").in(scopedIds));
                }
            } else if (requestedStudentId != null && !requestedStudentId.trim().isEmpty()) {
                predicates.add(cb.equal(root.get("studentId"), requestedStudentId.trim()));
            }

            if (type != null && !type.trim().isEmpty() && !"all".equalsIgnoreCase(type)) {
                predicates.add(cb.equal(cb.lower(root.get("type")), type.trim().toLowerCase(Locale.ROOT)));
            }

            if (query != null && !query.trim().isEmpty()) {
                String searchPattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("title")), searchPattern),
                        cb.like(cb.lower(root.get("id")), searchPattern)
                ));
            }

            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private void verifyCanView(Certificate cert) {
        if (accessResolver == null) {
            return;
        }
        Set<String> accessible = accessResolver.resolveAccessibleStudentIds();
        if (accessible != null && !accessible.contains(cert.getStudentId())) {
            throw new AccessDeniedException("You do not have permission to view this certificate");
        }
    }
}
