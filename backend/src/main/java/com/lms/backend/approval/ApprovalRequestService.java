package com.lms.backend.approval;

import com.lms.backend.exception.BadRequestException;
import com.lms.backend.notification.NotificationService;
import com.lms.backend.security.AppUser;
import com.lms.backend.security.AppUserRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.trainer.Trainer;
import com.lms.backend.trainer.TrainerRepository;
import jakarta.persistence.criteria.Predicate;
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
import java.util.*;

@Service
public class ApprovalRequestService {

    private static final Set<String> VALID_STATUSES = Set.of("Pending", "Approved", "Rejected", "Escalated");

    @Autowired
    private ApprovalRequestRepository repository;

    @Autowired
    private NotificationService notificationService;

    @Autowired(required = false)
    private AppUserRepository userRepository;

    @Autowired(required = false)
    private StudentRepository studentRepository;

    @Autowired(required = false)
    private TrainerRepository trainerRepository;

    @Transactional(readOnly = true)
    public Page<ApprovalRequest> getRequestsPaginated(@Nullable String query, @NonNull Pageable pageable) {
        return repository.findAll(buildVisibilitySpec(query), pageable);
    }

    @Transactional(readOnly = true)
    public Optional<ApprovalRequest> getRequestById(@NonNull Long id) {
        return repository.findById(id).map(request -> {
            verifyCanView(request);
            return request;
        });
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getApprovalStats() {
        Specification<ApprovalRequest> visibilitySpec = buildVisibilitySpec(null);
        Map<String, Object> stats = new HashMap<>();
        stats.put("pendingRequests", repository.count(visibilitySpec.and(equalsIgnoreCase("status", "Pending"))));
        stats.put("approvedCount", repository.count(visibilitySpec.and(equalsIgnoreCase("status", "Approved"))));
        stats.put("rejectedCount", repository.count(visibilitySpec.and(equalsIgnoreCase("status", "Rejected"))));
        stats.put("escalatedCount", repository.count(visibilitySpec.and(equalsIgnoreCase("priority", "High"))));
        return stats;
    }

    @Transactional
    public ApprovalRequest createRequest(@Nullable ApprovalRequest request) {
        if (request == null) {
            throw new BadRequestException("Approval request payload is required");
        }
        if (request.getType() == null || request.getType().isBlank()) {
            throw new BadRequestException("Approval request type is required");
        }
        if (request.getCourse() == null || request.getCourse().isBlank()) {
            throw new BadRequestException("Course name is required");
        }

        Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
        if (currentUser.isPresent()) {
            LmsUserDetails user = currentUser.get();
            request.setRequesterId(user.getId());
            request.setRequesterRole(user.getRole().toLowerCase(Locale.ROOT));
            if (request.getName() == null || request.getName().isBlank()) {
                request.setName(user.getName());
            }
        }
        if (request.getStatus() == null || request.getStatus().isBlank()) {
            request.setStatus("Pending");
        }
        if (request.getPriority() == null || request.getPriority().isBlank()) {
            request.setPriority("Medium");
        }
        if (request.getDate() == null || request.getDate().isBlank()) {
            request.setDate(LocalDate.now().toString());
        }

        ApprovalRequest saved = repository.save(request);
        notifyManagersOfNewRequest(saved);
        return saved;
    }

    @Transactional
    public Optional<ApprovalRequest> updateStatus(@NonNull Long id, @Nullable String status) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "MANAGER");
        String normalizedStatus = normalizeStatus(status);

        ApprovalRequest request = repository.findById(id).orElse(null);
        if (request == null) {
            return Optional.empty();
        }
        request.setStatus(normalizedStatus);
        ApprovalRequest saved = repository.save(request);
        notifyRequesterOfDecision(saved, normalizedStatus);
        return Optional.of(saved);
    }

    @NonNull
    private Specification<ApprovalRequest> buildVisibilitySpec(@Nullable String query) {
        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
            if (currentUser.isPresent() && !AuthContextUtils.isAdminOrManager()) {
                LmsUserDetails user = currentUser.get();
                String userId = user.getId();
                String userName = user.getName();
                String userEmail = user.getEmail();
                List<Predicate> ownershipPredicates = new ArrayList<>();
                if (userId != null) {
                    ownershipPredicates.add(cb.equal(root.get("requesterId"), userId));
                }
                if (userName != null && !userName.isBlank()) {
                    ownershipPredicates.add(cb.and(
                            cb.isNull(root.get("requesterId")),
                            cb.equal(cb.lower(root.get("name")), userName.trim().toLowerCase(Locale.ROOT))
                    ));
                }
                if (userEmail != null && !userEmail.isBlank()) {
                    ownershipPredicates.add(cb.and(
                            cb.isNull(root.get("requesterId")),
                            cb.equal(cb.lower(root.get("name")), userEmail.trim().toLowerCase(Locale.ROOT))
                    ));
                }
                predicates.add(ownershipPredicates.isEmpty() ? cb.disjunction() : cb.or(ownershipPredicates.toArray(Predicate[]::new)));
            }

            if (query != null && !query.trim().isEmpty()) {
                String searchPattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("name")), searchPattern),
                        cb.like(cb.lower(root.get("course")), searchPattern),
                        cb.like(cb.lower(root.get("type")), searchPattern)
                ));
            }

            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    @NonNull
    private static Specification<ApprovalRequest> equalsIgnoreCase(@NonNull String field, @NonNull String value) {
        String lower = value.toLowerCase(Locale.ROOT);
        return (root, query, cb) -> cb.equal(cb.lower(root.get(field)), lower);
    }

    private void verifyCanView(ApprovalRequest request) {
        Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
        if (currentUser.isEmpty() || AuthContextUtils.isAdminOrManager()) {
            return;
        }
        LmsUserDetails user = currentUser.get();
        String userId = user.getId();
        boolean matchesId = userId != null && userId.equals(request.getRequesterId());
        boolean matchesName = request.getRequesterId() == null && request.getName() != null
                && (request.getName().equalsIgnoreCase(user.getName()) || request.getName().equalsIgnoreCase(user.getEmail()));
        if (!matchesId && !matchesName) {
            throw new AccessDeniedException("You do not have permission to view this approval request");
        }
    }

    private static String normalizeStatus(@Nullable String status) {
        if (status == null || status.isBlank()) {
            throw new BadRequestException("Status is required");
        }
        String trimmed = status.trim();
        for (String valid : VALID_STATUSES) {
            if (valid.equalsIgnoreCase(trimmed)) {
                return valid;
            }
        }
        throw new BadRequestException(
                "Invalid status '" + status + "'. Allowed values: Pending, Approved, Rejected, Escalated");
    }

    private void notifyManagersOfNewRequest(ApprovalRequest saved) {
        try {
            List<Object[]> managerRows = userRepository != null
                    ? userRepository.findIdAndEmailByRoleIgnoreCase("MANAGER")
                    : List.of();
            String description = saved.getName() + " requested " + saved.getType() + " for '" + saved.getCourse() + "'.";
            if (managerRows.isEmpty()) {
                notificationService.createNotification(
                        "m1", "manager", "reminder", "ClipboardList", "New Approval Request", description);
                return;
            }
            List<String> managerIds = new ArrayList<>(managerRows.size());
            for (Object[] row : managerRows) {
                if (row != null && row.length > 0 && row[0] != null) {
                    managerIds.add(row[0].toString());
                }
            }
            notificationService.createNotificationsBatch(
                    managerIds, "manager", "reminder", "ClipboardList", "New Approval Request", description, null, null);
        } catch (Exception ignored) {
            // Suppress notification delivery errors during isolated tests
        }
    }

    private void notifyRequesterOfDecision(ApprovalRequest saved, String status) {
        try {
            RecipientTarget target = resolveRequesterTarget(saved);
            if (target == null) {
                return;
            }
            notificationService.createNotification(
                    target.userId(),
                    target.role(),
                    "reminder",
                    "ClipboardList",
                    "Approval Request " + status,
                    "Your request for " + saved.getType() + " in course '" + saved.getCourse()
                            + "' has been " + status.toLowerCase(Locale.ROOT) + "."
            );
        } catch (Exception ignored) {
            // Suppress exception during tests or seeding
        }
    }

    @Nullable
    private RecipientTarget resolveRequesterTarget(ApprovalRequest request) {
        if (request.getRequesterId() != null && !request.getRequesterId().isBlank()) {
            String role = request.getRequesterRole() != null && !request.getRequesterRole().isBlank()
                    ? request.getRequesterRole().toLowerCase(Locale.ROOT)
                    : "trainer";
            return new RecipientTarget(request.getRequesterId(), role);
        }
        if (request.getName() != null && !request.getName().isBlank()) {
            String name = request.getName().trim();
            if (userRepository != null) {
                Optional<AppUser> userOpt = userRepository.findFirstByNameIgnoreCase(name);
                if (userOpt.isPresent()) {
                    AppUser u = userOpt.get();
                    String role = u.getRole() != null ? u.getRole().toLowerCase(Locale.ROOT) : "trainer";
                    return new RecipientTarget(u.getId(), role);
                }
            }
            if (studentRepository != null) {
                List<Student> matches = studentRepository.findFirstMatchingByIdentifier(name, name, name);
                if (!matches.isEmpty()) {
                    return new RecipientTarget(matches.get(0).getId(), "student");
                }
            }
            if (trainerRepository != null) {
                List<Trainer> matches = trainerRepository.findMatchingTrainers(name, name, name);
                if (!matches.isEmpty()) {
                    return new RecipientTarget(matches.get(0).getId(), "trainer");
                }
            }
        }
        return null;
    }

    private record RecipientTarget(String userId, String role) {}
}
