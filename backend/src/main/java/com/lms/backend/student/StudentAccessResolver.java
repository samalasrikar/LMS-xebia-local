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
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

/**
 * Resolves effective student identity and enforces trainer teaching scope using explicit
 * {@code (trainerId, batchId, courseId)} assignments rather than whole-batch inheritance.
 * Uses request-scoped memoization so repeated permission/identity lookups within a single HTTP
 * request execute at most once while remaining stateless across requests.
 */
@Service
public class StudentAccessResolver {

    @NonNull
    private static final String REQUEST_CACHE_ATTR = "com.lms.backend.student.StudentAccessResolver.REQ_CACHE";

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

    @SuppressWarnings("unchecked")
    @NonNull
    private <T> T getOrComputeRequestCached(@NonNull String cacheKey, @NonNull Supplier<T> loader) {
        RequestAttributes attrs = RequestContextHolder.getRequestAttributes();
        if (attrs == null) {
            T uncached = loader.get();
            if (uncached == null) {
                throw new IllegalStateException("Request cache loader returned null for " + cacheKey);
            }
            return uncached;
        }
        Object rawMap = attrs.getAttribute(REQUEST_CACHE_ATTR, RequestAttributes.SCOPE_REQUEST);
        Map<String, Object> cache;
        if (rawMap instanceof Map<?, ?> existing) {
            cache = (Map<String, Object>) existing;
        } else {
            cache = new HashMap<>();
            attrs.setAttribute(REQUEST_CACHE_ATTR, cache, RequestAttributes.SCOPE_REQUEST);
        }
        Object cachedValue = cache.get(cacheKey);
        if (cachedValue != null) {
            return (T) cachedValue;
        }
        T computed = loader.get();
        if (computed == null) {
            throw new IllegalStateException("Request cache loader returned null for " + cacheKey);
        }
        cache.put(cacheKey, computed);
        return computed;
    }

    @NonNull
    private static String userCacheKey(@NonNull LmsUserDetails user) {
        String id = user.getId();
        String email = user.getEmail();
        return (id != null ? id : "") + "|" + (email != null ? email : "") + "|" + user.getRole();
    }

    @NonNull
    public Set<String> resolveOwnStudentIds(@NonNull LmsUserDetails user) {
        Set<String> cached = getOrComputeRequestCached("ownStudentIds:" + userCacheKey(user), () -> {
            Set<String> ids = new LinkedHashSet<>();
            String userId = user.getId();
            if (userId != null && !userId.isBlank()) {
                ids.add(userId.trim());
            }
            String email = user.getEmail();
            String name = user.getName();
            for (Student matched : studentRepository.findFirstMatchingByIdentifier(userId, email, name)) {
                String matchedId = matched.getId();
                if (matchedId != null && !matchedId.isBlank()) {
                    ids.add(matchedId.trim());
                }
            }
            return ids;
        });
        return new LinkedHashSet<>(cached);
    }

    @NonNull
    public String resolvePrimaryStudentId(@NonNull LmsUserDetails user) {
        return getOrComputeRequestCached("primaryStudentId:" + userCacheKey(user), () -> {
            String email = user.getEmail();
            if (email != null && !email.isBlank()) {
                Student byEmail = studentRepository.findByEmailIgnoreCase(email.trim()).orElse(null);
                String matchedId = byEmail != null ? byEmail.getId() : null;
                if (matchedId != null && !matchedId.isBlank()) {
                    return trimNonNull(matchedId);
                }
            }
            String userId = user.getId();
            if (userId != null && !userId.isBlank()) {
                return trimNonNull(userId);
            }
            String firstOwnId = resolveOwnStudentIds(user).stream().findFirst().orElse(null);
            return firstOwnId != null ? firstOwnId : "";
        });
    }

    @NonNull
    public Set<String> resolveTrainerIdentifiers(@NonNull LmsUserDetails user) {
        Set<String> identifiers = new LinkedHashSet<>();
        String userId = user.getId();
        if (userId != null && !userId.isBlank()) {
            identifiers.add(userId.trim().toLowerCase(Locale.ROOT));
        }
        String userEmail = user.getEmail();
        if (userEmail != null && !userEmail.isBlank()) {
            identifiers.add(userEmail.trim().toLowerCase(Locale.ROOT));
        }
        String userName = user.getName();
        if (userName != null && !userName.isBlank()) {
            identifiers.add(userName.trim().toLowerCase(Locale.ROOT));
        }
        if (trainerRepository != null) {
            for (Trainer trainer : trainerRepository.findMatchingTrainers(userId, userEmail, null)) {
                String trainerId = trainer.getId();
                if (trainerId != null && !trainerId.isBlank()) {
                    identifiers.add(trainerId.trim().toLowerCase(Locale.ROOT));
                }
            }
        }
        return identifiers;
    }

    @NonNull
    public Set<String> resolveTrainerProfileIds(@NonNull LmsUserDetails user) {
        Set<String> cached = getOrComputeRequestCached("trainerProfileIds:" + userCacheKey(user), () -> {
            Set<String> profileIds = new LinkedHashSet<>();
            String userId = user.getId();
            if (userId != null && !userId.isBlank()) {
                profileIds.add(userId.trim());
            }
            if (trainerRepository != null) {
                for (Trainer trainer : trainerRepository.findMatchingTrainers(userId, user.getEmail(), null)) {
                    String trainerId = trainer.getId();
                    if (trainerId != null && !trainerId.isBlank()) {
                        profileIds.add(trainerId.trim());
                    }
                }
            }
            return profileIds;
        });
        return new LinkedHashSet<>(cached);
    }

    @NonNull
    public List<TrainerAssignment> resolveTrainerActiveAssignments(@NonNull LmsUserDetails user) {
        List<TrainerAssignment> cached = getOrComputeRequestCached("trainerAssignments:" + userCacheKey(user), () -> {
            if (trainerAssignmentRepository == null) {
                return new ArrayList<>(0);
            }
            Set<String> profileIds = resolveTrainerProfileIds(user);
            if (profileIds.isEmpty()) {
                return new ArrayList<>(0);
            }
            return new ArrayList<>(trainerAssignmentRepository.findByTrainerIdInAndActiveTrue(profileIds));
        });
        return new ArrayList<>(cached);
    }

    @NonNull
    public Set<String> resolveTrainerAssignedBatchIds(@NonNull LmsUserDetails user) {
        List<TrainerAssignment> active = resolveTrainerActiveAssignments(user);
        if (active.isEmpty()) {
            return new LinkedHashSet<>(0);
        }
        Set<String> batchIds = new LinkedHashSet<>(active.size());
        for (TrainerAssignment ta : active) {
            String batchId = ta.getBatchId();
            if (batchId != null && !batchId.isBlank()) {
                batchIds.add(batchId.trim());
            }
        }
        return batchIds;
    }

    @NonNull
    public List<Batch> resolveTrainerAssignedBatches(@NonNull LmsUserDetails user) {
        Set<String> batchIds = resolveTrainerAssignedBatchIds(user);
        if (batchIds.isEmpty()) {
            return new ArrayList<>(0);
        }
        return batchRepository.findAllById(batchIds);
    }

    @NonNull
    public Set<String> resolveTrainerBatchKeys(@NonNull LmsUserDetails user) {
        List<Batch> batches = resolveTrainerAssignedBatches(user);
        if (batches.isEmpty()) {
            return new LinkedHashSet<>(0);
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
            return new LinkedHashSet<>(0);
        }
        Set<Long> courseIds = new LinkedHashSet<>(active.size());
        for (TrainerAssignment ta : active) {
            Long courseId = ta.getCourseId();
            if (courseId != null) {
                courseIds.add(courseId);
            }
        }
        return courseIds;
    }

    @NonNull
    public Set<String> resolveTrainerCourseTitlesLower(@NonNull LmsUserDetails user) {
        Set<String> cached = getOrComputeRequestCached("trainerCourseTitles:" + userCacheKey(user), () -> {
            Set<Long> courseIds = resolveTrainerCourseIds(user);
            if (courseIds.isEmpty() || courseRepository == null) {
                return new LinkedHashSet<>(0);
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
        });
        return new LinkedHashSet<>(cached);
    }

    @NonNull
    private Map<String, List<String>> loadBatchKeysById(@NonNull Collection<String> batchIds) {
        if (batchIds.isEmpty()) {
            return new HashMap<>(0);
        }
        Map<String, List<String>> keysById = new HashMap<>(batchIds.size());
        for (Object[] row : batchRepository.findBatchIdNameTitleByIdIn(batchIds)) {
            if (row == null || row.length < 3 || row[0] == null) {
                continue;
            }
            String bid = row[0].toString();
            List<String> keys = new ArrayList<>(3);
            keys.add(bid.trim().toLowerCase(Locale.ROOT));
            if (row[1] != null) {
                String name = row[1].toString().trim().toLowerCase(Locale.ROOT);
                if (!name.isEmpty()) keys.add(name);
            }
            if (row[2] != null) {
                String title = row[2].toString().trim().toLowerCase(Locale.ROOT);
                if (!title.isEmpty()) keys.add(title);
            }
            keysById.put(bid, keys);
        }
        return keysById;
    }

    @NonNull
    public TrainerTeachingScope resolveTrainerTeachingScope(@NonNull LmsUserDetails user) {
        return getOrComputeRequestCached("trainerTeachingScope:" + userCacheKey(user), () -> {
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

            Map<String, List<String>> batchKeysById = loadBatchKeysById(batchIds);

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
                List<String> keysForBatch = batchKeysById.getOrDefault(
                        ta.getBatchId(),
                        List.of(ta.getBatchId().trim().toLowerCase(Locale.ROOT)));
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
        });
    }

    @NonNull
    public TrainerCourseStudentAccess resolveTrainerCourseStudentAccess(@NonNull LmsUserDetails user) {
        return getOrComputeRequestCached("trainerCourseStudentAccess:" + userCacheKey(user), () -> {
            List<TrainerAssignment> active = resolveTrainerActiveAssignments(user);
            if (active.isEmpty()) {
                return TrainerCourseStudentAccess.empty();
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

            Map<String, List<String>> batchKeysById = loadBatchKeysById(batchIds);
            Map<String, Set<String>> studentIdsByBatchId = new HashMap<>(batchIds.size());
            if (!batchIds.isEmpty()) {
                for (Object[] pair : batchRepository.findBatchStudentPairsByBatchIdIn(batchIds)) {
                    if (pair != null && pair.length >= 2 && pair[0] != null && pair[1] != null) {
                        studentIdsByBatchId
                                .computeIfAbsent(pair[0].toString(), k -> new LinkedHashSet<>())
                                .add(pair[1].toString());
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

            Map<Long, Set<String>> enrolledByCourse = (!courseIds.isEmpty() && trainerAssignmentService != null)
                    ? trainerAssignmentService.loadEnrolledLearnersByCourse(courseIds)
                    : Map.of();

            Set<String> allBatchKeys = new LinkedHashSet<>();
            Map<String, Set<Long>> courseIdsByBatchKey = new HashMap<>();
            Map<String, Set<String>> courseTitlesByBatchKey = new HashMap<>();
            Set<String> allAllowedStudentIds = new LinkedHashSet<>();
            Map<Long, Set<String>> studentIdsByCourseId = new HashMap<>();
            Map<String, Set<String>> studentIdsByCourseTitleLower = new HashMap<>();

            for (TrainerAssignment ta : active) {
                if (ta.getBatchId() == null || ta.getCourseId() == null) {
                    continue;
                }
                Long cid = ta.getCourseId();
                List<String> keysForBatch = batchKeysById.getOrDefault(
                        ta.getBatchId(),
                        List.of(ta.getBatchId().trim().toLowerCase(Locale.ROOT)));
                String titleLower = titleByCourseId.get(cid);
                for (String key : keysForBatch) {
                    allBatchKeys.add(key);
                    courseIdsByBatchKey.computeIfAbsent(key, k -> new LinkedHashSet<>()).add(cid);
                    if (titleLower != null) {
                        courseTitlesByBatchKey.computeIfAbsent(key, k -> new LinkedHashSet<>()).add(titleLower);
                    }
                }

                Set<String> batchStudentIds = studentIdsByBatchId.get(ta.getBatchId());
                if (batchStudentIds != null && !batchStudentIds.isEmpty()) {
                    Set<String> enrolledInCourse = enrolledByCourse.getOrDefault(cid, Set.of());
                    if (!enrolledInCourse.isEmpty()) {
                        Set<String> courseStudents = studentIdsByCourseId.computeIfAbsent(cid, k -> new LinkedHashSet<>());
                        Set<String> titleStudents = titleLower != null
                                ? studentIdsByCourseTitleLower.computeIfAbsent(titleLower, k -> new LinkedHashSet<>())
                                : null;
                        for (String sid : batchStudentIds) {
                            if (sid != null && enrolledInCourse.contains(sid)) {
                                allAllowedStudentIds.add(sid);
                                courseStudents.add(sid);
                                if (titleStudents != null) {
                                    titleStudents.add(sid);
                                }
                            }
                        }
                    }
                }
            }

            TrainerTeachingScope teachingScope = new TrainerTeachingScope(
                    Collections.unmodifiableSet(batchIds),
                    Collections.unmodifiableSet(courseIds),
                    Collections.unmodifiableSet(courseTitlesLower),
                    Collections.unmodifiableSet(allBatchKeys),
                    courseIdsByBatchKey,
                    courseTitlesByBatchKey
            );

            return new TrainerCourseStudentAccess(
                    teachingScope,
                    new LinkedHashSet<>(allAllowedStudentIds),
                    studentIdsByCourseId,
                    studentIdsByCourseTitleLower
            );
        });
    }

    @NonNull
    public Set<String> resolveTrainerBatchStudentIds(@NonNull LmsUserDetails user) {
        Set<String> profileIds = resolveTrainerProfileIds(user);
        if (profileIds.isEmpty() || trainerAssignmentService == null) {
            return new LinkedHashSet<>(0);
        }
        return trainerAssignmentService.resolveScopedLearnerIdsForTrainer(profileIds);
    }

    @Nullable
    public Set<String> resolveAccessibleStudentIds() {
        LmsUserDetails user = AuthContextUtils.getCurrentUser().orElse(null);
        if (user == null || AuthContextUtils.isAdmin()) {
            return null;
        }
        if (AuthContextUtils.isStudent()) {
            return resolveOwnStudentIds(user);
        }
        if (AuthContextUtils.isTrainer()) {
            return resolveTrainerBatchStudentIds(user);
        }
        return new LinkedHashSet<>(0);
    }

    @NonNull
    public Set<String> resolveStudentBatchKeys(@NonNull Set<String> ownIds, @Nullable String legacyBatchName) {
        String keySuffix = String.join(",", ownIds) + "|" + (legacyBatchName != null ? legacyBatchName : "");
        Set<String> cached = getOrComputeRequestCached("studentBatchKeys:" + keySuffix, () -> {
            Set<String> keys = new LinkedHashSet<>();
            if (!ownIds.isEmpty()) {
                for (Object[] row : batchRepository.findBatchSummariesByStudentIdIn(ownIds)) {
                    if (row != null && row.length >= 3) {
                        if (row[1] != null && !row[1].toString().isBlank()) {
                            keys.add(row[1].toString().trim().toLowerCase(Locale.ROOT));
                        }
                        if (row[2] != null && !row[2].toString().isBlank()) {
                            keys.add(row[2].toString().trim().toLowerCase(Locale.ROOT));
                        }
                    }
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
        });
        return new LinkedHashSet<>(cached);
    }

    @NonNull
    public Set<Long> resolveStudentEnrolledCourseIds(@NonNull Set<String> ownIds) {
        Set<Long> cached = getOrComputeRequestCached("studentCourseIds:" + String.join(",", ownIds), () -> {
            if (ownIds.isEmpty() || courseEnrolmentRepository == null) {
                return new LinkedHashSet<>(0);
            }
            Set<Long> courseIds = new LinkedHashSet<>();
            for (CourseEnrolment enrolment : courseEnrolmentRepository.findByLearnerIdInAndActiveTrue(ownIds)) {
                if (enrolment.getCourseId() != null) {
                    courseIds.add(enrolment.getCourseId());
                }
            }
            return courseIds;
        });
        return new LinkedHashSet<>(cached);
    }

    @NonNull
    public Set<String> resolveStudentEnrolledCourseTitlesLower(@NonNull Set<String> ownIds) {
        Set<String> cached = getOrComputeRequestCached("studentCourseTitles:" + String.join(",", ownIds), () -> {
            Set<Long> enrolledIds = resolveStudentEnrolledCourseIds(ownIds);
            if (enrolledIds.isEmpty() || courseRepository == null) {
                return new LinkedHashSet<>(0);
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
        });
        return new LinkedHashSet<>(cached);
    }

    @Nullable
    public String resolveEffectiveStudentId(@Nullable String requestedStudentId) {
        LmsUserDetails user = AuthContextUtils.getCurrentUser().orElse(null);
        if (user == null || AuthContextUtils.isAdmin()) {
            return requestedStudentId;
        }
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
        @NonNull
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

        public boolean teachesBatch(@Nullable String batchKey) {
            if (batchKey == null || batchKey.isBlank()) {
                return false;
            }
            return allBatchKeysLower.contains(batchKey.trim().toLowerCase(Locale.ROOT));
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

    public record TrainerCourseStudentAccess(
            @NonNull TrainerTeachingScope teachingScope,
            @NonNull Set<String> allAllowedStudentIds,
            @NonNull Map<Long, Set<String>> studentIdsByCourseId,
            @NonNull Map<String, Set<String>> studentIdsByCourseTitleLower
    ) {
        @NonNull
        public static TrainerCourseStudentAccess empty() {
            return new TrainerCourseStudentAccess(
                    TrainerTeachingScope.empty(),
                    new LinkedHashSet<>(0),
                    new HashMap<>(0),
                    new HashMap<>(0));
        }

        public boolean canAccessStudentForCourse(
                @Nullable String studentId,
                @Nullable Long courseId,
                @Nullable String courseTitle) {
            if (studentId == null || studentId.isBlank()) {
                return false;
            }
            String trimmedStudentId = studentId.trim();
            if (courseId != null) {
                return studentIdsByCourseId.getOrDefault(courseId, Set.of()).contains(trimmedStudentId);
            }
            if (courseTitle != null && !courseTitle.isBlank()) {
                return studentIdsByCourseTitleLower
                        .getOrDefault(courseTitle.trim().toLowerCase(Locale.ROOT), Set.of())
                        .contains(trimmedStudentId);
            }
            return allAllowedStudentIds.contains(trimmedStudentId);
        }
    }

    // JDK String.trim() lacks @NonNull return annotation under Eclipse JDT.
    @SuppressWarnings("null")
    @NonNull
    private static String trimNonNull(@NonNull String value) {
        return value.trim();
    }
}
