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
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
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

    @NonNull
    public TrainerAssignmentsWorkspaceResponse getTrainerAssignmentsWorkspace(@NonNull String rawTrainerId) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        String trainerId = requireNonBlankId(rawTrainerId, "Trainer ID is required");
        Trainer trainer = trainerRepository.findById(trainerId).orElse(null);
        if (trainer == null) {
            throw new ResourceNotFoundException("Trainer not found with id: " + trainerId);
        }
        String entityTrainerId = trainer.getId();
        String resolvedTrainerId = (entityTrainerId != null && !entityTrainerId.isBlank())
                ? entityTrainerId
                : trainerId;

        List<Batch> allBatches = batchRepository.findAll();
        allBatches.sort(Comparator.comparing(
                b -> b.getName() != null ? b.getName() : (b.getId() != null ? b.getId() : ""),
                String.CASE_INSENSITIVE_ORDER));

        Map<String, Batch> batchById = new LinkedHashMap<>();
        List<String> batchIds = new ArrayList<>(allBatches.size());
        for (Batch batch : allBatches) {
            String batchId = batch.getId();
            if (batchId != null) {
                batchById.put(batchId, batch);
                batchIds.add(batchId);
            }
        }

        List<BatchCourse> allBatchCourses = batchIds.isEmpty()
                ? List.of()
                : batchCourseRepository.findByBatchIdIn(batchIds);
        List<TrainerAssignment> allActiveAssignments = assignmentRepository.findByActiveTrue();

        Set<Long> courseIds = new LinkedHashSet<>();
        Set<String> trainerIds = new LinkedHashSet<>();
        for (BatchCourse bc : allBatchCourses) {
            Long courseId = bc.getCourseId();
            if (courseId != null) {
                courseIds.add(courseId);
            }
        }
        for (TrainerAssignment ta : allActiveAssignments) {
            Long courseId = ta.getCourseId();
            if (courseId != null) {
                courseIds.add(courseId);
            }
            String taTrainerId = ta.getTrainerId();
            if (taTrainerId != null) {
                trainerIds.add(taTrainerId);
            }
        }

        Map<Long, String> courseTitleById = loadCourseTitles(courseIds);
        Map<String, Trainer> trainerById = loadTrainerMap(trainerIds);

        Map<String, List<Long>> courseIdsByBatch = new HashMap<>();
        for (BatchCourse bc : allBatchCourses) {
            String bcBatchId = bc.getBatchId();
            Long bcCourseId = bc.getCourseId();
            if (bcBatchId != null && bcCourseId != null) {
                courseIdsByBatch.computeIfAbsent(bcBatchId, k -> new ArrayList<>()).add(bcCourseId);
            }
        }

        // Index active assignments per (batchId, courseId) -> trainers
        Map<String, Map<Long, List<TrainerAssignment>>> assignmentsByBatchCourse = new HashMap<>();
        List<TrainerAssignment> targetTrainerAssignments = new ArrayList<>();
        for (TrainerAssignment ta : allActiveAssignments) {
            String taBatchId = ta.getBatchId();
            Long taCourseId = ta.getCourseId();
            if (taBatchId == null || taCourseId == null) {
                continue;
            }
            assignmentsByBatchCourse
                    .computeIfAbsent(taBatchId, k -> new HashMap<>())
                    .computeIfAbsent(taCourseId, k -> new ArrayList<>())
                    .add(ta);
            if (resolvedTrainerId.equalsIgnoreCase(ta.getTrainerId())) {
                targetTrainerAssignments.add(ta);
            }
        }

        Set<String> assignedBatchIds = new LinkedHashSet<>();
        Set<Long> uniqueCourseIds = new LinkedHashSet<>();
        for (TrainerAssignment ta : targetTrainerAssignments) {
            String taBatchId = ta.getBatchId();
            Long taCourseId = ta.getCourseId();
            if (taBatchId != null) {
                assignedBatchIds.add(taBatchId);
            }
            if (taCourseId != null) {
                uniqueCourseIds.add(taCourseId);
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
                if (courseId == null) {
                    continue;
                }
                List<TrainerAssignment> rowList = byCourse.getOrDefault(courseId, List.of());
                List<CoTrainerSummary> coTrainers = new ArrayList<>(rowList.size());
                TrainerAssignment targetMatch = null;
                for (TrainerAssignment row : rowList) {
                    if (row == null) {
                        continue;
                    }
                    if (resolvedTrainerId.equalsIgnoreCase(row.getTrainerId())) {
                        targetMatch = row;
                    }
                    Trainer matchedTrainer = trainerById.get(row.getTrainerId());
                    coTrainers.add(toCoTrainerSummary(row, matchedTrainer));
                }
                coTrainers.sort(CoTrainerSummary::compareByName);
                if (targetMatch != null) {
                    assignedCountInBatch++;
                }
                String courseTitleLabel = courseTitleById.get(courseId);
                if (courseTitleLabel == null) {
                    courseTitleLabel = "Course #" + courseId;
                }
                courseViews.add(new BatchCourseOptionView(
                        courseId,
                        courseTitleLabel,
                        targetMatch != null,
                        targetMatch != null ? targetMatch.getId() : null,
                        targetMatch != null ? targetMatch.getAssignedAt() : null,
                        targetMatch != null ? targetMatch.getAssignedBy() : null,
                        coTrainers
                ));
            }
            courseViews.sort(BatchCourseOptionView::compareByCourseTitle);

            int enrolledCount = batch.getStudentIds() != null
                    ? batch.getStudentIds().size()
                    : (batch.getEnrolled() != null ? batch.getEnrolled() : 0);

            String bName = batch.getName();
            batchGroups.add(new TrainerBatchWorkspaceGroup(
                    batchId,
                    bName != null ? bName : batchId,
                    batch.getStatus(),
                    batch.getStartDate(),
                    batch.getEndDate(),
                    enrolledCount,
                    assignedCountInBatch,
                    courseViews
            ));
        }

        return new TrainerAssignmentsWorkspaceResponse(
                resolvedTrainerId,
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

    @NonNull
    public BatchCourseTrainersWorkspaceResponse getBatchCourseTrainersWorkspace(@NonNull String rawBatchId) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        String batchId = requireNonBlankId(rawBatchId, "Batch ID is required");
        Batch batch = batchRepository.findById(batchId).orElse(null);
        if (batch == null) {
            throw new ResourceNotFoundException("Batch not found with id: " + batchId);
        }
        String entityBatchId = batch.getId();
        String resolvedBatchId = (entityBatchId != null && !entityBatchId.isBlank()) ? entityBatchId : batchId;
        String batchNameRaw = batch.getName();
        String resolvedBatchName = batchNameRaw != null ? batchNameRaw : resolvedBatchId;

        List<BatchCourse> batchCourses = batchCourseRepository.findByBatchId(resolvedBatchId);
        List<TrainerAssignment> activeAssignments = assignmentRepository.findByBatchIdAndActiveTrue(resolvedBatchId);

        Set<Long> courseIds = new LinkedHashSet<>();
        for (BatchCourse bc : batchCourses) {
            Long cid = bc.getCourseId();
            if (cid != null) {
                courseIds.add(cid);
            }
        }
        Set<String> trainerIds = new LinkedHashSet<>();
        for (TrainerAssignment ta : activeAssignments) {
            String tid = ta.getTrainerId();
            if (tid != null) {
                trainerIds.add(tid);
            }
        }

        Map<Long, String> courseTitleById = loadCourseTitles(courseIds);
        Map<String, Trainer> trainerById = loadTrainerMap(trainerIds);

        Map<Long, List<TrainerAssignment>> byCourse = new HashMap<>();
        for (TrainerAssignment ta : activeAssignments) {
            Long cid = ta.getCourseId();
            if (cid != null) {
                byCourse.computeIfAbsent(cid, k -> new ArrayList<>()).add(ta);
            }
        }

        List<BatchCourseTrainersView> courses = new ArrayList<>(courseIds.size());
        int unassignedCount = 0;
        for (Long courseId : courseIds) {
            if (courseId == null) {
                continue;
            }
            List<TrainerAssignment> rows = byCourse.getOrDefault(courseId, List.of());
            List<CoTrainerSummary> trainers = new ArrayList<>(rows.size());
            for (TrainerAssignment row : rows) {
                if (row != null) {
                    trainers.add(toCoTrainerSummary(row, trainerById.get(row.getTrainerId())));
                }
            }
            trainers.sort(CoTrainerSummary::compareByName);
            if (trainers.isEmpty()) {
                unassignedCount++;
            }
            String courseTitleLabel = courseTitleById.get(courseId);
            if (courseTitleLabel == null) {
                courseTitleLabel = "Course #" + courseId;
            }
            courses.add(new BatchCourseTrainersView(
                    courseId,
                    courseTitleLabel,
                    trainers.size(),
                    trainers
            ));
        }
        courses.sort(BatchCourseTrainersView::compareByCourseTitle);

        int enrolledCount = batch.getStudentIds() != null
                ? batch.getStudentIds().size()
                : (batch.getEnrolled() != null ? batch.getEnrolled() : 0);

        return new BatchCourseTrainersWorkspaceResponse(
                resolvedBatchId,
                resolvedBatchName,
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
    @NonNull
    public TrainerAssignmentsWorkspaceResponse setBatchCoursesForTrainer(
            @NonNull String rawTrainerId,
            @NonNull String rawBatchId,
            @Nullable Collection<Long> requestedCourseIds) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        String trainerId = requireNonBlankId(rawTrainerId, "Trainer ID is required");
        String batchId = requireNonBlankId(rawBatchId, "Batch ID is required for teaching assignments");

        Trainer trainer = trainerRepository.findById(trainerId).orElse(null);
        if (trainer == null) {
            throw new ResourceNotFoundException("Trainer not found with id: " + trainerId);
        }
        Batch batch = batchRepository.findById(batchId).orElse(null);
        if (batch == null) {
            throw new ResourceNotFoundException("Batch not found with id: " + batchId);
        }

        Set<Long> desiredCourseIds = sanitizeCourseIds(requestedCourseIds);
        validateCoursesBelongToBatch(batch, desiredCourseIds);

        String entityTrainerId = trainer.getId();
        String resolvedTrainerId = (entityTrainerId != null && !entityTrainerId.isBlank())
                ? entityTrainerId
                : trainerId;
        String actor = resolveActorIdentifier();
        syncSingleTrainerBatchCourses(resolvedTrainerId, batchId, desiredCourseIds, actor);

        log.info("Updated teaching assignments for trainer={} batch={} courses={}",
                resolvedTrainerId, batchId, desiredCourseIds);
        return getTrainerAssignmentsWorkspace(resolvedTrainerId);
    }

    /**
     * Atomically replaces multiple {@code (batchId, courseIds)} slices for one trainer when edited
     * across multiple batches in the Manage Assignments modal.
     */
    @Transactional
    @NonNull
    public TrainerAssignmentsWorkspaceResponse replaceTrainerAssignments(
            @NonNull String rawTrainerId,
            @Nullable Collection<TrainerAssignmentPairInput> batchSelections) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        String trainerId = requireNonBlankId(rawTrainerId, "Trainer ID is required");
        Trainer trainer = trainerRepository.findById(trainerId).orElse(null);
        if (trainer == null) {
            throw new ResourceNotFoundException("Trainer not found with id: " + trainerId);
        }
        String entityTrainerId = trainer.getId();
        String resolvedTrainerId = (entityTrainerId != null && !entityTrainerId.isBlank())
                ? entityTrainerId
                : trainerId;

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
            List<String> requestedBatchIds = new ArrayList<>(desiredByBatch.keySet());
            for (Batch b : batchRepository.findAllById(requestedBatchIds)) {
                String bId = b != null ? b.getId() : null;
                if (b != null && bId != null) {
                    batchMap.put(bId, b);
                }
            }
            for (Map.Entry<String, Set<Long>> entry : desiredByBatch.entrySet()) {
                String entryBatchId = entry.getKey();
                if (entryBatchId == null) {
                    continue;
                }
                Batch batch = batchMap.get(entryBatchId);
                if (batch == null) {
                    throw new ResourceNotFoundException("Batch not found with id: " + entryBatchId);
                }
                validateCoursesBelongToBatch(batch, entry.getValue());
            }
        }

        String actor = resolveActorIdentifier();
        List<TrainerAssignment> existingAll = assignmentRepository.findByTrainerId(resolvedTrainerId);
        Map<String, TrainerAssignment> existingByKey = new HashMap<>(existingAll.size() * 2);
        for (TrainerAssignment ta : existingAll) {
            String taBatchId = ta.getBatchId();
            Long taCourseId = ta.getCourseId();
            if (taBatchId != null && taCourseId != null) {
                existingByKey.put(tupleKey(taBatchId, taCourseId), ta);
            }
        }

        Set<String> desiredKeys = new LinkedHashSet<>();
        List<TrainerAssignment> toSave = new ArrayList<>();
        for (Map.Entry<String, Set<Long>> entry : desiredByBatch.entrySet()) {
            String batchId = entry.getKey();
            Set<Long> desiredCourses = entry.getValue();
            if (batchId == null || desiredCourses == null) {
                continue;
            }
            for (Long courseId : desiredCourses) {
                if (courseId == null) {
                    continue;
                }
                String key = tupleKey(batchId, courseId);
                desiredKeys.add(key);
                TrainerAssignment existing = existingByKey.get(key);
                if (existing == null) {
                    toSave.add(TrainerAssignment.builder()
                            .trainerId(resolvedTrainerId)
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
            String existingBatchId = existing.getBatchId();
            Long existingCourseId = existing.getCourseId();
            if (existingBatchId == null || existingCourseId == null) {
                continue;
            }
            String key = tupleKey(existingBatchId, existingCourseId);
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
        return getTrainerAssignmentsWorkspace(resolvedTrainerId);
    }

    /**
     * Replaces assigned co-trainers for a single {@code (batchId, courseId)} pair without affecting
     * other courses in that batch.
     */
    @Transactional
    @NonNull
    public BatchCourseTrainersWorkspaceResponse setTrainersForBatchCourse(
            @NonNull String rawBatchId,
            @Nullable Long courseId,
            @Nullable Collection<String> requestedTrainerIds) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        String batchId = requireNonBlankId(rawBatchId, "Batch ID is required");
        if (courseId == null || courseId <= 0) {
            throw new BadRequestException("Course ID is required");
        }
        Batch batch = batchRepository.findById(batchId).orElse(null);
        if (batch == null) {
            throw new ResourceNotFoundException("Batch not found with id: " + batchId);
        }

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
        Batch batch = batchRepository.findById(batchId).orElse(null);
        if (batch == null) {
            throw new ResourceNotFoundException("Batch not found with id: " + batchId);
        }

        Set<Long> validBatchCourses = new LinkedHashSet<>();
        for (BatchCourse bc : batchCourseRepository.findByBatchId(batchId)) {
            Long bcCourseId = bc.getCourseId();
            if (bcCourseId != null) {
                validBatchCourses.add(bcCourseId);
            }
        }

        Set<String> allRequestedTrainerIds = new LinkedHashSet<>();
        Map<Long, Set<String>> desiredByCourse = new LinkedHashMap<>();
        for (Batch.CourseTrainerInput input : inputs) {
            if (input == null || input.courseId() == null) {
                continue;
            }
            Long inputCourseId = input.courseId();
            if (!validBatchCourses.contains(inputCourseId)) {
                throw new BadRequestException(
                        "Cannot assign trainer to course #" + inputCourseId
                                + " because it is not assigned to batch "
                                + (batch.getName() != null ? batch.getName() : batchId));
            }
            Set<String> ids = sanitizeStringIds(input.trainerIds());
            desiredByCourse.put(inputCourseId, ids);
            allRequestedTrainerIds.addAll(ids);
        }
        validateTrainersExist(allRequestedTrainerIds);

        String actor = resolveActorIdentifier();
        for (Map.Entry<Long, Set<String>> entry : desiredByCourse.entrySet()) {
            Long entryCourseId = entry.getKey();
            Set<String> entryTrainerIds = entry.getValue();
            if (entryCourseId != null && entryTrainerIds != null) {
                syncSingleBatchCourseTrainers(batchId, entryCourseId, entryTrainerIds, actor);
            }
        }
    }

    /**
     * Checks active trainer assignments that would be orphaned by removing courses from {@code batchId}.
     */
    @NonNull
    public List<AffectedTrainerAssignment> findActiveAffectedAssignments(
            @NonNull String batchId,
            @Nullable Collection<Long> removedCourseIds) {
        if (removedCourseIds == null || removedCourseIds.isEmpty()) {
            return new ArrayList<>(0);
        }
        List<TrainerAssignment> activeRows =
                assignmentRepository.findByBatchIdAndCourseIdInAndActiveTrue(batchId, removedCourseIds);
        if (activeRows.isEmpty()) {
            return new ArrayList<>(0);
        }

        Set<Long> courseIds = new LinkedHashSet<>();
        Set<String> trainerIds = new LinkedHashSet<>();
        for (TrainerAssignment row : activeRows) {
            Long cid = row.getCourseId();
            if (cid != null) {
                courseIds.add(cid);
            }
            String tid = row.getTrainerId();
            if (tid != null) {
                trainerIds.add(tid);
            }
        }

        Map<Long, String> courseTitleById = loadCourseTitles(courseIds);
        Map<String, Trainer> trainerById = loadTrainerMap(trainerIds);

        List<AffectedTrainerAssignment> affected = new ArrayList<>(activeRows.size());
        for (TrainerAssignment row : activeRows) {
            String tid = row.getTrainerId();
            String safeTrainerId = tid != null ? tid : "";
            Long cid = row.getCourseId();
            String courseLabel = cid != null
                    ? courseTitleById.getOrDefault(cid, "Course #" + cid)
                    : "";
            Trainer trainer = tid != null ? trainerById.get(tid) : null;
            String trainerName = trainer != null && trainer.getName() != null
                    ? trainer.getName()
                    : safeTrainerId;
            affected.add(new AffectedTrainerAssignment(
                    row.getId(),
                    cid,
                    courseLabel,
                    safeTrainerId,
                    trainerName
            ));
        }
        affected.sort(AffectedTrainerAssignment::compareByCourseAndTrainer);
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
    @NonNull
    public Set<String> resolveScopedLearnerIdsForTrainer(@NonNull Collection<String> trainerIds) {
        if (trainerIds.isEmpty()) {
            return new LinkedHashSet<>(0);
        }
        List<TrainerAssignment> activeAssignments = assignmentRepository.findByTrainerIdInAndActiveTrue(trainerIds);
        if (activeAssignments.isEmpty()) {
            return new LinkedHashSet<>(0);
        }

        Set<String> batchIds = new LinkedHashSet<>();
        Set<Long> courseIds = new LinkedHashSet<>();
        for (TrainerAssignment ta : activeAssignments) {
            String taBatchId = ta.getBatchId();
            Long taCourseId = ta.getCourseId();
            if (taBatchId != null) {
                batchIds.add(taBatchId);
            }
            if (taCourseId != null) {
                courseIds.add(taCourseId);
            }
        }
        if (batchIds.isEmpty() || courseIds.isEmpty()) {
            return new LinkedHashSet<>(0);
        }

        Map<String, Batch> batchMap = new HashMap<>();
        for (Batch b : batchRepository.findAllById(batchIds)) {
            String bId = b != null ? b.getId() : null;
            if (b != null && bId != null) {
                batchMap.put(bId, b);
            }
        }

        return computeScopedLearnerIds(activeAssignments, batchMap, loadEnrolledLearnersByCourse(courseIds));
    }

    @NonNull
    public Map<Long, Set<String>> loadEnrolledLearnersByCourse(@NonNull Collection<Long> courseIds) {
        if (courseIds.isEmpty()) {
            return new HashMap<>(0);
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

    @NonNull
    public static Set<String> computeScopedLearnerIds(
            @NonNull Collection<TrainerAssignment> activeAssignments,
            @NonNull Map<String, Batch> batchMap,
            @NonNull Map<Long, Set<String>> enrolledByCourse) {
        Set<String> scoped = new LinkedHashSet<>();
        for (TrainerAssignment ta : activeAssignments) {
            String taBatchId = ta.getBatchId();
            Long taCourseId = ta.getCourseId();
            if (!ta.isActive() || taBatchId == null || taCourseId == null) {
                continue;
            }
            Batch batch = batchMap.get(taBatchId);
            if (batch == null || batch.getStudentIds() == null || batch.getStudentIds().isEmpty()) {
                continue;
            }
            Set<String> enrolledInCourse = enrolledByCourse.get(taCourseId);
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
            @NonNull List<TrainerAssignment> assignments,
            @NonNull Map<String, Batch> batchById,
            @NonNull Set<Long> uniqueCourseIds) {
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
            Long rowCourseId = row.getCourseId();
            if (rowCourseId != null) {
                existingByCourse.put(rowCourseId, row);
            }
        }

        List<TrainerAssignment> toSave = new ArrayList<>();
        for (Long courseId : desiredCourseIds) {
            if (courseId == null) {
                continue;
            }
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
            Long rowCourseId = existing.getCourseId();
            if (rowCourseId != null
                    && !desiredCourseIds.contains(rowCourseId)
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
            String rowTrainerId = row.getTrainerId();
            if (rowTrainerId != null) {
                existingByTrainer.put(rowTrainerId, row);
            }
        }

        List<TrainerAssignment> toSave = new ArrayList<>();
        for (String trainerId : desiredTrainerIds) {
            if (trainerId == null) {
                continue;
            }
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
            String rowTrainerId = existing.getTrainerId();
            if (rowTrainerId != null
                    && !desiredTrainerIds.contains(rowTrainerId)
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

    private void validateCoursesBelongToBatch(
            @NonNull Batch batch,
            @Nullable Collection<Long> requestedCourseIds) {
        if (requestedCourseIds == null || requestedCourseIds.isEmpty()) {
            return;
        }
        String batchId = batch.getId();
        if (batchId == null || batchId.isBlank()) {
            throw new BadRequestException("Batch ID is required");
        }
        Set<Long> attachedCourseIds = new LinkedHashSet<>();
        for (BatchCourse bc : batchCourseRepository.findByBatchId(batchId)) {
            Long bcCourseId = bc.getCourseId();
            if (bcCourseId != null) {
                attachedCourseIds.add(bcCourseId);
            }
        }

        Map<Long, String> requestedTitles = loadCourseTitles(requestedCourseIds);
        String batchLabel = batch.getName() != null ? batch.getName() : batchId;
        for (Long cid : requestedCourseIds) {
            if (cid == null) {
                continue;
            }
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

    @NonNull
    private Map<Long, String> loadCourseTitles(@NonNull Collection<Long> courseIds) {
        if (courseIds.isEmpty()) {
            return new HashMap<>(0);
        }
        Map<Long, String> map = new HashMap<>(courseIds.size() * 2);
        for (Object[] row : courseRepository.findIdAndTitleByIdIn(courseIds)) {
            if (row != null && row.length >= 2 && row[0] != null && row[1] != null) {
                map.put(((Number) row[0]).longValue(), row[1].toString());
            }
        }
        return map;
    }

    @NonNull
    private Map<String, Trainer> loadTrainerMap(@NonNull Collection<String> trainerIds) {
        if (trainerIds.isEmpty()) {
            return new HashMap<>(0);
        }
        Map<String, Trainer> map = new HashMap<>(trainerIds.size() * 2);
        for (Trainer trainer : trainerRepository.findAllById(trainerIds)) {
            String tid = trainer != null ? trainer.getId() : null;
            if (trainer != null && tid != null) {
                map.put(tid, trainer);
            }
        }
        return map;
    }

    @NonNull
    private static CoTrainerSummary toCoTrainerSummary(
            @NonNull TrainerAssignment row,
            @Nullable Trainer trainer) {
        String tid = row.getTrainerId();
        String safeTrainerId = tid != null ? tid : "";
        String entityName = trainer != null ? trainer.getName() : null;
        String trainerName = entityName != null ? entityName : safeTrainerId;
        return new CoTrainerSummary(
                safeTrainerId,
                trainerName,
                trainer != null ? trainer.getEmail() : null,
                trainer != null ? trainer.getSpecialization() : null,
                trainer != null ? trainer.getStatus() : null,
                row.getId(),
                row.getAssignedBy(),
                row.getAssignedAt(),
                row.getUpdatedAt()
        );
    }

    // JDK String.trim() lacks @NonNull return annotation under Eclipse JDT.
    @SuppressWarnings("null")
    @NonNull
    private static String requireNonBlankId(@Nullable String raw, @NonNull String errorMessage) {
        if (raw == null || raw.isBlank()) {
            throw new BadRequestException(errorMessage);
        }
        return raw.trim();
    }

    @NonNull
    private static Set<Long> sanitizeCourseIds(@Nullable Collection<Long> raw) {
        if (raw == null || raw.isEmpty()) {
            return new LinkedHashSet<>(0);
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

    @NonNull
    private static Set<String> sanitizeStringIds(@Nullable Collection<String> raw) {
        if (raw == null || raw.isEmpty()) {
            return new LinkedHashSet<>(0);
        }
        Set<String> clean = new LinkedHashSet<>();
        for (String id : raw) {
            if (id != null && !id.isBlank()) {
                clean.add(id.trim());
            }
        }
        return clean;
    }

    @NonNull
    private static String tupleKey(@NonNull String batchId, @NonNull Long courseId) {
        return batchId + "::" + courseId;
    }

    private static String resolveActorIdentifier() {
        return AuthContextUtils.getCurrentUserEmail()
                .or(AuthContextUtils::getCurrentUserId)
                .orElse("SYSTEM");
    }
}
