package com.lms.backend.student;

import com.lms.backend.batch.BatchRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.trainer.Trainer;
import com.lms.backend.trainer.TrainerRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;

import java.util.*;

/**
 * Shared role-based access and ID resolution helper for student-scoped resources
 * (students, grades, certificates, analytics).
 */
@Component
public class StudentAccessResolver {

    @Autowired(required = false)
    private StudentRepository studentRepository;

    @Autowired(required = false)
    private BatchRepository batchRepository;

    @Autowired(required = false)
    private TrainerRepository trainerRepository;

    /**
     * Resolve the effective student ID for single-student endpoints.
     * Enforces that STUDENT callers may only access their own records,
     * and TRAINER callers may only inspect students in batches they instruct.
     */
    @Nullable
    public String resolveEffectiveStudentId(@Nullable String requestedStudentId) {
        Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
        if (currentUser.isEmpty()) {
            return requestedStudentId;
        }
        LmsUserDetails user = Objects.requireNonNull(currentUser.get());
        if (AuthContextUtils.isStudent()) {
            Set<String> ownIds = resolveOwnStudentIds(user);
            if (requestedStudentId != null && !requestedStudentId.isBlank() && !ownIds.contains(requestedStudentId.trim())) {
                throw new AccessDeniedException("Students can only access their own records");
            }
            return resolvePrimaryStudentId(user);
        }
        if (AuthContextUtils.isTrainer() && requestedStudentId != null && !requestedStudentId.isBlank()) {
            Set<String> trainerStudentIds = resolveTrainerBatchStudentIds(user);
            if (!trainerStudentIds.contains(requestedStudentId.trim())) {
                throw new AccessDeniedException("Trainers can only access records of students in their batches");
            }
        }
        return (requestedStudentId != null && !requestedStudentId.isBlank()) ? requestedStudentId.trim() : null;
    }

    /**
     * Resolve all student IDs visible to the current user, or {@code null} when unrestricted
     * (ADMIN, MANAGER, or unauthenticated unit-test context).
     */
    @Nullable
    public Set<String> resolveAccessibleStudentIds() {
        Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
        if (currentUser.isEmpty() || AuthContextUtils.isAdminOrManager()) {
            return null;
        }
        LmsUserDetails user = Objects.requireNonNull(currentUser.get());
        if (AuthContextUtils.isStudent()) {
            return resolveOwnStudentIds(user);
        }
        if (AuthContextUtils.isTrainer()) {
            return resolveTrainerBatchStudentIds(user);
        }
        return Set.of();
    }

    @Nullable
    public String resolvePrimaryStudentId(@NonNull LmsUserDetails user) {
        String email = user.getEmail();
        if (studentRepository != null && email != null) {
            Optional<Student> byEmail = studentRepository.findByEmail(email);
            if (byEmail.isPresent()) {
                return byEmail.get().getId();
            }
        }
        return user.getId();
    }

    @NonNull
    public Set<String> resolveOwnStudentIds(@NonNull LmsUserDetails user) {
        Set<String> ids = new LinkedHashSet<>();
        String userId = user.getId();
        if (userId != null && !userId.isBlank()) {
            ids.add(userId);
        }
        String email = user.getEmail();
        if (studentRepository != null && email != null) {
            studentRepository.findByEmail(email).ifPresent(s -> {
                if (s.getId() != null) {
                    ids.add(s.getId());
                }
            });
        }
        return ids;
    }

    public Set<String> resolveTrainerBatchStudentIds(@NonNull LmsUserDetails user) {
        if (batchRepository == null) {
            return Set.of();
        }
        Set<String> trainerIdentifiers = resolveTrainerIdentifiers(user);
        if (trainerIdentifiers.isEmpty()) {
            return Set.of();
        }
        List<String> ids = batchRepository.findStudentIdsByNormalizedInstructors(trainerIdentifiers);
        return ids != null ? new LinkedHashSet<>(ids) : Set.of();
    }

    @NonNull
    public Set<String> resolveTrainerIdentifiers(@NonNull LmsUserDetails user) {
        Set<String> identifiers = new HashSet<>();
        addNormalized(identifiers, user.getId());
        addNormalized(identifiers, user.getEmail());
        addNormalized(identifiers, user.getName());
        if (trainerRepository != null) {
            List<Trainer> matching = trainerRepository.findMatchingTrainers(
                    user.getId(), user.getEmail(), user.getName());
            for (Trainer t : matching) {
                addNormalized(identifiers, t.getId());
                addNormalized(identifiers, t.getEmail());
                addNormalized(identifiers, t.getName());
            }
        }
        return identifiers;
    }

    private static void addNormalized(Set<String> set, @Nullable String value) {
        if (value != null && !value.isBlank()) {
            set.add(value.trim().toLowerCase(Locale.ROOT));
        }
    }
}
