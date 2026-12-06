package com.lms.backend.learning;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;

import com.lms.backend.batch.BatchCourse;
import com.lms.backend.batch.BatchCourseRepository;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.enrolment.EnrolmentService;
import com.lms.backend.exception.ResourceConflictException;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.security.AppUser;
import com.lms.backend.security.AppUserRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.trainer.Trainer;
import com.lms.backend.trainer.TrainerAssignment;
import com.lms.backend.trainer.TrainerAssignmentRepository;
import com.lms.backend.trainer.TrainerRepository;

/**
 * Shared authorization, concurrency version guard, and cross-batch sharing statistics
 * helper across Course, Module, SubModule, Content, and Curriculum Media APIs.
 */
@Component
public class CurriculumAccessGuard {

    public record CourseSharingStats(
            @NonNull List<String> batchNames,
            int sharedTrainerCount
    ) {
        public static final @NonNull CourseSharingStats EMPTY =
                new CourseSharingStats(new ArrayList<>(0), 0);
    }

    private final ObjectProvider<EnrolmentService> enrolmentServiceProvider;
    private final ObjectProvider<CourseRepository> courseRepositoryProvider;
    private final ObjectProvider<TrainerRepository> trainerRepositoryProvider;
    private final ObjectProvider<AppUserRepository> userRepositoryProvider;
    private final ObjectProvider<BatchCourseRepository> batchCourseRepositoryProvider;
    private final ObjectProvider<BatchRepository> batchRepositoryProvider;
    private final ObjectProvider<TrainerAssignmentRepository> trainerAssignmentRepositoryProvider;

    public CurriculumAccessGuard(
            ObjectProvider<EnrolmentService> enrolmentServiceProvider,
            ObjectProvider<CourseRepository> courseRepositoryProvider,
            ObjectProvider<TrainerRepository> trainerRepositoryProvider,
            ObjectProvider<AppUserRepository> userRepositoryProvider,
            ObjectProvider<BatchCourseRepository> batchCourseRepositoryProvider,
            ObjectProvider<BatchRepository> batchRepositoryProvider,
            ObjectProvider<TrainerAssignmentRepository> trainerAssignmentRepositoryProvider) {
        this.enrolmentServiceProvider = enrolmentServiceProvider;
        this.courseRepositoryProvider = courseRepositoryProvider;
        this.trainerRepositoryProvider = trainerRepositoryProvider;
        this.userRepositoryProvider = userRepositoryProvider;
        this.batchCourseRepositoryProvider = batchCourseRepositoryProvider;
        this.batchRepositoryProvider = batchRepositoryProvider;
        this.trainerAssignmentRepositoryProvider = trainerAssignmentRepositoryProvider;
    }

    public void verifyCanEditCourseContent(@Nullable Long courseId) {
        AuthContextUtils.requireCourseContentEditIfAuthenticated();
        if (!AuthContextUtils.isAuthenticated() || AuthContextUtils.isAdmin()) {
            return;
        }
        if (AuthContextUtils.isTrainer()) {
            if (courseId == null) {
                throw new AccessDeniedException("Curriculum item is not associated with an assigned course");
            }
            LmsUserDetails currentUser = AuthContextUtils.getCurrentUser().orElse(null);
            if (currentUser == null) {
                throw new AccessDeniedException("Authentication required to edit course content");
            }
            verifyActiveTrainerWithContentPermission(currentUser);
            EnrolmentService enrolmentService = enrolmentServiceProvider != null
                    ? enrolmentServiceProvider.getIfAvailable()
                    : null;
            if (enrolmentService != null) {
                enrolmentService.verifyCurrentUserCanAccessCourse(courseId);
            }
        }
    }

    public void verifyCanUploadCurriculumMedia(@Nullable Long courseId) {
        AuthContextUtils.requireCourseContentEditIfAuthenticated();
        if (!AuthContextUtils.isAuthenticated() || AuthContextUtils.isAdmin()) {
            return;
        }
        if (AuthContextUtils.isTrainer()) {
            LmsUserDetails currentUser = AuthContextUtils.getCurrentUser().orElse(null);
            if (currentUser == null) {
                throw new AccessDeniedException("Authentication required to upload curriculum media");
            }
            verifyActiveTrainerWithContentPermission(currentUser);
            if (courseId != null) {
                EnrolmentService enrolmentService = enrolmentServiceProvider != null
                        ? enrolmentServiceProvider.getIfAvailable()
                        : null;
                if (enrolmentService != null) {
                    enrolmentService.verifyCurrentUserCanAccessCourse(courseId);
                }
            }
        }
    }

    public void verifyActiveTrainerWithContentPermission(@NonNull LmsUserDetails user) {
        if (!user.isEnabled()) {
            throw new AccessDeniedException("Inactive trainer accounts cannot modify course content");
        }
        if (!user.isCanEditCourseContent()) {
            throw new AccessDeniedException(
                    "Course content editing permission has not been granted to this trainer account.");
        }

        AppUserRepository userRepository = userRepositoryProvider != null
                ? userRepositoryProvider.getIfAvailable()
                : null;
        if (userRepository != null) {
            AppUser persistedUser = null;
            String userId = user.getId();
            if (userId != null && !userId.isBlank()) {
                persistedUser = userRepository.findById(userId).orElse(null);
            }
            String userEmail = user.getEmail();
            if (persistedUser == null && userEmail != null && !userEmail.isBlank()) {
                persistedUser = userRepository.findByEmailIgnoreCase(userEmail.trim()).orElse(null);
            }
            if (persistedUser != null) {
                if (!persistedUser.isActive()) {
                    throw new AccessDeniedException("Inactive trainer accounts cannot modify course content");
                }
                if (!persistedUser.isCanEditCourseContent()) {
                    throw new AccessDeniedException(
                            "Course content editing permission has been revoked or not granted.");
                }
            }
        }

        TrainerRepository trainerRepository = trainerRepositoryProvider != null
                ? trainerRepositoryProvider.getIfAvailable()
                : null;
        if (trainerRepository != null) {
            List<Trainer> matchedTrainers = trainerRepository.findMatchingTrainers(user.getId(), user.getEmail(), null);
            if (!matchedTrainers.isEmpty()) {
                boolean hasActivePermittedProfile = false;
                for (Trainer trainer : matchedTrainers) {
                    if (trainer == null) {
                        continue;
                    }
                    String status = trainer.getStatus();
                    boolean activeProfile = status == null || !"Inactive".equalsIgnoreCase(status.trim());
                    if (activeProfile && trainer.isCanEditCourseContent()) {
                        hasActivePermittedProfile = true;
                        break;
                    }
                }
                if (!hasActivePermittedProfile) {
                    throw new AccessDeniedException(
                            "Trainer profile is inactive or lacks course content editing permission.");
                }
            }
        }
    }

    public void validateExpectedVersion(
            @Nullable Long currentVersion,
            @Nullable Long expectedVersion,
            @NonNull String entityLabel) {
        if (expectedVersion == null) {
            return;
        }
        long current = currentVersion != null ? currentVersion : 0L;
        if (!Objects.equals(current, expectedVersion)) {
            throw new ResourceConflictException(
                    "This " + entityLabel + " was modified concurrently by another user. Refresh the curriculum before saving.");
        }
    }

    public void touchCourse(@Nullable Long courseId) {
        CourseRepository courseRepository = courseRepositoryProvider != null
                ? courseRepositoryProvider.getIfAvailable()
                : null;
        if (courseRepository != null && courseId != null) {
            courseRepository.touchUpdatedAt(courseId, LocalDateTime.now());
        }
    }

    @NonNull
    public Map<Long, CourseSharingStats> resolveCourseSharingStats(
            @NonNull Collection<Long> courseIds,
            @NonNull Map<Long, String> courseTitleById) {
        if (courseIds.isEmpty()) {
            return new LinkedHashMap<>();
        }

        BatchRepository batchRepository = batchRepositoryProvider != null
                ? batchRepositoryProvider.getIfAvailable()
                : null;
        BatchCourseRepository batchCourseRepository = batchCourseRepositoryProvider != null
                ? batchCourseRepositoryProvider.getIfAvailable()
                : null;
        TrainerAssignmentRepository trainerAssignmentRepository = trainerAssignmentRepositoryProvider != null
                ? trainerAssignmentRepositoryProvider.getIfAvailable()
                : null;

        Map<String, String> batchNamesById = new HashMap<>();
        Map<String, List<String>> legacyBatchesByNormalizedCourse = new HashMap<>();
        if (batchRepository != null) {
            for (Object[] row : batchRepository.findAllBatchTrainerSummaries()) {
                if (row == null || row.length < 2 || row[0] == null) {
                    continue;
                }
                String batchId = row[0].toString().trim();
                String batchName = row[1] != null ? row[1].toString().trim() : batchId;
                if (!batchId.isBlank()) {
                    batchNamesById.put(batchId, batchName.isBlank() ? batchId : batchName);
                }
                if (row.length >= 6 && row[5] != null) {
                    String legacyCourse = row[5].toString().trim().toLowerCase(Locale.ROOT);
                    if (!legacyCourse.isEmpty()) {
                        legacyBatchesByNormalizedCourse
                                .computeIfAbsent(legacyCourse, k -> new ArrayList<>())
                                .add(batchId);
                    }
                }
            }
        }

        Map<Long, Set<String>> batchIdsByCourseId = new HashMap<>();
        if (batchCourseRepository != null) {
            for (BatchCourse bc : batchCourseRepository.findByCourseIdIn(courseIds)) {
                Long cid = bc.getCourseId();
                String bid = bc.getBatchId();
                if (cid != null && bid != null && !bid.isBlank()) {
                    batchIdsByCourseId.computeIfAbsent(cid, k -> new LinkedHashSet<>()).add(bid.trim());
                }
            }
        }

        Map<Long, Set<String>> trainerIdsByCourseId = new HashMap<>();
        if (trainerAssignmentRepository != null) {
            for (TrainerAssignment ta : trainerAssignmentRepository.findByCourseIdInAndActiveTrue(courseIds)) {
                Long cid = ta.getCourseId();
                String tid = ta.getTrainerId();
                if (cid != null && tid != null && !tid.isBlank()) {
                    trainerIdsByCourseId.computeIfAbsent(cid, k -> new LinkedHashSet<>()).add(tid.trim());
                }
            }
        }

        Map<Long, CourseSharingStats> result = new LinkedHashMap<>();
        for (Long courseId : courseIds) {
            if (courseId == null) {
                continue;
            }
            Set<String> linkedBatchIds = new LinkedHashSet<>(
                    batchIdsByCourseId.getOrDefault(courseId, Collections.emptySet()));
            String title = courseTitleById.get(courseId);
            if (title != null && !title.isBlank()) {
                List<String> legacyIds = legacyBatchesByNormalizedCourse.get(title.trim().toLowerCase(Locale.ROOT));
                if (legacyIds != null) {
                    for (String legacyId : legacyIds) {
                        if (legacyId != null && !legacyId.isBlank()) {
                            linkedBatchIds.add(legacyId);
                        }
                    }
                }
            }

            List<String> batchNames = new ArrayList<>(linkedBatchIds.size());
            for (String bid : linkedBatchIds) {
                String label = batchNamesById.getOrDefault(bid, bid);
                if (label != null && !label.isBlank()) {
                    batchNames.add(label);
                }
            }

            Set<String> courseTrainers = trainerIdsByCourseId.get(courseId);
            int trainerCount = courseTrainers != null ? courseTrainers.size() : 0;
            result.put(courseId, new CourseSharingStats(batchNames, trainerCount));
        }
        return result;
    }
}
