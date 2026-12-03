package com.lms.backend.trainer;

import com.lms.backend.batch.Batch;
import com.lms.backend.batch.BatchCourse;
import com.lms.backend.batch.BatchCourseRepository;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.enrolment.CourseEnrolmentRepository;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.AffectedTrainerAssignment;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.BatchCourseOptionView;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.BatchCourseTrainersView;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.BatchCourseTrainersWorkspaceResponse;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.CoTrainerSummary;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.TrainerAssignmentPairInput;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.TrainerAssignmentsWorkspaceResponse;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.TrainerBatchWorkspaceGroup;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * Authoritative service managing explicit {@code (trainerId, batchId, courseId)} teaching
 * assignments. Teaching assignments always require both a valid batch and a course belonging
 * to that batch; direct course teaching without a batch is disallowed.
 */
@Service
@Transactional(readOnly = true)
public class TrainerAssignmentService {

    private static final Logger log = LoggerFactory.getLogger(TrainerAssignmentService.class);

    private final TrainerAssignmentRepository assignmentRepository;
    private final TrainerRepository trainerRepository;
    private final BatchRepository batchRepository;
    private final BatchCourseRepository batchCourseRepository;
    private final CourseRepository courseRepository;
    private final CourseEnrolmentRepository courseEnrolmentRepository;

    public TrainerAssignmentService(
            TrainerAssignmentRepository assignmentRepository,
            TrainerRepository trainerRepository,
            BatchRepository batchRepository,
            BatchCourseRepository batchCourseRepository,
            CourseRepository courseRepository,
            CourseEnrolmentRepository courseEnrolmentRepository) {
        this.assignmentRepository = assignmentRepository;
        this.trainerRepository = trainerRepository;
        this.batchRepository = batchRepository;
        this.batchCourseRepository = batchCourseRepository;
        this.courseRepository = courseRepository;
        this.courseEnrolmentRepository = courseEnrolmentRepository;
    }

    public TrainerAssignmentsWorkspaceResponse getTrainerAssignmentsWorkspace(@NonNull String rawTrainerId) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        String trainerId = requireNonBlankId(rawTrainerId, "Trainer ID is required");
        Trainer trainer = trainerRepository.findById(trainerId)
                .orElseThrow(() -> new ResourceNotFoundException("Trainer not found with id: " + trainerId));

        List<Batch> allBatches = batchRepository.findAll();
        allBatches.sort(Comparator.comparing(
                b -> b.getName() != null ? b.getName() : (b.getId() != null ? b.getId() : ""),
                String.CASE_INSENSITIVE_ORDER));

        Map<String, Batch> batchById = new LinkedHashMap<>();
        List<String> batchIds = new ArrayList<>(allBatches.size());
        for (Batch batch : allBatches) {
            if (batch.getId() != null) {
                batchById.put(batch.getId(), batch);
                batchIds.add(batch.getId());
            }
        }

        List<BatchCourse> allBatchCourses = batchIds.isEmpty()
                ? List.of()
                : batchCourseRepository.findByBatchIdIn(batchIds);
        List<TrainerAssignment> allActiveAssignments = assignmentRepository.findByActiveTrue();

        Set<Long> courseIds = new LinkedHashSet<>();
        Set<String> trainerIds = new LinkedHashSet<>();
        for (BatchCourse bc : allBatchCourses) {
            if (bc.getCourseId() != null) {
                courseIds.add(bc.getCourseId());
            }
        }
        for (TrainerAssignment ta : allActiveAssignments) {
            if (ta.getCourseId() != null) {
                courseIds.add(ta.getCourseId());
            }
            if (ta.getTrainerId() != null) {
                trainerIds.add(ta.getTrainerId());
            }
        }

        Map<Long, String> courseTitleById = loadCourseTitles(courseIds);
        Map<String, Trainer> trainerById = loadTrainerMap(trainerIds);

        Map<String, List<Long>> courseIdsByBatch = new HashMap<>();
        for (BatchCourse bc : allBatchCourses) {
            if (bc.getBatchId() != null && bc.getCourseId() != null) {
                courseIdsByBatch.computeIfAbsent(bc.getBatchId(), k -> new ArrayList<>()).add(bc.getCourseId());
            }
        }

        // Index active assignments per (batchId, courseId) -> trainers
        Map<String, Map<Long, List<TrainerAssignment>>> assignmentsByBatchCourse = new HashMap<>();
        List<TrainerAssignment> targetTrainerAssignments = new ArrayList<>();
        for (TrainerAssignment ta : allActiveAssignments) {
            if (ta.getBatchId() == null || ta.getCourseId() == null) {
                continue;
            }
            assignmentsByBatchCourse
                    .computeIfAbsent(ta.getBatchId(), k -> new HashMap<>())
                    .computeIfAbsent(ta.getCourseId(), k -> new ArrayList<>())
                    .add(ta);
            if (trainerId.equalsIgnoreCase(ta.getTrainerId())) {
                targetTrainerAssignments.add(ta);
            }
        }

        Set<String> assignedBatchIds = new LinkedHashSet<>();
        Set<Long> uniqueCourseIds = new LinkedHashSet<>();
        for (TrainerAssignment ta : targetTrainerAssignments) {
            if (ta.getBatchId() != null) {
                assignedBatchIds.add(ta.getBatchId());
            }
            if (ta.getCourseId() != null) {
                uniqueCourseIds.add(ta.getCourseId());
            }
        }

        int scopedLearnersCount = countScopedLearners(targetTrainerAssignments, batchById, uniqueCourseIds);

        List<TrainerBatchWorkspaceGroup> batchGroups = new ArrayList<>(allBatches.size());
        for (Batch batch : allBatches) {
            String batchId = batch.getId();
            if (batchId == null) {
                continue;
            }
            List<Long> batchCourseIds = courseIdsByBatch.getOrDefault(batchId, List.of());
            Map<Long, List<TrainerAssignment>> byCourse =
                    assignmentsByBatchCourse.getOrDefault(batchId, Map.of());

            List<BatchCourseOptionView> courseViews = new ArrayList<>(batchCourseIds.size());
            int assignedCountInBatch = 0;
            for (Long courseId : batchCourseIds) {
                List<TrainerAssignment> rowList = byCourse.getOrDefault(courseId, List.of());
                List<CoTrainerSummary> coTrainers = new ArrayList<>(rowList.size());
                TrainerAssignment targetMatch = null;
                for (TrainerAssignment row : rowList) {
                    if (trainerId.equalsIgnoreCase(row.getTrainerId())) {
                        targetMatch = row;
                    }
                    Trainer matchedTrainer = trainerById.get(row.getTrainerId());
                    coTrainers.add(toCoTrainerSummary(row, matchedTrainer));
                }
                coTrainers.sort(Comparator.comparing(
                        t -> t.name() != null ? t.name() : "",
                        String.CASE_INSENSITIVE_ORDER));
                if (targetMatch != null) {
                    assignedCountInBatch++;
                }
                courseViews.add(new BatchCourseOptionView(
                        courseId,
                        courseTitleById.getOrDefault(courseId, "Course #" + courseId),
                        targetMatch != null,
                        targetMatch != null ? targetMatch.getId() : null,
                        targetMatch != null ? targetMatch.getAssignedAt() : null,
                        targetMatch != null ? targetMatch.getAssignedBy() : null,
                        coTrainers
                ));
            }
            courseViews.sort(Comparator.comparing(
                    c -> c.courseTitle() != null ? c.courseTitle() : "",
                    String.CASE_INSENSITIVE_ORDER));

            int enrolledCount = batch.getStudentIds() != null
                    ? batch.getStudentIds().size()
                    : (batch.getEnrolled() != null ? batch.getEnrolled() : 0);

            batchGroups.add(new TrainerBatchWorkspaceGroup(
                    batchId,
                    batch.getName() != null ? batch.getName() : batchId,
                    batch.getStatus(),
                    batch.getStartDate(),
                    batch.getEndDate(),
                    enrolledCount,
                    assignedCountInBatch,
                    courseViews
            ));
        }

        return new TrainerAssignmentsWorkspaceResponse(
                trainer.getId(),
                trainer.getName(),
                trainer.getEmail(),
                trainer.getSpecialization(),
                !"Inactive".equalsIgnoreCase(trainer.getStatus()),
                trainer.isCanEditCourseContent(),
                assignedBatchIds.size(),
                uniqueCourseIds.size(),
                targetTrainerAssignments.size(),
                scopedLearnersCount,
                batchGroups
        );
    }

    public BatchCourseTrainersWorkspaceResponse getBatchCourseTrainersWorkspace(@NonNull String rawBatchId) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        String batchId = requireNonBlankId(rawBatchId, "Batch ID is required");
        Batch batch = batchRepository.findById(batchId)
                .orElseThrow(() -> new ResourceNotFoundException("Batch not found with id: " + batchId));

        List<BatchCourse> batchCourses = batchCourseRepository.findByBatchId(batchId);
        List<TrainerAssignment> activeAssignments = assignmentRepository.findByBatchIdAndActiveTrue(batchId);

        Set<Long> courseIds = new LinkedHashSet<>();
        for (BatchCourse bc : batchCourses) {
            if (bc.getCourseId() != null) {
                courseIds.add(bc.getCourseId());
            }
        }
        Set<String> trainerIds = new LinkedHashSet<>();
        for (TrainerAssignment ta : activeAssignments) {
            if (ta.getTrainerId() != null) {
                trainerIds.add(ta.getTrainerId());
            }
        }

        Map<Long, String> courseTitleById = loadCourseTitles(courseIds);
        Map<String, Trainer> trainerById = loadTrainerMap(trainerIds);

        Map<Long, List<TrainerAssignment>> byCourse = new HashMap<>();
        for (TrainerAssignment ta : activeAssignments) {
            if (ta.getCourseId() != null) {
                byCourse.computeIfAbsent(ta.getCourseId(), k -> new ArrayList<>()).add(ta);
            }
        }

        List<BatchCourseTrainersView> courses = new ArrayList<>(courseIds.size());
        int unassignedCount = 0;
        for (Long courseId : courseIds) {
            List<TrainerAssignment> rows = byCourse.getOrDefault(courseId, List.of());
            List<CoTrainerSummary> trainers = new ArrayList<>(rows.size());
            for (TrainerAssignment row : rows) {
                trainers.add(toCoTrainerSummary(row, trainerById.get(row.getTrainerId())));
            }
            trainers.sort(Comparator.comparing(
                    t -> t.name() != null ? t.name() : "",
                    String.CASE_INSENSITIVE_ORDER));
            if (trainers.isEmpty()) {
                unassignedCount++;
            }
            courses.add(new BatchCourseTrainersView(
                    courseId,
                    courseTitleById.getOrDefault(courseId, "Course #" + courseId),
                    trainers.size(),
                    trainers
            ));
        }
        courses.sort(Comparator.comparing(
                c -> c.courseTitle() != null ? c.courseTitle() : "",
                String.CASE_INSENSITIVE_ORDER));

        int enrolledCount = batch.getStudentIds() != null
                ? batch.getStudentIds().size()
                : (batch.getEnrolled() != null ? batch.getEnrolled() : 0);

        return new BatchCourseTrainersWorkspaceResponse(
                batch.getId(),
                batch.getName() != null ? batch.getName() : batch.getId(),
                batch.getStatus(),
                batch.getStartDate(),
                batch.getEndDate(),
                enrolledCount,
                courses.size(),
                unassignedCount,
                courses
        );
    }

    /**
     * Replaces active course assignments for one {@code (trainerId, batchId)} without modifying any
     * assignments for that trainer in other batches.
     */
    @Transactional
    public TrainerAssignmentsWorkspaceResponse setBatchCoursesForTrainer(
            @NonNull String rawTrainerId,
            @NonNull String rawBatchId,
            @Nullable Collection<Long> requestedCourseIds) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        String trainerId = requireNonBlankId(rawTrainerId, "Trainer ID is required");
        String batchId = requireNonBlankId(rawBatchId, "Batch ID is required for teaching assignments");

        Trainer trainer = trainerRepository.findById(trainerId)
                .orElseThrow(() -> new ResourceNotFoundException("Trainer not found with id: " + trainerId));
        Batch batch = batchRepository.findById(batchId)
                .orElseThrow(() -> new ResourceNotFoundException("Batch not found with id: " + batchId));

        Set<Long> desiredCourseIds = sanitizeCourseIds(requestedCourseIds);
        validateCoursesBelongToBatch(batch, desiredCourseIds);

        String actor = resolveActorIdentifier();
        syncSingleTrainerBatchCourses(trainer.getId(), batchId, desiredCourseIds, actor);

        log.info("Updated teaching assignments for trainer={} batch={} courses={}",
                trainer.getId(), batchId, desiredCourseIds);
        return getTrainerAssignmentsWorkspace(trainer.getId());
    }

    /**
     * Atomically replaces multiple {@code (batchId, courseIds)} slices for one trainer when edited
     * across multiple batches in the Manage Assignments modal.
     */
    @Transactional
    public TrainerAssignmentsWorkspaceResponse replaceTrainerAssignments(
            @NonNull String rawTrainerId,
            @Nullable Collection<TrainerAssignmentPairInput> batchSelections) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        String trainerId = requireNonBlankId(rawTrainerId, "Trainer ID is required");
        Trainer trainer = trainerRepository.findById(trainerId)
                .orElseThrow(() -> new ResourceNotFoundException("Trainer not found with id: " + trainerId));

        Map<String, Set<Long>> desiredByBatch = new LinkedHashMap<>();
        if (batchSelections != null) {
            for (TrainerAssignmentPairInput input : batchSelections) {
                if (input == null) {
                    continue;
                }
                String batchId = requireNonBlankId(
                        input.batchId(),
                        "Batch ID is required for every teaching assignment; direct course assignments are disallowed");
                Set<Long> courseIds = sanitizeCourseIds(input.courseIds());
                desiredByBatch.computeIfAbsent(batchId, k -> new LinkedHashSet<>()).addAll(courseIds);
            }
        }

        if (!desiredByBatch.isEmpty()) {
            Map<String, Batch> batchMap = new HashMap<>();
            for (Batch b : batchRepository.findAllById(desiredByBatch.keySet())) {
                if (b.getId() != null) {
                    batchMap.put(b.getId(), b);
                }
            }
            for (Map.Entry<String, Set<Long>> entry : desiredByBatch.entrySet()) {
                Batch batch = batchMap.get(entry.getKey());
                if (batch == null) {
                    throw new ResourceNotFoundException("Batch not found with id: " + entry.getKey());
                }
                validateCoursesBelongToBatch(batch, entry.getValue());
            }
        }

        String actor = resolveActorIdentifier();
        List<TrainerAssignment> existingAll = assignmentRepository.findByTrainerId(trainer.getId());
        Map<String, TrainerAssignment> existingByKey = new HashMap<>(existingAll.size() * 2);
        for (TrainerAssignment ta : existingAll) {
            if (ta.getBatchId() != null && ta.getCourseId() != null) {
                existingByKey.put(tupleKey(ta.getBatchId(), ta.getCourseId()), ta);
            }
        }

        Set<String> desiredKeys = new LinkedHashSet<>();
        List<TrainerAssignment> toSave = new ArrayList<>();
        for (Map.Entry<String, Set<Long>> entry : desiredByBatch.entrySet()) {
            String batchId = entry.getKey();
            for (Long courseId : entry.getValue()) {
                String key = tupleKey(batchId, courseId);
                desiredKeys.add(key);
                TrainerAssignment existing = existingByKey.get(key);
                if (existing == null) {
                    toSave.add(TrainerAssignment.builder()
                            .trainerId(trainer.getId())
                            .batchId(batchId)
                            .courseId(courseId)
                            .active(true)
                            .status(TrainerAssignment.STATUS_ACTIVE)
                            .assignedBy(actor)
                            .build());
                } else if (!existing.isActive()) {
                    existing.setActive(true);
                    existing.setStatus(TrainerAssignment.STATUS_ACTIVE);
                    existing.setAssignedBy(actor);
                    toSave.add(existing);
                }
            }
        }

        for (TrainerAssignment existing : existingAll) {
            if (existing.getBatchId() == null || existing.getCourseId() == null) {
                continue;
            }
            String key = tupleKey(existing.getBatchId(), existing.getCourseId());
            if (!desiredKeys.contains(key) && existing.isActive()) {
                existing.setActive(false);
                existing.setStatus(TrainerAssignment.STATUS_INACTIVE);
                toSave.add(existing);
            }
        }

        if (!toSave.isEmpty()) {
            assignmentRepository.saveAll(toSave);
            assignmentRepository.flush();
        }
        return getTrainerAssignmentsWorkspace(trainer.getId());
    }

    /**
     * Replaces assigned co-trainers for a single {@code (batchId, courseId)} pair without affecting
     * other courses in that batch.
     */
    @Transactional
    public BatchCourseTrainersWorkspaceResponse setTrainersForBatchCourse(
            @NonNull String rawBatchId,
            @Nullable Long courseId,
            @Nullable Collection<String> requestedTrainerIds) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        String batchId = requireNonBlankId(rawBatchId, "Batch ID is required");
        if (courseId == null || courseId <= 0) {
            throw new BadRequestException("Course ID is required");
        }
        Batch batch = batchRepository.findById(batchId)
                .orElseThrow(() -> new ResourceNotFoundException("Batch not found with id: " + batchId));

        validateCoursesBelongToBatch(batch, Set.of(courseId));

        Set<String> desiredTrainerIds = sanitizeStringIds(requestedTrainerIds);
        validateTrainersExist(desiredTrainerIds);

        String actor = resolveActorIdentifier();
        syncSingleBatchCourseTrainers(batchId, courseId, desiredTrainerIds, actor);

        log.info("Updated co-trainers for batch={} course={} trainers={}",
                batchId, courseId, desiredTrainerIds);
        return getBatchCourseTrainersWorkspace(batchId);
    }

    /**
     * Optional batch-form sync helper invoked by {@code BatchService} after updating {@code batch_courses}.
     */
    @Transactional
    public void syncCourseTrainerInputsForBatch(
            @NonNull String batchId,
            @Nullable Collection<Batch.CourseTrainerInput> inputs) {
        if (inputs == null) {
            return;
        }
        Batch batch = batchRepository.findById(batchId)
                .orElseThrow(() -> new ResourceNotFoundException("Batch not found with id: " + batchId));

        Set<Long> validBatchCourses = new LinkedHashSet<>();
        for (BatchCourse bc : batchCourseRepository.findByBatchId(batchId)) {
            if (bc.getCourseId() != null) {
                validBatchCourses.add(bc.getCourseId());
            }
        }

        Set<String> allRequestedTrainerIds = new LinkedHashSet<>();
        Map<Long, Set<String>> desiredByCourse = new LinkedHashMap<>();
        for (Batch.CourseTrainerInput input : inputs) {
            if (input == null || input.courseId() == null) {
                continue;
            }
            if (!validBatchCourses.contains(input.courseId())) {
                throw new BadRequestException(
                        "Cannot assign trainer to course #" + input.courseId()
                                + " because it is not assigned to batch "
                                + (batch.getName() != null ? batch.getName() : batchId));
            }
            Set<String> ids = sanitizeStringIds(input.trainerIds());
            desiredByCourse.put(input.courseId(), ids);
            allRequestedTrainerIds.addAll(ids);
        }
        validateTrainersExist(allRequestedTrainerIds);

        String actor = resolveActorIdentifier();
        for (Map.Entry<Long, Set<String>> entry : desiredByCourse.entrySet()) {
            syncSingleBatchCourseTrainers(batchId, entry.getKey(), entry.getValue(), actor);
        }
    }

    /**
     * Checks active trainer assignments that would be orphaned by removing courses from {@code batchId}.
     */
    public List<AffectedTrainerAssignment> findActiveAffectedAssignments(
            @NonNull String batchId,
            @Nullable Collection<Long> removedCourseIds) {
        if (removedCourseIds == null || removedCourseIds.isEmpty()) {
            return List.of();
        }
        List<TrainerAssignment> activeRows =
                assignmentRepository.findByBatchIdAndCourseIdInAndActiveTrue(batchId, removedCourseIds);
        if (activeRows.isEmpty()) {
            return List.of();
        }

        Set<Long> courseIds = new LinkedHashSet<>();
        Set<String> trainerIds = new LinkedHashSet<>();
        for (TrainerAssignment row : activeRows) {
            if (row.getCourseId() != null) {
                courseIds.add(row.getCourseId());
            }
            if (row.getTrainerId() != null) {
                trainerIds.add(row.getTrainerId());
            }
        }

        Map<Long, String> courseTitleById = loadCourseTitles(courseIds);
        Map<String, Trainer> trainerById = loadTrainerMap(trainerIds);

        List<AffectedTrainerAssignment> affected = new ArrayList<>(activeRows.size());
        for (TrainerAssignment row : activeRows) {
            Trainer trainer = trainerById.get(row.getTrainerId());
            affected.add(new AffectedTrainerAssignment(
                    row.getId(),
                    row.getCourseId(),
                    courseTitleById.getOrDefault(row.getCourseId(), "Course #" + row.getCourseId()),
                    row.getTrainerId(),
                    trainer != null && trainer.getName() != null ? trainer.getName() : row.getTrainerId()
            ));
        }
        affected.sort(Comparator
                .comparing(AffectedTrainerAssignment::courseTitle, String.CASE_INSENSITIVE_ORDER)
                .thenComparing(AffectedTrainerAssignment::trainerName, String.CASE_INSENSITIVE_ORDER));
        return affected;
    }

    @Transactional
    public void deactivateAssignmentsForBatchCourses(
            @NonNull String batchId,
            @Nullable Collection<Long> removedCourseIds) {
        if (removedCourseIds == null || removedCourseIds.isEmpty()) {
            return;
        }
        List<TrainerAssignment> activeRows =
                assignmentRepository.findByBatchIdAndCourseIdInAndActiveTrue(batchId, removedCourseIds);
        if (activeRows.isEmpty()) {
            return;
        }
        for (TrainerAssignment row : activeRows) {
            row.setActive(false);
            row.setStatus(TrainerAssignment.STATUS_INACTIVE);
        }
        assignmentRepository.saveAll(activeRows);
        assignmentRepository.flush();
    }

    @Transactional
    public void deleteAllForTrainer(@NonNull String trainerId) {
        assignmentRepository.deleteByTrainerId(trainerId);
    }

    @Transactional
    public void deleteAllForBatch(@NonNull String batchId) {
        assignmentRepository.deleteByBatchId(batchId);
    }

    @Transactional
    public void deleteAllForCourse(@NonNull Long courseId) {
        assignmentRepository.deleteByCourseId(courseId);
    }

    /**
     * Computes exact scoped learner IDs reachable by a trainer through active {@code (batch, course)}
     * assignments: learner must be a member of the batch AND actively enrolled in the taught course.
     */
    public Set<String> resolveScopedLearnerIdsForTrainer(@NonNull Collection<String> trainerIds) {
        if (trainerIds.isEmpty()) {
            return Set.of();
        }
        List<TrainerAssignment> activeAssignments = assignmentRepository.findByTrainerIdInAndActiveTrue(trainerIds);
        if (activeAssignments.isEmpty()) {
            return Set.of();
        }

        Set<String> batchIds = new LinkedHashSet<>();
        Set<Long> courseIds = new LinkedHashSet<>();
        for (TrainerAssignment ta : activeAssignments) {
            if (ta.getBatchId() != null) {
                batchIds.add(ta.getBatchId());
            }
            if (ta.getCourseId() != null) {
                courseIds.add(ta.getCourseId());
            }
        }
        if (batchIds.isEmpty() || courseIds.isEmpty()) {
            return Set.of();
        }

        Map<String, Batch> batchMap = new HashMap<>();
        for (Batch b : batchRepository.findAllById(batchIds)) {
            if (b.getId() != null) {
                batchMap.put(b.getId(), b);
            }
        }

        return computeScopedLearnerIds(activeAssignments, batchMap, loadEnrolledLearnersByCourse(courseIds));
    }

    public Map<Long, Set<String>> loadEnrolledLearnersByCourse(@NonNull Collection<Long> courseIds) {
        if (courseIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, Set<String>> enrolledByCourse = new HashMap<>();
        for (Object[] row : courseEnrolmentRepository.findActiveCourseAndLearnerIdsByCourseIdIn(courseIds)) {
            if (row == null || row.length < 2 || row[0] == null || row[1] == null) {
                continue;
            }
            Long cid = ((Number) row[0]).longValue();
            String sid = row[1].toString();
            enrolledByCourse.computeIfAbsent(cid, k -> new LinkedHashSet<>()).add(sid);
        }
        return enrolledByCourse;
    }

    public static Set<String> computeScopedLearnerIds(
            @NonNull Collection<TrainerAssignment> activeAssignments,
            @NonNull Map<String, Batch> batchMap,
            @NonNull Map<Long, Set<String>> enrolledByCourse) {
        Set<String> scoped = new LinkedHashSet<>();
        for (TrainerAssignment ta : activeAssignments) {
            if (!ta.isActive() || ta.getBatchId() == null || ta.getCourseId() == null) {
                continue;
            }
            Batch batch = batchMap.get(ta.getBatchId());
            if (batch == null || batch.getStudentIds() == null || batch.getStudentIds().isEmpty()) {
                continue;
            }
            Set<String> enrolledInCourse = enrolledByCourse.get(ta.getCourseId());
            if (enrolledInCourse == null || enrolledInCourse.isEmpty()) {
                continue;
            }
            for (String studentId : batch.getStudentIds()) {
                if (studentId != null && enrolledInCourse.contains(studentId)) {
                    scoped.add(studentId);
                }
            }
        }
        return scoped;
    }

    private int countScopedLearners(
            List<TrainerAssignment> assignments,
            Map<String, Batch> batchById,
            Set<Long> uniqueCourseIds) {
        if (assignments.isEmpty() || uniqueCourseIds.isEmpty()) {
            return 0;
        }
        Map<Long, Set<String>> enrolledByCourse = loadEnrolledLearnersByCourse(uniqueCourseIds);
        return computeScopedLearnerIds(assignments, batchById, enrolledByCourse).size();
    }

    private void syncSingleTrainerBatchCourses(
            @NonNull String trainerId,
            @NonNull String batchId,
            @NonNull Set<Long> desiredCourseIds,
            @Nullable String actor) {
        List<TrainerAssignment> existingRows = assignmentRepository.findByTrainerIdAndBatchId(trainerId, batchId);
        Map<Long, TrainerAssignment> existingByCourse = new HashMap<>(existingRows.size() * 2);
        for (TrainerAssignment row : existingRows) {
            if (row.getCourseId() != null) {
                existingByCourse.put(row.getCourseId(), row);
            }
        }

        List<TrainerAssignment> toSave = new ArrayList<>();
        for (Long courseId : desiredCourseIds) {
            TrainerAssignment existing = existingByCourse.get(courseId);
            if (existing == null) {
                toSave.add(TrainerAssignment.builder()
                        .trainerId(trainerId)
                        .batchId(batchId)
                        .courseId(courseId)
                        .active(true)
                        .status(TrainerAssignment.STATUS_ACTIVE)
                        .assignedBy(actor)
                        .build());
            } else if (!existing.isActive()) {
                existing.setActive(true);
                existing.setStatus(TrainerAssignment.STATUS_ACTIVE);
                existing.setAssignedBy(actor);
                toSave.add(existing);
            }
        }

        for (TrainerAssignment existing : existingRows) {
            if (existing.getCourseId() != null
                    && !desiredCourseIds.contains(existing.getCourseId())
                    && existing.isActive()) {
                existing.setActive(false);
                existing.setStatus(TrainerAssignment.STATUS_INACTIVE);
                toSave.add(existing);
            }
        }

        if (!toSave.isEmpty()) {
            assignmentRepository.saveAll(toSave);
            assignmentRepository.flush();
        }
    }

    private void syncSingleBatchCourseTrainers(
            @NonNull String batchId,
            @NonNull Long courseId,
            @NonNull Set<String> desiredTrainerIds,
            @Nullable String actor) {
        List<TrainerAssignment> existingRows = assignmentRepository.findByBatchIdAndCourseId(batchId, courseId);
        Map<String, TrainerAssignment> existingByTrainer = new HashMap<>(existingRows.size() * 2);
        for (TrainerAssignment row : existingRows) {
            if (row.getTrainerId() != null) {
                existingByTrainer.put(row.getTrainerId(), row);
            }
        }

        List<TrainerAssignment> toSave = new ArrayList<>();
        for (String trainerId : desiredTrainerIds) {
            TrainerAssignment existing = existingByTrainer.get(trainerId);
            if (existing == null) {
                toSave.add(TrainerAssignment.builder()
                        .trainerId(trainerId)
                        .batchId(batchId)
                        .courseId(courseId)
                        .active(true)
                        .status(TrainerAssignment.STATUS_ACTIVE)
                        .assignedBy(actor)
                        .build());
            } else if (!existing.isActive()) {
                existing.setActive(true);
                existing.setStatus(TrainerAssignment.STATUS_ACTIVE);
                existing.setAssignedBy(actor);
                toSave.add(existing);
            }
        }

        for (TrainerAssignment existing : existingRows) {
            if (existing.getTrainerId() != null
                    && !desiredTrainerIds.contains(existing.getTrainerId())
                    && existing.isActive()) {
                existing.setActive(false);
                existing.setStatus(TrainerAssignment.STATUS_INACTIVE);
                toSave.add(existing);
            }
        }

        if (!toSave.isEmpty()) {
            assignmentRepository.saveAll(toSave);
            assignmentRepository.flush();
        }
    }

    private void validateCoursesBelongToBatch(@NonNull Batch batch, @NonNull Collection<Long> requestedCourseIds) {
        if (requestedCourseIds.isEmpty()) {
            return;
        }
        String batchId = Objects.requireNonNull(batch.getId());
        Set<Long> attachedCourseIds = new LinkedHashSet<>();
        for (BatchCourse bc : batchCourseRepository.findByBatchId(batchId)) {
            if (bc.getCourseId() != null) {
                attachedCourseIds.add(bc.getCourseId());
            }
        }

        Map<Long, String> requestedTitles = loadCourseTitles(requestedCourseIds);
        String batchLabel = batch.getName() != null ? batch.getName() : batchId;
        for (Long cid : requestedCourseIds) {
            if (!requestedTitles.containsKey(cid)) {
                throw new BadRequestException("Referenced course does not exist: " + cid);
            }
            if (!attachedCourseIds.contains(cid)) {
                String courseLabel = requestedTitles.getOrDefault(cid, "Course #" + cid);
                throw new BadRequestException(
                        "Course '" + courseLabel + "' is not assigned to batch '" + batchLabel
                                + "'. Attach the course to the batch before assigning a trainer.");
            }
        }
    }

    private void validateTrainersExist(@NonNull Collection<String> trainerIds) {
        if (trainerIds.isEmpty()) {
            return;
        }
        Map<String, Trainer> found = loadTrainerMap(trainerIds);
        if (found.size() != trainerIds.size()) {
            for (String tid : trainerIds) {
                if (!found.containsKey(tid)) {
                    throw new ResourceNotFoundException("Trainer not found with id: " + tid);
                }
            }
        }
    }

    private Map<Long, String> loadCourseTitles(@NonNull Collection<Long> courseIds) {
        if (courseIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, String> map = new HashMap<>(courseIds.size() * 2);
        for (Object[] row : courseRepository.findIdAndTitleByIdIn(courseIds)) {
            if (row != null && row.length >= 2 && row[0] != null && row[1] != null) {
                map.put(((Number) row[0]).longValue(), row[1].toString());
            }
        }
        return map;
    }

    private Map<String, Trainer> loadTrainerMap(@NonNull Collection<String> trainerIds) {
        if (trainerIds.isEmpty()) {
            return Map.of();
        }
        Map<String, Trainer> map = new HashMap<>(trainerIds.size() * 2);
        for (Trainer trainer : trainerRepository.findAllById(trainerIds)) {
            if (trainer != null && trainer.getId() != null) {
                map.put(trainer.getId(), trainer);
            }
        }
        return map;
    }

    private static CoTrainerSummary toCoTrainerSummary(
            @NonNull TrainerAssignment row,
            @Nullable Trainer trainer) {
        return new CoTrainerSummary(
                row.getTrainerId(),
                trainer != null && trainer.getName() != null ? trainer.getName() : row.getTrainerId(),
                trainer != null ? trainer.getEmail() : null,
                trainer != null ? trainer.getSpecialization() : null,
                trainer != null ? trainer.getStatus() : null,
                row.getId(),
                row.getAssignedBy(),
                row.getAssignedAt(),
                row.getUpdatedAt()
        );
    }

    private static String requireNonBlankId(@Nullable String raw, @NonNull String errorMessage) {
        if (raw == null || raw.isBlank()) {
            throw new BadRequestException(errorMessage);
        }
        return raw.trim();
    }

    private static Set<Long> sanitizeCourseIds(@Nullable Collection<Long> raw) {
        if (raw == null || raw.isEmpty()) {
            return Collections.emptySet();
        }
        Set<Long> clean = new LinkedHashSet<>();
        for (Long id : raw) {
            if (id == null || id <= 0) {
                throw new BadRequestException("Course ID must be a positive number");
            }
            clean.add(id);
        }
        return clean;
    }

    private static Set<String> sanitizeStringIds(@Nullable Collection<String> raw) {
        if (raw == null || raw.isEmpty()) {
            return Collections.emptySet();
        }
        Set<String> clean = new LinkedHashSet<>();
        for (String id : raw) {
            if (id != null && !id.isBlank()) {
                clean.add(id.trim());
            }
        }
        return clean;
    }

    private static String tupleKey(@NonNull String batchId, @NonNull Long courseId) {
        return batchId + "::" + courseId;
    }

    @Nullable
    private static String resolveActorIdentifier() {
        return AuthContextUtils.getCurrentUserEmail()
                .or(AuthContextUtils::getCurrentUserId)
                .orElse("SYSTEM");
    }
}
