package com.lms.backend.enrolment;

import com.lms.backend.batch.Batch;
import com.lms.backend.batch.BatchCourse;
import com.lms.backend.batch.BatchCourseRepository;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.learning.course.Course;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentAccessResolver;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.trainer.TrainerAssignmentService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/**
 * Coordinates course access across batch assignments and direct learner enrolments
 * without removing learner progress records when temporary access changes occur.
 */
@Service
@Transactional(readOnly = true)
public class EnrolmentService {

    private static final Logger log = LoggerFactory.getLogger(EnrolmentService.class);

    private final CourseEnrolmentRepository courseEnrolmentRepository;
    private final BatchCourseRepository batchCourseRepository;
    private final BatchRepository batchRepository;
    private final CourseRepository courseRepository;
    private final StudentRepository studentRepository;
    private final StudentAccessResolver studentAccessResolver;
    private final TrainerAssignmentService trainerAssignmentService;

    public EnrolmentService(
            CourseEnrolmentRepository courseEnrolmentRepository,
            BatchCourseRepository batchCourseRepository,
            BatchRepository batchRepository,
            CourseRepository courseRepository,
            StudentRepository studentRepository,
            StudentAccessResolver studentAccessResolver,
            TrainerAssignmentService trainerAssignmentService) {
        this.courseEnrolmentRepository = courseEnrolmentRepository;
        this.batchCourseRepository = batchCourseRepository;
        this.batchRepository = batchRepository;
        this.courseRepository = courseRepository;
        this.studentRepository = studentRepository;
        this.studentAccessResolver = studentAccessResolver;
        this.trainerAssignmentService = trainerAssignmentService;
    }

    @Transactional
    public List<Long> setBatchCoursesAndSync(
            @NonNull String batchId,
            @Nullable Collection<Long> requestedCourseIds,
            @Nullable Collection<String> previousStudentIds,
            @Nullable Collection<String> currentStudentIds) {
        List<Long> validCourseIds = validateAndDistinctCourseIds(requestedCourseIds);

        batchCourseRepository.deleteByBatchId(batchId);
        batchCourseRepository.flush();

        if (!validCourseIds.isEmpty()) {
            List<BatchCourse> newLinks = new ArrayList<>(validCourseIds.size());
            for (Long courseId : validCourseIds) {
                newLinks.add(BatchCourse.builder()
                        .batchId(batchId)
                        .courseId(courseId)
                        .build());
            }
            batchCourseRepository.saveAll(newLinks);
            batchCourseRepository.flush();
        }

        Set<String> affectedLearnerIds = new LinkedHashSet<>();
        addNonBlankIds(affectedLearnerIds, previousStudentIds);
        addNonBlankIds(affectedLearnerIds, currentStudentIds);
        if (!affectedLearnerIds.isEmpty()) {
            syncEnrolmentsForLearners(affectedLearnerIds);
        }

        return validCourseIds;
    }

    @Transactional
    public void removeBatchAndSync(
            @NonNull String batchId,
            @Nullable Collection<String> formerStudentIds) {
        batchCourseRepository.deleteByBatchId(batchId);
        batchCourseRepository.flush();
        Set<String> affected = new LinkedHashSet<>();
        addNonBlankIds(affected, formerStudentIds);
        if (!affected.isEmpty()) {
            syncEnrolmentsForLearners(affected);
        }
    }

    @Transactional
    public void setDirectCoursesForLearner(
            @NonNull String learnerId,
            @Nullable Collection<Long> requestedCourseIds) {
        List<Long> validCourseIds = validateAndDistinctCourseIds(requestedCourseIds);
        Set<Long> directSet = new LinkedHashSet<>(validCourseIds);

        List<String> singleLearner = new ArrayList<>(1);
        singleLearner.add(learnerId);
        Map<Long, CourseEnrolment> existingByCourse = loadEnrolmentsByLearner(singleLearner)
                .getOrDefault(learnerId, Map.of());
        Set<Long> batchCourseIds = loadBatchCourseIdsByLearner(singleLearner)
                .getOrDefault(learnerId, Set.of());

        Set<Long> allCourseIds = new LinkedHashSet<>();
        allCourseIds.addAll(existingByCourse.keySet());
        allCourseIds.addAll(batchCourseIds);
        allCourseIds.addAll(directSet);

        List<CourseEnrolment> toSave = new ArrayList<>();
        for (Long courseId : allCourseIds) {
            boolean isDirect = directSet.contains(courseId);
            boolean shouldBeActive = isDirect || batchCourseIds.contains(courseId);
            CourseEnrolment existing = existingByCourse.get(courseId);
            if (existing == null) {
                if (shouldBeActive) {
                    toSave.add(CourseEnrolment.builder()
                            .learnerId(learnerId)
                            .courseId(courseId)
                            .directAssigned(isDirect)
                            .active(true)
                            .status(CourseEnrolment.STATUS_NOT_STARTED)
                            .progressPercent(0)
                            .build());
                }
            } else if (existing.isDirectAssigned() != isDirect || existing.isActive() != shouldBeActive) {
                existing.setDirectAssigned(isDirect);
                existing.setActive(shouldBeActive);
                toSave.add(existing);
            }
        }

        if (!toSave.isEmpty()) {
            courseEnrolmentRepository.saveAll(toSave);
            courseEnrolmentRepository.flush();
        }
        refreshStudentSummaryFields(singleLearner);
    }

    @Transactional
    public void assignBatchesToLearner(
            @NonNull String learnerId,
            @Nullable Collection<String> requestedBatchIds) {
        Set<String> desiredBatchIds = new LinkedHashSet<>();
        addNonBlankIds(desiredBatchIds, requestedBatchIds);

        List<String> learnerList = new ArrayList<>(1);
        learnerList.add(learnerId);
        List<Batch> currentBatches = batchRepository.findBatchesContainingAnyStudent(learnerList);
        Set<String> currentBatchIds = new LinkedHashSet<>();
        for (Batch batch : currentBatches) {
            if (batch != null && batch.getId() != null) {
                currentBatchIds.add(batch.getId());
            }
        }
        Map<String, Batch> targetBatchMap = new HashMap<>();
        if (!desiredBatchIds.isEmpty()) {
            List<Batch> foundTargets = batchRepository.findAllById(desiredBatchIds);
            for (Batch batch : foundTargets) {
                if (batch.getId() != null) {
                    targetBatchMap.put(batch.getId(), batch);
                }
            }
            if (targetBatchMap.size() != desiredBatchIds.size()) {
                for (String requestedId : desiredBatchIds) {
                    if (!targetBatchMap.containsKey(requestedId)) {
                        throw new BadRequestException("Batch not found: " + requestedId);
                    }
                }
            }
        }

        trainerAssignmentService.validateStudentBatchAssignmentsForTrainerConflicts(
                learnerId, currentBatchIds, desiredBatchIds);

        Map<String, Batch> modifiedBatches = new HashMap<>();

        for (Batch batch : currentBatches) {
            String batchId = batch.getId();
            if (batchId != null && !desiredBatchIds.contains(batchId)) {
                List<String> updatedIds = new ArrayList<>(batch.getStudentIds());
                if (updatedIds.remove(learnerId)) {
                    batch.setStudentIds(updatedIds);
                    batch.setEnrolled(updatedIds.size());
                    modifiedBatches.put(batchId, batch);
                }
            }
        }

        for (String targetId : desiredBatchIds) {
            Batch batch = targetBatchMap.get(targetId);
            if (batch == null) {
                continue;
            }
            List<String> currentIds = batch.getStudentIds();
            if (!currentIds.contains(learnerId)) {
                Integer capacity = batch.getCapacity();
                if (capacity != null && capacity > 0 && currentIds.size() >= capacity) {
                    String batchLabel = batch.getName() != null ? batch.getName() : batch.getId();
                    throw new BadRequestException("Batch " + batchLabel + " has reached maximum learner capacity");
                }
                List<String> updatedIds = new ArrayList<>(currentIds);
                updatedIds.add(learnerId);
                batch.setStudentIds(updatedIds);
                batch.setEnrolled(updatedIds.size());
                modifiedBatches.put(targetId, batch);
            }
        }

        if (!modifiedBatches.isEmpty()) {
            batchRepository.saveAll(Objects.requireNonNull(modifiedBatches.values()));
            batchRepository.flush();
        }

        syncEnrolmentsForLearners(List.of(learnerId));
    }

    @Transactional
    public void syncEnrolmentsForLearners(@Nullable Collection<String> learnerIds) {
        Set<String> distinctIds = new LinkedHashSet<>();
        addNonBlankIds(distinctIds, learnerIds);
        if (distinctIds.isEmpty()) {
            return;
        }

        Map<String, Map<Long, CourseEnrolment>> enrolmentsByLearner = loadEnrolmentsByLearner(distinctIds);
        Map<String, Set<Long>> batchCoursesByLearner = loadBatchCourseIdsByLearner(distinctIds);

        List<CourseEnrolment> toSave = new ArrayList<>();
        for (String learnerId : distinctIds) {
            Map<Long, CourseEnrolment> existingByCourse = enrolmentsByLearner.getOrDefault(learnerId, Map.of());
            Set<Long> batchCourseIds = batchCoursesByLearner.getOrDefault(learnerId, Set.of());

            Set<Long> candidateCourseIds = new LinkedHashSet<>(existingByCourse.keySet());
            candidateCourseIds.addAll(batchCourseIds);

            for (Long courseId : candidateCourseIds) {
                CourseEnrolment existing = existingByCourse.get(courseId);
                boolean isDirect = existing != null && existing.isDirectAssigned();
                boolean shouldBeActive = isDirect || batchCourseIds.contains(courseId);

                if (existing == null) {
                    if (shouldBeActive) {
                        toSave.add(CourseEnrolment.builder()
                                .learnerId(learnerId)
                                .courseId(courseId)
                                .directAssigned(false)
                                .active(true)
                                .status(CourseEnrolment.STATUS_NOT_STARTED)
                                .progressPercent(0)
                                .build());
                    }
                } else if (existing.isActive() != shouldBeActive) {
                    existing.setActive(shouldBeActive);
                    toSave.add(existing);
                }
            }
        }

        if (!toSave.isEmpty()) {
            courseEnrolmentRepository.saveAll(toSave);
            courseEnrolmentRepository.flush();
            log.debug("Synchronized {} course enrolment records for {} learners", toSave.size(), distinctIds.size());
        }

        refreshStudentSummaryFields(distinctIds);
    }

    public boolean isStudentEnrolled(@NonNull LmsUserDetails user, @NonNull Long courseId) {
        Set<String> studentIds = studentAccessResolver.resolveOwnStudentIds(user);
        if (studentIds.isEmpty()) {
            return false;
        }
        return courseEnrolmentRepository.existsByLearnerIdInAndCourseIdAndActiveTrue(studentIds, courseId);
    }

    public Set<Long> getActiveEnrolledCourseIds(@NonNull LmsUserDetails user) {
        Set<String> studentIds = studentAccessResolver.resolveOwnStudentIds(user);
        if (studentIds.isEmpty()) {
            return Set.of();
        }
        List<CourseEnrolment> active = courseEnrolmentRepository.findByLearnerIdInAndActiveTrue(studentIds);
        Set<Long> courseIds = new LinkedHashSet<>(active.size());
        for (CourseEnrolment enrolment : active) {
            if (enrolment.getCourseId() != null) {
                courseIds.add(enrolment.getCourseId());
            }
        }
        return courseIds;
    }

    public Set<Long> getTrainerAssignedCourseIds(@NonNull LmsUserDetails user) {
        return studentAccessResolver.resolveTrainerCourseIds(user);
    }

    public boolean isTrainerAssignedToCourse(@NonNull LmsUserDetails user, @NonNull Long courseId) {
        return getTrainerAssignedCourseIds(user).contains(courseId);
    }

    public Optional<Set<Long>> resolveRestrictedCourseIdsForCurrentUser() {
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isEmpty() || AuthContextUtils.isAdmin()) {
            return Optional.empty();
        }
        LmsUserDetails user = Objects.requireNonNull(currentUserOpt.get());
        if (AuthContextUtils.isTrainer()) {
            return Optional.of(getTrainerAssignedCourseIds(user));
        }
        if (AuthContextUtils.isStudent()) {
            return Optional.of(getActiveEnrolledCourseIds(user));
        }
        return Optional.of(Set.of());
    }

    public boolean canCurrentUserAccessCourse(@Nullable Long courseId) {
        if (courseId == null) {
            return false;
        }
        Optional<Set<Long>> restricted = resolveRestrictedCourseIdsForCurrentUser();
        return restricted.isEmpty() || restricted.get().contains(courseId);
    }

    public void verifyCurrentUserCanAccessCourse(@Nullable Long courseId) {
        if (!canCurrentUserAccessCourse(courseId)) {
            throw new AccessDeniedException("You do not have active access to this course");
        }
    }

    public List<Long> validateAndDistinctCourseIds(@Nullable Collection<Long> courseIds) {
        if (courseIds == null || courseIds.isEmpty()) {
            return List.of();
        }
        Set<Long> distinct = new LinkedHashSet<>();
        for (Long id : courseIds) {
            if (id != null && id > 0) {
                distinct.add(id);
            }
        }
        if (distinct.isEmpty()) {
            return List.of();
        }
        List<Course> found = courseRepository.findByIdIn(distinct);
        if (found.size() != distinct.size()) {
            Set<Long> foundIds = new LinkedHashSet<>(found.size());
            for (Course c : found) {
                if (c.getId() != null) {
                    foundIds.add(c.getId());
                }
            }
            for (Long expected : distinct) {
                if (!foundIds.contains(expected)) {
                    throw new BadRequestException("Referenced course does not exist: " + expected);
                }
            }
        }
        return new ArrayList<>(distinct);
    }

    @Transactional
    protected void refreshStudentSummaryFields(@NonNull Collection<String> learnerIds) {
        if (learnerIds.isEmpty()) {
            return;
        }
        List<Student> students = studentRepository.findAllById(learnerIds);
        if (students.isEmpty()) {
            return;
        }

        Map<String, List<String>> batchNamesByLearner = new HashMap<>();
        for (Object[] row : batchRepository.findBatchSummariesByStudentIdIn(learnerIds)) {
            if (row == null || row.length < 3 || row[0] == null || row[2] == null) {
                continue;
            }
            String sid = row[0].toString();
            String batchName = row[2].toString().trim();
            if (!batchName.isBlank()) {
                batchNamesByLearner.computeIfAbsent(sid, k -> new ArrayList<>()).add(batchName);
            }
        }

        List<CourseEnrolment> activeEnrolments = courseEnrolmentRepository.findByLearnerIdInAndActiveTrue(learnerIds);
        Set<Long> allCourseIds = new LinkedHashSet<>();
        Map<String, List<CourseEnrolment>> enrolmentsByLearner = new HashMap<>();
        for (CourseEnrolment enrolment : activeEnrolments) {
            if (enrolment.getCourseId() != null) {
                allCourseIds.add(enrolment.getCourseId());
            }
            if (enrolment.getLearnerId() != null) {
                enrolmentsByLearner.computeIfAbsent(enrolment.getLearnerId(), k -> new ArrayList<>()).add(enrolment);
            }
        }

        Map<Long, String> courseTitleById = new HashMap<>();
        if (!allCourseIds.isEmpty()) {
            for (Course course : courseRepository.findByIdIn(allCourseIds)) {
                if (course.getId() != null && course.getTitle() != null) {
                    courseTitleById.put(course.getId(), course.getTitle());
                }
            }
        }

        List<Student> updatedStudents = new ArrayList<>();
        for (Student student : students) {
            String sid = student.getId();
            if (sid == null) {
                continue;
            }
            List<String> batchNames = batchNamesByLearner.getOrDefault(sid, List.of());
            String nextBatch = batchNames.isEmpty() ? "Unassigned" : String.join(", ", batchNames);

            List<CourseEnrolment> learnerEnrolments = enrolmentsByLearner.getOrDefault(sid, List.of());
            List<String> courseTitles = new ArrayList<>(learnerEnrolments.size());
            int progressSum = 0;
            for (CourseEnrolment ce : learnerEnrolments) {
                String title = courseTitleById.get(ce.getCourseId());
                if (title != null && !title.isBlank()) {
                    courseTitles.add(title);
                }
                progressSum += ce.getProgressPercent();
            }
            String nextCourse = courseTitles.isEmpty() ? "Unassigned" : String.join(", ", courseTitles);
            int nextProgress = learnerEnrolments.isEmpty() ? 0 : Math.round((float) progressSum / learnerEnrolments.size());

            boolean changed = !Objects.equals(student.getBatch(), nextBatch)
                    || !Objects.equals(student.getCourse(), nextCourse)
                    || !Objects.equals(student.getProgress(), nextProgress);
            if (changed) {
                student.setBatch(nextBatch);
                student.setCourse(nextCourse);
                student.setProgress(nextProgress);
                updatedStudents.add(student);
            }
        }

        if (!updatedStudents.isEmpty()) {
            studentRepository.saveAll(updatedStudents);
        }
    }

    @NonNull
    private Map<String, Map<Long, CourseEnrolment>> loadEnrolmentsByLearner(@NonNull Collection<String> learnerIds) {
        Map<String, Map<Long, CourseEnrolment>> result = new HashMap<>();
        for (CourseEnrolment ce : courseEnrolmentRepository.findByLearnerIdIn(learnerIds)) {
            if (ce.getLearnerId() != null && ce.getCourseId() != null) {
                result.computeIfAbsent(ce.getLearnerId(), k -> new HashMap<>())
                        .put(ce.getCourseId(), ce);
            }
        }
        return result;
    }

    @NonNull
    private Map<String, Set<Long>> loadBatchCourseIdsByLearner(@NonNull Collection<String> learnerIds) {
        Map<String, Set<Long>> result = new HashMap<>();
        for (Object[] row : batchRepository.findBatchLearnerCoursePairsByStudentIdIn(learnerIds)) {
            if (row == null || row.length < 2 || row[0] == null || row[1] == null) {
                continue;
            }
            String studentId = row[0].toString();
            Long courseId = ((Number) row[1]).longValue();
            result.computeIfAbsent(studentId, k -> new LinkedHashSet<>()).add(courseId);
        }
        return result;
    }

    private static void addNonBlankIds(Set<String> target, @Nullable Collection<String> source) {
        if (source == null) {
            return;
        }
        for (String id : source) {
            if (id != null && !id.isBlank()) {
                target.add(id.trim());
            }
        }
    }
}
