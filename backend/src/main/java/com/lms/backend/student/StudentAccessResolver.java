package com.lms.backend.student;

import com.lms.backend.batch.Batch;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.enrolment.CourseEnrolment;
import com.lms.backend.enrolment.CourseEnrolmentRepository;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.trainer.Trainer;
import com.lms.backend.trainer.TrainerAssignment;
import com.lms.backend.trainer.TrainerAssignmentRepository;
import com.lms.backend.trainer.TrainerAssignmentService;
import com.lms.backend.trainer.TrainerRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/**
 * Resolves effective student identity and enforces trainer teaching scope using explicit
 * {@code (trainerId, batchId, courseId)} assignments rather than whole-batch inheritance.
 */
@Service
public class StudentAccessResolver {

    private final StudentRepository studentRepository;
    private final BatchRepository batchRepository;
    private final TrainerRepository trainerRepository;
    private final TrainerAssignmentRepository trainerAssignmentRepository;
    private final TrainerAssignmentService trainerAssignmentService;
    private final CourseEnrolmentRepository courseEnrolmentRepository;
    private final CourseRepository courseRepository;

    public StudentAccessResolver(
            StudentRepository studentRepository,
            BatchRepository batchRepository,
            ObjectProvider<TrainerRepository> trainerRepositoryProvider,
            ObjectProvider<TrainerAssignmentRepository> trainerAssignmentRepositoryProvider,
            ObjectProvider<TrainerAssignmentService> trainerAssignmentServiceProvider,
            ObjectProvider<CourseEnrolmentRepository> courseEnrolmentRepositoryProvider,
            ObjectProvider<CourseRepository> courseRepositoryProvider) {
        this.studentRepository = studentRepository;
        this.batchRepository = batchRepository;
        this.trainerRepository = trainerRepositoryProvider.getIfAvailable();
        this.trainerAssignmentRepository = trainerAssignmentRepositoryProvider.getIfAvailable();
        this.trainerAssignmentService = trainerAssignmentServiceProvider.getIfAvailable();
        this.courseEnrolmentRepository = courseEnrolmentRepositoryProvider.getIfAvailable();
        this.courseRepository = courseRepositoryProvider.getIfAvailable();
    }

    @NonNull
    public Set<String> resolveOwnStudentIds(@NonNull LmsUserDetails user) {
        Set<String> ids = new LinkedHashSet<>();
        if (user.getId() != null && !user.getId().isBlank()) {
            ids.add(user.getId().trim());
        }
        String email = user.getEmail();
        String name = user.getName();
        for (Student matched : studentRepository.findFirstMatchingByIdentifier(user.getId(), email, name)) {
            if (matched.getId() != null && !matched.getId().isBlank()) {
                ids.add(matched.getId().trim());
            }
        }
        return ids;
    }

    @NonNull
    public String resolvePrimaryStudentId(@NonNull LmsUserDetails user) {
        String email = user.getEmail();
        if (email != null && !email.isBlank()) {
            Optional<Student> byEmail = studentRepository.findByEmailIgnoreCase(email.trim());
            if (byEmail.isPresent() && byEmail.get().getId() != null && !byEmail.get().getId().isBlank()) {
                return byEmail.get().getId().trim();
            }
        }
        if (user.getId() != null && !user.getId().isBlank()) {
            return user.getId().trim();
        }
        return resolveOwnStudentIds(user).stream().findFirst().orElse("");
    }

    @NonNull
    public Set<String> resolveTrainerIdentifiers(@NonNull LmsUserDetails user) {
        Set<String> identifiers = new LinkedHashSet<>();
        if (user.getId() != null && !user.getId().isBlank()) {
            identifiers.add(user.getId().trim().toLowerCase(Locale.ROOT));
        }
        if (user.getEmail() != null && !user.getEmail().isBlank()) {
            identifiers.add(user.getEmail().trim().toLowerCase(Locale.ROOT));
        }
        if (user.getName() != null && !user.getName().isBlank()) {
            identifiers.add(user.getName().trim().toLowerCase(Locale.ROOT));
        }
        if (trainerRepository != null) {
            for (Trainer trainer : trainerRepository.findMatchingTrainers(user.getId(), user.getEmail(), null)) {
                if (trainer.getId() != null && !trainer.getId().isBlank()) {
                    identifiers.add(trainer.getId().trim().toLowerCase(Locale.ROOT));
                }
            }
        }
        return identifiers;
    }

    @NonNull
    public Set<String> resolveTrainerProfileIds(@NonNull LmsUserDetails user) {
        Set<String> profileIds = new LinkedHashSet<>();
        if (user.getId() != null && !user.getId().isBlank()) {
            profileIds.add(user.getId().trim());
        }
        if (trainerRepository != null) {
            for (Trainer trainer : trainerRepository.findMatchingTrainers(user.getId(), user.getEmail(), null)) {
                if (trainer.getId() != null && !trainer.getId().isBlank()) {
                    profileIds.add(trainer.getId().trim());
                }
            }
        }
        return profileIds;
    }

    @NonNull
    public List<TrainerAssignment> resolveTrainerActiveAssignments(@NonNull LmsUserDetails user) {
        if (trainerAssignmentRepository == null) {
            return List.of();
        }
        Set<String> profileIds = resolveTrainerProfileIds(user);
        if (profileIds.isEmpty()) {
            return List.of();
        }
        return trainerAssignmentRepository.findByTrainerIdInAndActiveTrue(profileIds);
    }

    @NonNull
    public Set<String> resolveTrainerAssignedBatchIds(@NonNull LmsUserDetails user) {
        List<TrainerAssignment> active = resolveTrainerActiveAssignments(user);
        if (active.isEmpty()) {
            return Set.of();
        }
        Set<String> batchIds = new LinkedHashSet<>(active.size());
        for (TrainerAssignment ta : active) {
            if (ta.getBatchId() != null && !ta.getBatchId().isBlank()) {
                batchIds.add(ta.getBatchId().trim());
            }
        }
        return batchIds;
    }

    @NonNull
    public List<Batch> resolveTrainerAssignedBatches(@NonNull LmsUserDetails user) {
        Set<String> batchIds = resolveTrainerAssignedBatchIds(user);
        if (batchIds.isEmpty()) {
            return List.of();
        }
        return batchRepository.findAllById(batchIds);
    }

    @NonNull
    public Set<String> resolveTrainerBatchKeys(@NonNull LmsUserDetails user) {
        List<Batch> batches = resolveTrainerAssignedBatches(user);
        if (batches.isEmpty()) {
            return Set.of();
        }
        Set<String> keys = new LinkedHashSet<>();
        for (Batch batch : batches) {
            addBatchKeys(keys, batch);
        }
        return keys;
    }

    @NonNull
    public Set<Long> resolveTrainerCourseIds(@NonNull LmsUserDetails user) {
        List<TrainerAssignment> active = resolveTrainerActiveAssignments(user);
        if (active.isEmpty()) {
            return Set.of();
        }
        Set<Long> courseIds = new LinkedHashSet<>(active.size());
        for (TrainerAssignment ta : active) {
            if (ta.getCourseId() != null) {
                courseIds.add(ta.getCourseId());
            }
        }
        return courseIds;
    }

    @NonNull
    public Set<String> resolveTrainerCourseTitlesLower(@NonNull LmsUserDetails user) {
        Set<Long> courseIds = resolveTrainerCourseIds(user);
        if (courseIds.isEmpty() || courseRepository == null) {
            return Set.of();
        }
        Set<String> titles = new LinkedHashSet<>();
        for (Object[] row : courseRepository.findIdAndTitleByIdIn(courseIds)) {
            if (row != null && row.length >= 2 && row[1] != null) {
                String title = row[1].toString().trim().toLowerCase(Locale.ROOT);
                if (!title.isEmpty()) {
                    titles.add(title);
                }
            }
        }
        return titles;
    }

    @NonNull
    public TrainerTeachingScope resolveTrainerTeachingScope(@NonNull LmsUserDetails user) {
        List<TrainerAssignment> active = resolveTrainerActiveAssignments(user);
        if (active.isEmpty()) {
            return TrainerTeachingScope.empty();
        }

        Set<String> batchIds = new LinkedHashSet<>();
        Set<Long> courseIds = new LinkedHashSet<>();
        for (TrainerAssignment ta : active) {
            if (ta.getBatchId() != null && !ta.getBatchId().isBlank()) {
                batchIds.add(ta.getBatchId().trim());
            }
            if (ta.getCourseId() != null) {
                courseIds.add(ta.getCourseId());
            }
        }

        Map<String, Batch> batchById = new LinkedHashMap<>();
        if (!batchIds.isEmpty()) {
            for (Batch batch : batchRepository.findAllById(batchIds)) {
                if (batch.getId() != null) {
                    batchById.put(batch.getId(), batch);
                }
            }
        }

        Map<Long, String> titleByCourseId = new HashMap<>();
        Set<String> courseTitlesLower = new LinkedHashSet<>();
        if (!courseIds.isEmpty() && courseRepository != null) {
            for (Object[] row : courseRepository.findIdAndTitleByIdIn(courseIds)) {
                if (row != null && row.length >= 2 && row[0] != null && row[1] != null) {
                    Long cid = ((Number) row[0]).longValue();
                    String titleLower = row[1].toString().trim().toLowerCase(Locale.ROOT);
                    if (!titleLower.isEmpty()) {
                        titleByCourseId.put(cid, titleLower);
                        courseTitlesLower.add(titleLower);
                    }
                }
            }
        }

        Set<String> allBatchKeys = new LinkedHashSet<>();
        Map<String, Set<Long>> courseIdsByBatchKey = new HashMap<>();
        Map<String, Set<String>> courseTitlesByBatchKey = new HashMap<>();
        for (TrainerAssignment ta : active) {
            if (ta.getBatchId() == null || ta.getCourseId() == null) {
                continue;
            }
            Batch batch = batchById.get(ta.getBatchId());
            List<String> keysForBatch = new ArrayList<>(3);
            keysForBatch.add(ta.getBatchId().trim().toLowerCase(Locale.ROOT));
            if (batch != null) {
                if (batch.getName() != null && !batch.getName().isBlank()) {
                    keysForBatch.add(batch.getName().trim().toLowerCase(Locale.ROOT));
                }
                if (batch.getTitle() != null && !batch.getTitle().isBlank()) {
                    keysForBatch.add(batch.getTitle().trim().toLowerCase(Locale.ROOT));
                }
            }
            String titleLower = titleByCourseId.get(ta.getCourseId());
            for (String key : keysForBatch) {
                allBatchKeys.add(key);
                courseIdsByBatchKey.computeIfAbsent(key, k -> new LinkedHashSet<>()).add(ta.getCourseId());
                if (titleLower != null) {
                    courseTitlesByBatchKey.computeIfAbsent(key, k -> new LinkedHashSet<>()).add(titleLower);
                }
            }
        }

        return new TrainerTeachingScope(
                Collections.unmodifiableSet(batchIds),
                Collections.unmodifiableSet(courseIds),
                Collections.unmodifiableSet(courseTitlesLower),
                Collections.unmodifiableSet(allBatchKeys),
                courseIdsByBatchKey,
                courseTitlesByBatchKey
        );
    }

    @NonNull
    public Set<String> resolveTrainerBatchStudentIds(@NonNull LmsUserDetails user) {
        Set<String> profileIds = resolveTrainerProfileIds(user);
        if (profileIds.isEmpty() || trainerAssignmentService == null) {
            return Set.of();
        }
        return trainerAssignmentService.resolveScopedLearnerIdsForTrainer(profileIds);
    }

    @Nullable
    public Set<String> resolveAccessibleStudentIds() {
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isEmpty() || AuthContextUtils.isAdmin()) {
            return null;
        }
        LmsUserDetails user = Objects.requireNonNull(currentUserOpt.get());
        if (AuthContextUtils.isStudent()) {
            return resolveOwnStudentIds(user);
        }
        if (AuthContextUtils.isTrainer()) {
            return resolveTrainerBatchStudentIds(user);
        }
        return Set.of();
    }

    @NonNull
    public Set<String> resolveStudentBatchKeys(@NonNull Set<String> ownIds, @Nullable String legacyBatchName) {
        Set<String> keys = new LinkedHashSet<>();
        if (!ownIds.isEmpty()) {
            for (Batch batch : batchRepository.findBatchesContainingAnyStudent(ownIds)) {
                addBatchKeys(keys, batch);
            }
        }
        if (legacyBatchName != null && !legacyBatchName.isBlank()
                && !"Unassigned".equalsIgnoreCase(legacyBatchName.trim())) {
            for (String token : legacyBatchName.split(",")) {
                String trimmed = token.trim().toLowerCase(Locale.ROOT);
                if (!trimmed.isEmpty()) {
                    keys.add(trimmed);
                }
            }
        }
        return keys;
    }

    @NonNull
    public Set<Long> resolveStudentEnrolledCourseIds(@NonNull Set<String> ownIds) {
        if (ownIds.isEmpty() || courseEnrolmentRepository == null) {
            return Set.of();
        }
        Set<Long> courseIds = new LinkedHashSet<>();
        for (CourseEnrolment enrolment : courseEnrolmentRepository.findByLearnerIdInAndActiveTrue(ownIds)) {
            if (enrolment.getCourseId() != null) {
                courseIds.add(enrolment.getCourseId());
            }
        }
        return courseIds;
    }

    @NonNull
    public Set<String> resolveStudentEnrolledCourseTitlesLower(@NonNull Set<String> ownIds) {
        Set<Long> enrolledIds = resolveStudentEnrolledCourseIds(ownIds);
        if (enrolledIds.isEmpty() || courseRepository == null) {
            return Set.of();
        }
        Set<String> titles = new LinkedHashSet<>();
        for (Object[] row : courseRepository.findIdAndTitleByIdIn(enrolledIds)) {
            if (row != null && row.length >= 2 && row[1] != null) {
                String title = row[1].toString().trim().toLowerCase(Locale.ROOT);
                if (!title.isEmpty()) {
                    titles.add(title);
                }
            }
        }
        return titles;
    }

    @Nullable
    public String resolveEffectiveStudentId(@Nullable String requestedStudentId) {
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isEmpty() || AuthContextUtils.isAdmin()) {
            return requestedStudentId;
        }

        LmsUserDetails user = Objects.requireNonNull(currentUserOpt.get());
        if (AuthContextUtils.isStudent()) {
            Set<String> ownIds = resolveOwnStudentIds(user);
            if (requestedStudentId != null && !requestedStudentId.isBlank()) {
                String trimmed = requestedStudentId.trim();
                if (!ownIds.contains(trimmed)) {
                    throw new AccessDeniedException("Students can only access their own data");
                }
                return trimmed;
            }
            return resolvePrimaryStudentId(user);
        }

        if (AuthContextUtils.isTrainer()) {
            Set<String> accessible = resolveTrainerBatchStudentIds(user);
            if (requestedStudentId != null && !requestedStudentId.isBlank()) {
                String trimmed = requestedStudentId.trim();
                if (!accessible.contains(trimmed)) {
                    throw new AccessDeniedException(
                            "Trainers can only access learners enrolled in their explicitly assigned batch courses");
                }
                return trimmed;
            }
            return null;
        }

        throw new AccessDeniedException("Access denied");
    }

    private static void addBatchKeys(Set<String> keys, Batch batch) {
        if (batch == null) {
            return;
        }
        if (batch.getId() != null && !batch.getId().isBlank()) {
            keys.add(batch.getId().trim().toLowerCase(Locale.ROOT));
        }
        if (batch.getName() != null && !batch.getName().isBlank()) {
            keys.add(batch.getName().trim().toLowerCase(Locale.ROOT));
        }
        if (batch.getTitle() != null && !batch.getTitle().isBlank()) {
            keys.add(batch.getTitle().trim().toLowerCase(Locale.ROOT));
        }
    }

    @Nullable
    public static Long parseLongSafe(@Nullable String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return Long.parseLong(raw.trim());
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    public record TrainerTeachingScope(
            Set<String> batchIds,
            Set<Long> courseIds,
            Set<String> courseTitlesLower,
            Set<String> allBatchKeysLower,
            Map<String, Set<Long>> courseIdsByBatchKeyLower,
            Map<String, Set<String>> courseTitlesByBatchKeyLower
    ) {
        public static TrainerTeachingScope empty() {
            return new TrainerTeachingScope(Set.of(), Set.of(), Set.of(), Set.of(), Map.of(), Map.of());
        }

        public boolean teachesCourse(@Nullable Long courseId, @Nullable String courseTitle) {
            if (courseId != null) {
                return courseIds.contains(courseId);
            }
            return courseTitle != null
                    && !courseTitle.isBlank()
                    && courseTitlesLower.contains(courseTitle.trim().toLowerCase(Locale.ROOT));
        }

        public boolean teachesBatchAndCourse(
                @Nullable String batchKey,
                @Nullable Long courseId,
                @Nullable String courseTitle) {
            if (batchKey == null || batchKey.isBlank()) {
                return false;
            }
            String normalizedBatch = batchKey.trim().toLowerCase(Locale.ROOT);
            if (!allBatchKeysLower.contains(normalizedBatch)) {
                return false;
            }
            if (courseId != null) {
                return courseIdsByBatchKeyLower.getOrDefault(normalizedBatch, Set.of()).contains(courseId);
            }
            if (courseTitle != null && !courseTitle.isBlank()) {
                return courseTitlesByBatchKeyLower
                        .getOrDefault(normalizedBatch, Set.of())
                        .contains(courseTitle.trim().toLowerCase(Locale.ROOT));
            }
            return false;
        }
    }
}
