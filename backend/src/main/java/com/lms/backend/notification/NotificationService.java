package com.lms.backend.notification;

import com.lms.backend.exception.BadRequestException;
import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.security.AppUser;
import com.lms.backend.security.AppUserRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.trainer.Trainer;
import com.lms.backend.trainer.TrainerRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional
public class NotificationService {

    private final NotificationRepository repository;
    @Nullable
    private AppUserRepository appUserRepository;
    @Nullable
    private StudentRepository studentRepository;
    @Nullable
    private TrainerRepository trainerRepository;

    public NotificationService(NotificationRepository repository) {
        this.repository = repository;
    }

    @Autowired(required = false)
    void setIdentityRepositories(
            @Nullable AppUserRepository appUserRepository,
            @Nullable StudentRepository studentRepository,
            @Nullable TrainerRepository trainerRepository) {
        this.appUserRepository = appUserRepository;
        this.studentRepository = studentRepository;
        this.trainerRepository = trainerRepository;
    }

    @NonNull
    public Notification createNotification(
            String recipientId,
            @Nullable String recipientRole,
            @Nullable String category,
            String icon,
            String title,
            @Nullable String description) {
        return createNotification(recipientId, recipientRole, category, icon, title, description, null, null);
    }

    @NonNull
    public Notification createNotification(
            String recipientId,
            @Nullable String recipientRole,
            @Nullable String category,
            String icon,
            String title,
            @Nullable String description,
            @Nullable String targetType,
            @Nullable String targetId) {
        String normalizedRole = normalizeRole(recipientRole);
        String resolvedRecipientId = resolveRecipientUserId(normalizedRole, recipientId);
        if (isDuplicateNotification(normalizedRole, resolvedRecipientId, title, description, targetType, targetId)) {
            return buildNotification(
                    resolvedRecipientId, normalizedRole, category, icon, title, description, targetType, targetId, LocalDateTime.now());
        }
        Notification notification = buildNotification(
                resolvedRecipientId, normalizedRole, category, icon, title, description, targetType, targetId, LocalDateTime.now());
        return repository.save(notification);
    }

    public List<Notification> createNotificationsBatch(
            @Nullable Collection<String> recipientIds,
            @Nullable String recipientRole,
            @Nullable String category,
            String icon,
            String title,
            @Nullable String description,
            @Nullable String targetType,
            @Nullable String targetId) {
        if (recipientIds == null || recipientIds.isEmpty()) {
            return List.of();
        }
        String normalizedRole = normalizeRole(recipientRole);
        Set<String> resolvedIds = resolveRecipientUserIdsBatch(normalizedRole, recipientIds);
        if (resolvedIds.isEmpty()) {
            return List.of();
        }

        LocalDateTime now = LocalDateTime.now();
        Set<String> duplicateIds = findDuplicateRecipientIdsBatch(
                normalizedRole, resolvedIds, title, description, targetType, targetId, now.minusSeconds(10));

        List<Notification> batch = new ArrayList<>(resolvedIds.size());
        for (String resolvedId : resolvedIds) {
            if (resolvedId != null && !duplicateIds.contains(resolvedId)) {
                batch.add(buildNotification(
                        resolvedId, normalizedRole, category, icon, title, description, targetType, targetId, now));
            }
        }
        if (batch.isEmpty()) {
            return List.of();
        }
        return repository.saveAll(batch);
    }

    private Set<String> resolveRecipientUserIdsBatch(
            @NonNull String normalizedRole,
            @NonNull Collection<String> candidateIds) {
        List<String> cleanIds = new ArrayList<>(candidateIds.size());
        for (String candidate : candidateIds) {
            if (candidate != null && !candidate.isBlank()) {
                cleanIds.add(trimNonNull(candidate));
            }
        }
        if (cleanIds.isEmpty()) {
            return Set.of();
        }
        AppUserRepository userRepo = this.appUserRepository;
        if (userRepo == null) {
            return new LinkedHashSet<>(cleanIds);
        }

        Map<String, AppUser> directUsersById = new HashMap<>(cleanIds.size());
        for (AppUser user : userRepo.findByIdIn(cleanIds)) {
            if (user != null && user.getId() != null) {
                directUsersById.put(user.getId(), user);
            }
        }

        List<String> unresolvedIds = new ArrayList<>();
        Map<String, String> resolvedMap = new HashMap<>(cleanIds.size());
        for (String id : cleanIds) {
            AppUser direct = directUsersById.get(id);
            if (direct != null && (direct.getRole() == null || direct.getRole().equalsIgnoreCase(normalizedRole))) {
                String uid = direct.getId();
                resolvedMap.put(id, uid != null && !uid.isBlank() ? uid : id);
            } else {
                unresolvedIds.add(id);
            }
        }

        if (!unresolvedIds.isEmpty()) {
            Map<String, String> emailByCandidateId = new HashMap<>();
            if ("student".equalsIgnoreCase(normalizedRole) && this.studentRepository != null) {
                for (Student st : this.studentRepository.findAllById(unresolvedIds)) {
                    if (st != null && st.getId() != null && st.getEmail() != null && !st.getEmail().isBlank()) {
                        emailByCandidateId.put(st.getId(), st.getEmail().trim().toLowerCase(Locale.ROOT));
                    }
                }
            } else if ("trainer".equalsIgnoreCase(normalizedRole) && this.trainerRepository != null) {
                for (Trainer tr : this.trainerRepository.findAllById(unresolvedIds)) {
                    if (tr != null && tr.getId() != null && tr.getEmail() != null && !tr.getEmail().isBlank()) {
                        emailByCandidateId.put(tr.getId(), tr.getEmail().trim().toLowerCase(Locale.ROOT));
                    }
                }
            }

            if (!emailByCandidateId.isEmpty()) {
                Map<String, String> userIdByEmailLower = new HashMap<>();
                for (AppUser byEmail : userRepo.findByEmailIgnoreCaseIn(new HashSet<>(emailByCandidateId.values()))) {
                    if (byEmail != null && byEmail.getEmail() != null && byEmail.getId() != null && !byEmail.getId().isBlank()) {
                        userIdByEmailLower.putIfAbsent(byEmail.getEmail().trim().toLowerCase(Locale.ROOT), byEmail.getId());
                    }
                }
                for (Map.Entry<String, String> entry : emailByCandidateId.entrySet()) {
                    String uid = userIdByEmailLower.get(entry.getValue());
                    if (uid != null && !uid.isBlank()) {
                        resolvedMap.put(entry.getKey(), uid);
                    }
                }
            }
        }

        Set<String> resolved = new LinkedHashSet<>(cleanIds.size());
        for (String id : cleanIds) {
            resolved.add(resolvedMap.getOrDefault(id, id));
        }
        return resolved;
    }

    private Set<String> findDuplicateRecipientIdsBatch(
            @NonNull String normalizedRole,
            @NonNull Set<String> resolvedIds,
            @Nullable String title,
            @Nullable String description,
            @Nullable String targetType,
            @Nullable String targetId,
            LocalDateTime recentAfter) {
        if (resolvedIds.isEmpty()
                || title == null || title.isBlank()
                || targetType == null || targetType.isBlank()
                || targetId == null || targetId.isBlank()) {
            return Set.of();
        }
        List<String> existing = repository.findExistingDuplicateRecipientIds(
                normalizedRole,
                resolvedIds,
                title,
                description != null ? description : "",
                targetType,
                targetId,
                recentAfter);
        return existing.isEmpty() ? Set.of() : new HashSet<>(existing);
    }

    private boolean isDuplicateNotification(
            String normalizedRole,
            String resolvedRecipientId,
            @Nullable String title,
            @Nullable String description,
            @Nullable String targetType,
            @Nullable String targetId) {
        if (title == null || title.isBlank() || targetType == null || targetType.isBlank() || targetId == null || targetId.isBlank()) {
            return false;
        }
        if (repository.existsByRecipientRoleAndRecipientIdAndTitleAndDescriptionAndTargetTypeAndTargetIdAndIsReadFalse(
                normalizedRole, resolvedRecipientId, title, description, targetType, targetId)) {
            return true;
        }
        return repository.existsByRecipientRoleAndRecipientIdAndTitleAndTargetTypeAndTargetIdAndCreatedAtAfter(
                normalizedRole, resolvedRecipientId, title, targetType, targetId, LocalDateTime.now().minusSeconds(10));
    }

    private String resolveRecipientUserId(String normalizedRole, @Nullable String candidateId) {
        if (candidateId == null || candidateId.isBlank()) {
            return "";
        }
        String trimmed = trimNonNull(candidateId);
        AppUserRepository userRepo = this.appUserRepository;
        if (userRepo == null) {
            return trimmed;
        }
        AppUser direct = userRepo.findById(trimmed).orElse(null);
        if (direct != null && (direct.getRole() == null || direct.getRole().equalsIgnoreCase(normalizedRole))) {
            return direct.getId() != null ? direct.getId() : trimmed;
        }
        StudentRepository stuRepo = this.studentRepository;
        if ("student".equalsIgnoreCase(normalizedRole) && stuRepo != null) {
            Student student = stuRepo.findById(trimmed).orElse(null);
            String email = student != null ? student.getEmail() : null;
            if (email != null && !email.isBlank()) {
                AppUser byEmail = userRepo.findByEmailIgnoreCase(email.trim()).orElse(null);
                String appUserId = byEmail != null ? byEmail.getId() : null;
                if (appUserId != null && !appUserId.isBlank()) {
                    return appUserId;
                }
            }
        } else {
            TrainerRepository trnRepo = this.trainerRepository;
            if ("trainer".equalsIgnoreCase(normalizedRole) && trnRepo != null) {
                Trainer trainer = trnRepo.findById(trimmed).orElse(null);
                String email = trainer != null ? trainer.getEmail() : null;
                if (email != null && !email.isBlank()) {
                    AppUser byEmail = userRepo.findByEmailIgnoreCase(email.trim()).orElse(null);
                    String appUserId = byEmail != null ? byEmail.getId() : null;
                    if (appUserId != null && !appUserId.isBlank()) {
                        return appUserId;
                    }
                }
            }
        }
        return trimmed;
    }

    // JDK String.trim() lacks @NonNull return annotation under Eclipse JDT.
    @SuppressWarnings("null")
    @NonNull
    private static String trimNonNull(@NonNull String value) {
        return value.trim();
    }

    @SuppressWarnings("null")
    @NonNull
    private static String normalizeRole(@Nullable String recipientRole) {
        if (recipientRole == null || recipientRole.isBlank()) {
            return "student";
        }
        return recipientRole.trim().toLowerCase(Locale.ROOT);
    }

    @NonNull
    private static Notification buildNotification(
            String recipientId,
            @Nullable String recipientRole,
            @Nullable String category,
            String icon,
            String title,
            @Nullable String description,
            @Nullable String targetType,
            @Nullable String targetId,
            LocalDateTime createdAt) {
        String normalizedRole = recipientRole != null ? recipientRole.trim().toLowerCase(Locale.ROOT) : "student";
        String normalizedCategory = category != null ? category.trim().toLowerCase(Locale.ROOT) : "system";
        return Objects.requireNonNull(Notification.builder()
                .id("n_" + UUID.randomUUID().toString().replace("-", ""))
                .recipientId(recipientId)
                .recipientRole(normalizedRole)
                .category(normalizedCategory)
                .icon(icon)
                .title(title)
                .description(description)
                .isRead(false)
                .createdAt(createdAt)
                .targetType(targetType)
                .targetId(targetId)
                .build());
    }

    @Transactional(readOnly = true)
    public Page<Notification> getNotifications(
            @Nullable String role,
            @Nullable String userId,
            @Nullable String category,
            @NonNull Pageable pageable) {
        UserScope scope = resolveScope(role, userId);
        if (category != null && !category.trim().isEmpty() && !"all".equalsIgnoreCase(category)) {
            return repository.findByRecipientRoleAndRecipientIdAndCategory(
                    scope.role(), scope.userId(), category.trim().toLowerCase(Locale.ROOT), pageable);
        }
        return repository.findByRecipientRoleAndRecipientId(scope.role(), scope.userId(), pageable);
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(@Nullable String role, @Nullable String userId) {
        UserScope scope = resolveScope(role, userId);
        return repository.countByRecipientRoleAndRecipientIdAndIsRead(scope.role(), scope.userId(), false);
    }

    public Optional<Notification> markAsRead(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        Notification notification = repository.findById(id).orElse(null);
        if (notification == null) {
            return Optional.empty();
        }
        verifyOwnership(notification);
        notification.setRead(true);
        return Optional.of(repository.save(notification));
    }

    public void markAllRead(@Nullable String role, @Nullable String userId) {
        UserScope scope = resolveScope(role, userId);
        repository.markAllAsRead(scope.role(), scope.userId());
    }

    public void deleteNotification(@NonNull String id) {
        if (id == null || id.isBlank()) {
            throw new BadRequestException("Notification ID is required");
        }
        Notification notification = repository.findById(id).orElse(null);
        if (notification == null) {
            throw new ResourceNotFoundException("Notification not found with ID: " + id);
        }
        verifyOwnership(notification);
        repository.delete(notification);
    }

    private UserScope resolveScope(@Nullable String requestedRole, @Nullable String requestedUserId) {
        Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
        if (currentUser.isPresent()) {
            LmsUserDetails user = currentUser.get();
            if ("ADMIN".equalsIgnoreCase(user.getRole())
                    && requestedRole != null && !requestedRole.isBlank()
                    && requestedUserId != null && !requestedUserId.isBlank()) {
                return new UserScope(requestedRole.trim().toLowerCase(Locale.ROOT), requestedUserId.trim());
            }
            String userId = user.getId() != null ? user.getId() : "";
            return new UserScope(user.getRole().toLowerCase(Locale.ROOT), userId);
        }
        if (requestedRole == null || requestedRole.isBlank() || requestedUserId == null || requestedUserId.isBlank()) {
            throw new BadRequestException("role and userId are required when unauthenticated");
        }
        return new UserScope(requestedRole.trim().toLowerCase(Locale.ROOT), requestedUserId.trim());
    }

    private void verifyOwnership(@NonNull Notification notification) {
        Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
        if (currentUser.isEmpty()) {
            return;
        }
        LmsUserDetails user = currentUser.get();
        if ("ADMIN".equalsIgnoreCase(user.getRole())) {
            return;
        }
        String userId = user.getId();
        boolean idMatches = userId != null && userId.equals(notification.getRecipientId());
        boolean roleMatches = user.getRole().equalsIgnoreCase(notification.getRecipientRole());
        if (!idMatches || !roleMatches) {
            throw new AccessDeniedException("You do not have permission to modify this notification");
        }
    }

    private record UserScope(String role, String userId) {}
}
