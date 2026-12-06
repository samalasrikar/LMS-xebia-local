package com.lms.backend.trainer;

import com.lms.backend.batch.Batch;
import com.lms.backend.batch.BatchCourse;
import com.lms.backend.batch.BatchCourseRepository;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.enrolment.CourseEnrolmentRepository;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.exception.ResourceConflictException;
import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.AffectedTrainerAssignment;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.BatchCourseOptionView;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.BatchCourseTrainersView;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.BatchCourseTrainersWorkspaceResponse;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.CoTrainerSummary;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.ConflictTrainerOption;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.TrainerAssignmentConflictView;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.TrainerAssignmentConflictsResponse;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.TrainerAssignmentPairInput;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.TrainerAssignmentsWorkspaceResponse;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.TrainerBatchWorkspaceGroup;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Authoritative service managing explicit {@code (trainerId, batchId, courseId)} teaching
 * assignments. Teaching assignments always require both a valid batch and a course belonging
 * to that batch; direct course teaching without a batch is disallowed.
 */
@Service
@Transactional(readOnly = true)
public class TrainerAssignmentService {

    private static final Logger log = LoggerFactory.getLogger(TrainerAssignmentService.class);

    public static final String CONFLICT_BATCH_COURSE_MULTIPLE_TRAINERS = "BATCH_COURSE_MULTIPLE_TRAINERS";
    public static final String CONFLICT_STUDENT_CROSS_BATCH_MULTIPLE_TRAINERS = "STUDENT_CROSS_BATCH_MULTIPLE_TRAINERS";
    private static final String POSTGRES_SINGLE_TRAINER_INDEX = "uk_trainer_assign_batch_course_active";

    private final TrainerAssignmentRepository assignmentRepository;
    private final TrainerRepository trainerRepository;
    private final BatchRepository batchRepository;
    private final BatchCourseRepository batchCourseRepository;
    private final CourseRepository courseRepository;
    private final CourseEnrolmentRepository courseEnrolmentRepository;
    private final StudentRepository studentRepository;
    private final JdbcTemplate jdbcTemplate;
    private final AtomicBoolean postgresPartialIndexEnsured = new AtomicBoolean(false);

    public TrainerAssignmentService(
            TrainerAssignmentRepository assignmentRepository,
            TrainerRepository trainerRepository,
            BatchRepository batchRepository,
            BatchCourseRepository batchCourseRepository,
            CourseRepository courseRepository,
            CourseEnrolmentRepository courseEnrolmentRepository,
            StudentRepository studentRepository,
            JdbcTemplate jdbcTemplate) {
        this.assignmentRepository = assignmentRepository;
        this.trainerRepository = trainerRepository;
        this.batchRepository = batchRepository;
        this.batchCourseRepository = batchCourseRepository;
        this.courseRepository = courseRepository;
        this.courseEnrolmentRepository = courseEnrolmentRepository;
        this.studentRepository = studentRepository;
        this.jdbcTemplate = jdbcTemplate;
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
        Map<String, Set<Long>> proposedBatchCourses = new LinkedHashMap<>();
        proposedBatchCourses.put(batchId, desiredCourseIds);
        validateProposedTrainerAssignments(resolvedTrainerId, proposedBatchCourses, false);

        String actor = resolveActorIdentifier();
        syncSingleTrainerBatchCourses(resolvedTrainerId, batchId, desiredCourseIds, actor);
        schedulePostgresSingleActiveBatchCourseIndexCheck();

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

        validateProposedTrainerAssignments(resolvedTrainerId, desiredByBatch, true);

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
        schedulePostgresSingleActiveBatchCourseIndexCheck();
        return getTrainerAssignmentsWorkspace(resolvedTrainerId);
    }

    /**
     * Replaces the assigned trainer for a single {@code (batchId, courseId)} pair without affecting
     * other courses in that batch. Enforces at most one active trainer per batch-course and per
     * student-course across batches.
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
        if (desiredTrainerIds.size() > 1) {
            throw new BadRequestException(
                    "Only one trainer can be assigned to a course within a batch. Remove extra selections before saving.");
        }
        validateTrainersExist(desiredTrainerIds);

        String actor = resolveActorIdentifier();
        syncSingleBatchCourseTrainers(batchId, courseId, desiredTrainerIds, actor);
        schedulePostgresSingleActiveBatchCourseIndexCheck();

        log.info("Updated trainer for batch={} course={} trainers={}",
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
            if (ids.size() > 1) {
                throw new BadRequestException(
                        "Only one trainer can be assigned to a course within a batch (course #" + inputCourseId + ").");
            }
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
        schedulePostgresSingleActiveBatchCourseIndexCheck();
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
                    ? resolveCourseLabel(cid, courseTitleById)
                    : "";
            Trainer trainer = tid != null ? trainerById.get(tid) : null;
            String rawTrainerName = trainer != null ? trainer.getName() : null;
            String trainerName = rawTrainerName != null && !rawTrainerName.isBlank()
                    ? rawTrainerName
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
        schedulePostgresSingleActiveBatchCourseIndexCheck();
    }

    @Transactional
    public void deleteAllForTrainer(@NonNull String trainerId) {
        assignmentRepository.deleteByTrainerId(trainerId);
        schedulePostgresSingleActiveBatchCourseIndexCheck();
    }

    @Transactional
    public void deleteAllForBatch(@NonNull String batchId) {
        assignmentRepository.deleteByBatchId(batchId);
        schedulePostgresSingleActiveBatchCourseIndexCheck();
    }

    @Transactional
    public void deleteAllForCourse(@NonNull Long courseId) {
        assignmentRepository.deleteByCourseId(courseId);
        schedulePostgresSingleActiveBatchCourseIndexCheck();
    }

    /**
     * Audits all active trainer assignments for Rule A (multiple trainers on one batch-course)
     * and Rule B (student enrolled in multiple batches taught by different trainers for one course).
     */
    @NonNull
    @Transactional(readOnly = true)
    public TrainerAssignmentConflictsResponse getAssignmentConflicts() {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        return detectAssignmentConflictsInternal();
    }

    /**
     * Internal conflict audit helper used both by the Admin conflict endpoint and startup diagnostics.
     */
    @NonNull
    public TrainerAssignmentConflictsResponse detectAssignmentConflictsInternal() {
        List<TrainerAssignment> allActive = assignmentRepository.findByActiveTrue();
        boolean indexActive = isPostgresPartialUniqueIndexActive();
        if (allActive.isEmpty()) {
            return new TrainerAssignmentConflictsResponse(0, 0, 0, indexActive, new ArrayList<>(0));
        }

        Map<String, String> batchNameById = loadBatchNames();
        Map<String, Set<String>> batchToStudents = new HashMap<>();
        Map<String, Set<String>> studentToBatches = new HashMap<>();
        for (Object[] pair : batchRepository.findAllBatchStudentPairs()) {
            if (pair == null || pair.length < 2 || pair[0] == null || pair[1] == null) {
                continue;
            }
            String bId = pair[0].toString();
            String sId = pair[1].toString();
            batchToStudents.computeIfAbsent(bId, k -> new LinkedHashSet<>()).add(sId);
            studentToBatches.computeIfAbsent(sId, k -> new LinkedHashSet<>()).add(bId);
        }

        Set<Long> courseIds = new LinkedHashSet<>();
        Set<String> trainerIds = new LinkedHashSet<>();
        Map<String, Map<Long, List<TrainerAssignment>>> byBatchCourse = new LinkedHashMap<>();
        for (TrainerAssignment ta : allActive) {
            String bId = ta.getBatchId();
            Long cId = ta.getCourseId();
            String tId = ta.getTrainerId();
            if (bId == null || cId == null || tId == null) {
                continue;
            }
            courseIds.add(cId);
            trainerIds.add(tId);
            byBatchCourse
                    .computeIfAbsent(bId, k -> new LinkedHashMap<>())
                    .computeIfAbsent(cId, k -> new ArrayList<>())
                    .add(ta);
        }

        Map<Long, String> courseTitleById = loadCourseTitles(courseIds);
        Map<String, Trainer> trainerById = loadTrainerMap(trainerIds);

        List<TrainerAssignmentConflictView> batchCourseConflicts = new ArrayList<>();
        for (Map.Entry<String, Map<Long, List<TrainerAssignment>>> batchEntry : byBatchCourse.entrySet()) {
            String bId = batchEntry.getKey();
            if (bId == null) {
                continue;
            }
            String bName = resolveBatchLabel(bId, batchNameById);
            int affectedStudents = batchToStudents.getOrDefault(bId, Set.of()).size();
            for (Map.Entry<Long, List<TrainerAssignment>> courseEntry : batchEntry.getValue().entrySet()) {
                Long cId = courseEntry.getKey();
                List<TrainerAssignment> rows = courseEntry.getValue();
                if (cId == null || rows == null || rows.size() <= 1) {
                    continue;
                }
                Set<String> distinctTrainers = new LinkedHashSet<>();
                for (TrainerAssignment row : rows) {
                    if (row.getTrainerId() != null) {
                        distinctTrainers.add(row.getTrainerId());
                    }
                }
                if (distinctTrainers.size() <= 1) {
                    continue;
                }
                String cTitle = resolveCourseLabel(cId, courseTitleById);
                List<ConflictTrainerOption> options = buildConflictTrainerOptions(rows, batchNameById, trainerById);
                String msg = distinctTrainers.size()
                        + " active trainers are assigned to '" + cTitle + "' in batch '" + bName
                        + "' (impacts " + affectedStudents + " enrolled learner"
                        + (affectedStudents == 1 ? "" : "s")
                        + "). Select a single trainer to resolve.";
                batchCourseConflicts.add(new TrainerAssignmentConflictView(
                        CONFLICT_BATCH_COURSE_MULTIPLE_TRAINERS,
                        bId,
                        bName,
                        cId,
                        cTitle,
                        null,
                        null,
                        null,
                        affectedStudents,
                        options,
                        msg
                ));
            }
        }

        // Cross-batch student conflicts: student belongs to >=2 batches having different active trainers for a course
        List<StudentCrossBatchConflictCandidate> studentCandidates = new ArrayList<>();
        Set<String> conflictStudentIds = new LinkedHashSet<>();
        for (Map.Entry<String, Set<String>> studentEntry : studentToBatches.entrySet()) {
            String studentId = studentEntry.getKey();
            Set<String> sBatches = studentEntry.getValue();
            if (studentId == null || sBatches == null || sBatches.size() <= 1) {
                continue;
            }
            Map<Long, List<TrainerAssignment>> assignmentsByCourseForStudent = new LinkedHashMap<>();
            Map<Long, Set<String>> batchesByCourseForStudent = new HashMap<>();
            Map<Long, Set<String>> trainersByCourseForStudent = new HashMap<>();
            for (String bId : sBatches) {
                Map<Long, List<TrainerAssignment>> courseMap = byBatchCourse.get(bId);
                if (courseMap == null) {
                    continue;
                }
                for (Map.Entry<Long, List<TrainerAssignment>> courseEntry : courseMap.entrySet()) {
                    Long cId = courseEntry.getKey();
                    List<TrainerAssignment> rows = courseEntry.getValue();
                    if (cId == null || rows == null || rows.isEmpty()) {
                        continue;
                    }
                    batchesByCourseForStudent.computeIfAbsent(cId, k -> new LinkedHashSet<>()).add(bId);
                    assignmentsByCourseForStudent.computeIfAbsent(cId, k -> new ArrayList<>()).addAll(rows);
                    for (TrainerAssignment row : rows) {
                        if (row.getTrainerId() != null) {
                            trainersByCourseForStudent
                                    .computeIfAbsent(cId, k -> new LinkedHashSet<>())
                                    .add(row.getTrainerId());
                        }
                    }
                }
            }
            for (Map.Entry<Long, Set<String>> cEntry : trainersByCourseForStudent.entrySet()) {
                Long cId = cEntry.getKey();
                Set<String> cTrainers = cEntry.getValue();
                Set<String> cBatches = batchesByCourseForStudent.getOrDefault(cId, Set.of());
                if (cId != null && cTrainers != null && cTrainers.size() > 1 && cBatches.size() > 1) {
                    conflictStudentIds.add(studentId);
                    List<TrainerAssignment> existingRows = assignmentsByCourseForStudent.get(cId);
                    studentCandidates.add(new StudentCrossBatchConflictCandidate(
                            studentId,
                            cId,
                            existingRows != null ? new ArrayList<>(existingRows) : new ArrayList<>(0)));
                }
            }
        }

        Map<String, Student> studentMap = loadStudentMap(conflictStudentIds);
        List<TrainerAssignmentConflictView> studentConflicts = new ArrayList<>(studentCandidates.size());
        for (StudentCrossBatchConflictCandidate candidate : studentCandidates) {
            Student st = studentMap.get(candidate.studentId());
            String stName = st != null && st.getName() != null ? st.getName() : candidate.studentId();
            String stEmail = st != null ? st.getEmail() : null;
            String cTitle = resolveCourseLabel(candidate.courseId(), courseTitleById);
            List<ConflictTrainerOption> options =
                    buildConflictTrainerOptions(candidate.assignments(), batchNameById, trainerById);
            String msg = "Learner " + stName + " (" + candidate.studentId()
                    + ") is assigned multiple trainers for '" + cTitle
                    + "' across different batches. Keep one trainer across all batches or adjust batch membership.";
            studentConflicts.add(new TrainerAssignmentConflictView(
                    CONFLICT_STUDENT_CROSS_BATCH_MULTIPLE_TRAINERS,
                    null,
                    null,
                    candidate.courseId(),
                    cTitle,
                    candidate.studentId(),
                    stName,
                    stEmail,
                    1,
                    options,
                    msg
            ));
        }

        List<TrainerAssignmentConflictView> combined = new ArrayList<>(
                batchCourseConflicts.size() + studentConflicts.size());
        combined.addAll(batchCourseConflicts);
        combined.addAll(studentConflicts);

        return new TrainerAssignmentConflictsResponse(
                batchCourseConflicts.size(),
                studentConflicts.size(),
                combined.size(),
                indexActive,
                combined
        );
    }

    /**
     * Validates proposed student membership and optional explicit course-trainer changes when saving
     * a batch, preventing creation or spread of multi-trainer conflicts for any enrolled student.
     */
    public void validateProposedBatchStateForBatchMutation(
            @NonNull String batchId,
            @Nullable Collection<Long> targetCourseIds,
            @Nullable Collection<String> nextStudentIds,
            @Nullable Collection<String> newlyAddedStudentIds,
            @Nullable Collection<Batch.CourseTrainerInput> explicitCourseTrainers) {
        Set<Long> courseSet = sanitizeCourseIds(targetCourseIds);
        if (courseSet.isEmpty()) {
            return;
        }
        Set<String> allStudents = sanitizeStringIds(nextStudentIds);
        Set<String> addedStudents = sanitizeStringIds(newlyAddedStudentIds);

        Map<Long, Set<String>> effectiveTrainersByCourse = new HashMap<>();
        for (TrainerAssignment ta : assignmentRepository.findByBatchIdAndCourseIdInAndActiveTrue(batchId, courseSet)) {
            Long cid = ta.getCourseId();
            String tid = ta.getTrainerId();
            if (cid != null && tid != null) {
                effectiveTrainersByCourse.computeIfAbsent(cid, k -> new LinkedHashSet<>()).add(tid);
            }
        }

        Set<Long> explicitlyModifiedCourses = new LinkedHashSet<>();
        if (explicitCourseTrainers != null) {
            for (Batch.CourseTrainerInput input : explicitCourseTrainers) {
                if (input == null || input.courseId() == null) {
                    continue;
                }
                Long cid = input.courseId();
                if (!courseSet.contains(cid)) {
                    continue;
                }
                Set<String> ids = sanitizeStringIds(input.trainerIds());
                if (ids.size() > 1) {
                    throw new BadRequestException(
                            "Only one trainer can be assigned to a course within a batch (course #" + cid + ").");
                }
                effectiveTrainersByCourse.put(cid, ids);
                explicitlyModifiedCourses.add(cid);
            }
        }

        if (!addedStudents.isEmpty()) {
            for (Long cid : courseSet) {
                if (cid == null) {
                    continue;
                }
                Set<String> trainersHere = effectiveTrainersByCourse.getOrDefault(cid, Set.of());
                if (trainersHere.size() > 1) {
                    String cTitle = resolveCourseLabel(cid, loadCourseTitles(singleItemList(cid)));
                    String bName = resolveBatchLabel(batchId, loadBatchNames());
                    throw new ResourceConflictException(
                            "Cannot enroll new learner(s) into batch '" + bName + "' while course '" + cTitle
                                    + "' has multiple conflicting active trainers. Resolve the trainer conflict first.");
                }
            }
        }

        Set<String> studentsRequiringCrossBatchCheck = new LinkedHashSet<>(addedStudents);
        if (!explicitlyModifiedCourses.isEmpty()) {
            studentsRequiringCrossBatchCheck.addAll(allStudents);
        }
        if (studentsRequiringCrossBatchCheck.isEmpty()) {
            return;
        }

        List<Object[]> studentBatchRows =
                batchRepository.findBatchSummariesByStudentIdIn(studentsRequiringCrossBatchCheck);
        Map<String, Set<String>> otherBatchesByStudent = new HashMap<>();
        Set<String> allOtherBatchIds = new LinkedHashSet<>();
        Map<String, String> batchNameById = new HashMap<>();
        for (Object[] row : studentBatchRows) {
            if (row == null || row.length < 3 || row[0] == null || row[1] == null) {
                continue;
            }
            String sId = row[0].toString();
            String otherBatchId = row[1].toString();
            String otherBatchName = row[2] != null ? row[2].toString() : otherBatchId;
            batchNameById.put(otherBatchId, otherBatchName);
            if (!otherBatchId.equalsIgnoreCase(batchId)) {
                otherBatchesByStudent.computeIfAbsent(sId, k -> new LinkedHashSet<>()).add(otherBatchId);
                allOtherBatchIds.add(otherBatchId);
            }
        }
        if (allOtherBatchIds.isEmpty()) {
            return;
        }

        List<TrainerAssignment> otherAssignments =
                assignmentRepository.findByBatchIdInAndCourseIdInAndActiveTrue(allOtherBatchIds, courseSet);
        if (otherAssignments.isEmpty()) {
            return;
        }

        Map<String, Map<Long, Set<String>>> otherTrainersByBatchCourse = new HashMap<>();
        for (TrainerAssignment ta : otherAssignments) {
            String ob = ta.getBatchId();
            Long oc = ta.getCourseId();
            String ot = ta.getTrainerId();
            if (ob != null && oc != null && ot != null) {
                otherTrainersByBatchCourse
                        .computeIfAbsent(ob, k -> new HashMap<>())
                        .computeIfAbsent(oc, k -> new LinkedHashSet<>())
                        .add(ot);
            }
        }

        for (Long cid : courseSet) {
            if (cid == null) {
                continue;
            }
            Set<String> trainersHere = effectiveTrainersByCourse.getOrDefault(cid, Set.of());
            if (trainersHere.isEmpty()) {
                continue;
            }
            String trainerHere = trainersHere.iterator().next();
            if (trainerHere == null) {
                continue;
            }
            Collection<String> studentsToCheckForCourse = explicitlyModifiedCourses.contains(cid)
                    ? allStudents
                    : addedStudents;
            for (String sId : studentsToCheckForCourse) {
                if (sId == null) {
                    continue;
                }
                Set<String> otherBatches = otherBatchesByStudent.getOrDefault(sId, Set.of());
                for (String otherBatchId : otherBatches) {
                    if (otherBatchId == null) {
                        continue;
                    }
                    Set<String> otherTrainers = otherTrainersByBatchCourse
                            .getOrDefault(otherBatchId, Map.of())
                            .getOrDefault(cid, Set.of());
                    for (String otherTrainerId : otherTrainers) {
                        if (otherTrainerId != null && !trainerHere.equalsIgnoreCase(otherTrainerId)) {
                            throw buildStudentCourseTrainerConflict(
                                    sId,
                                    cid,
                                    otherBatchId,
                                    resolveBatchLabel(otherBatchId, batchNameById),
                                    otherTrainerId);
                        }
                    }
                }
            }
        }
    }

    /**
     * Validates that assigning {@code learnerId} to {@code desiredBatchIds} will not expose the
     * learner to multiple distinct active trainers for the same course across batches (or enrol them
     * into a newly joined batch-course having an unresolved duplicate trainer conflict).
     */
    public void validateStudentBatchAssignmentsForTrainerConflicts(
            @NonNull String learnerId,
            @NonNull Collection<String> currentBatchIds,
            @NonNull Collection<String> desiredBatchIds) {
        Set<String> desired = sanitizeStringIds(desiredBatchIds);
        if (desired.isEmpty()) {
            return;
        }
        Set<String> current = sanitizeStringIds(currentBatchIds);
        List<TrainerAssignment> activeAssignments = assignmentRepository.findByBatchIdInAndActiveTrue(desired);
        if (activeAssignments.isEmpty()) {
            return;
        }

        Map<Long, Map<String, Set<String>>> byCourseThenBatch = new LinkedHashMap<>();
        for (TrainerAssignment ta : activeAssignments) {
            Long cid = ta.getCourseId();
            String bid = ta.getBatchId();
            String tid = ta.getTrainerId();
            if (cid == null || bid == null || tid == null) {
                continue;
            }
            byCourseThenBatch
                    .computeIfAbsent(cid, k -> new LinkedHashMap<>())
                    .computeIfAbsent(bid, k -> new LinkedHashSet<>())
                    .add(tid);
        }

        Map<String, String> batchNames = loadBatchNames();
        for (Map.Entry<Long, Map<String, Set<String>>> courseEntry : byCourseThenBatch.entrySet()) {
            Long cid = courseEntry.getKey();
            Map<String, Set<String>> batchTrainersMap = courseEntry.getValue();
            if (cid == null || batchTrainersMap == null) {
                continue;
            }
            Set<String> distinctTrainersAcrossBatches = new LinkedHashSet<>();
            for (Map.Entry<String, Set<String>> bEntry : batchTrainersMap.entrySet()) {
                String bid = bEntry.getKey();
                Set<String> tIds = bEntry.getValue();
                if (bid == null || tIds == null) {
                    continue;
                }
                if (!current.contains(bid) && tIds.size() > 1) {
                    String bName = resolveBatchLabel(bid, batchNames);
                    String cTitle = resolveCourseLabel(cid, loadCourseTitles(singleItemList(cid)));
                    throw new ResourceConflictException(
                            "Cannot assign learner to batch '" + bName + "' while course '" + cTitle
                                    + "' has multiple conflicting trainers assigned. Resolve the batch trainer conflict first.");
                }
                distinctTrainersAcrossBatches.addAll(tIds);
            }
            if (distinctTrainersAcrossBatches.size() > 1 && batchTrainersMap.size() > 1) {
                String cTitle = resolveCourseLabel(cid, loadCourseTitles(singleItemList(cid)));
                Map<String, Trainer> trainerMap = loadTrainerMap(distinctTrainersAcrossBatches);
                List<String> descriptions = new ArrayList<>();
                for (Map.Entry<String, Set<String>> bEntry : batchTrainersMap.entrySet()) {
                    String bid = bEntry.getKey();
                    String bName = bid != null ? resolveBatchLabel(bid, batchNames) : "";
                    for (String tid : bEntry.getValue()) {
                        Trainer tr = trainerMap.get(tid);
                        String tName = tr != null && tr.getName() != null ? tr.getName() : tid;
                        descriptions.add(tName + " (" + bName + ")");
                    }
                }
                Student st = studentRepository.findById(learnerId).orElse(null);
                String stName = st != null && st.getName() != null ? st.getName() : learnerId;
                throw new ResourceConflictException(
                        "Cannot assign selected batches to learner " + stName + ": course '" + cTitle
                                + "' would have multiple trainers across batches ("
                                + String.join(", ", descriptions)
                                + "). A student can have only one trainer per course.");
            }
        }
    }

    /**
     * Creates PostgreSQL partial unique index {@code uk_trainer_assign_batch_course_active} once no
     * active duplicate {@code (batch_id, course_id)} rows remain. Safe no-op on non-PostgreSQL
     * databases (such as H2 in tests).
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean ensurePostgresSingleActiveBatchCourseIndex() {
        if (postgresPartialIndexEnsured.get()) {
            return true;
        }
        if (!isPostgreSqlDatabase()) {
            return false;
        }
        Integer duplicatePairs = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM (SELECT 1 FROM trainer_assignments WHERE active = true GROUP BY batch_id, course_id HAVING COUNT(*) > 1) AS dup_pairs",
                Integer.class);
        if (duplicatePairs != null && duplicatePairs > 0) {
            log.warn("{} active (batch_id, course_id) duplicate assignment pair(s) exist in PostgreSQL; "
                            + "deferring creation of unique index {} until Admin resolves legacy conflicts.",
                    duplicatePairs, POSTGRES_SINGLE_TRAINER_INDEX);
            return false;
        }
        jdbcTemplate.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS " + POSTGRES_SINGLE_TRAINER_INDEX
                        + " ON trainer_assignments (batch_id, course_id) WHERE active = true");
        postgresPartialIndexEnsured.set(true);
        log.info("Verified PostgreSQL partial unique index {} on active (batch_id, course_id) trainer assignments.",
                POSTGRES_SINGLE_TRAINER_INDEX);
        return true;
    }

    private void schedulePostgresSingleActiveBatchCourseIndexCheck() {
        if (postgresPartialIndexEnsured.get()) {
            return;
        }
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    ensurePostgresSingleActiveBatchCourseIndex();
                }
            });
        } else {
            ensurePostgresSingleActiveBatchCourseIndex();
        }
    }

    private boolean isPostgresPartialUniqueIndexActive() {
        if (postgresPartialIndexEnsured.get()) {
            return true;
        }
        if (!isPostgreSqlDatabase()) {
            return false;
        }
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes WHERE tablename = 'trainer_assignments' AND indexname = ?",
                Integer.class,
                POSTGRES_SINGLE_TRAINER_INDEX);
        boolean exists = count != null && count > 0;
        if (exists) {
            postgresPartialIndexEnsured.set(true);
        }
        return exists;
    }

    private boolean isPostgreSqlDatabase() {
        DataSource ds = jdbcTemplate.getDataSource();
        if (ds == null) {
            return false;
        }
        try (Connection conn = ds.getConnection()) {
            DatabaseMetaData meta = conn.getMetaData();
            String productName = meta != null ? meta.getDatabaseProductName() : null;
            return productName != null && productName.toLowerCase().contains("postgresql");
        } catch (Exception ex) {
            log.debug("Unable to inspect database product name: {}", ex.getMessage());
            return false;
        }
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
        if (desiredTrainerIds.size() > 1) {
            throw new BadRequestException(
                    "Only one trainer can be assigned to a course within a batch (course #" + courseId + ").");
        }
        if (desiredTrainerIds.size() == 1) {
            String singleTrainerId = desiredTrainerIds.iterator().next();
            if (singleTrainerId != null) {
                validateCrossBatchStudentConflictForBatchCourse(batchId, courseId, singleTrainerId);
            }
        }

        List<TrainerAssignment> existingRows = assignmentRepository.findByBatchIdAndCourseId(batchId, courseId);
        Map<String, TrainerAssignment> existingByTrainer = new HashMap<>(existingRows.size() * 2);
        List<TrainerAssignment> toDeactivate = new ArrayList<>();
        for (TrainerAssignment row : existingRows) {
            String rowTrainerId = row.getTrainerId();
            if (rowTrainerId == null) {
                continue;
            }
            existingByTrainer.put(rowTrainerId, row);
            if (!desiredTrainerIds.contains(rowTrainerId) && row.isActive()) {
                row.setActive(false);
                row.setStatus(TrainerAssignment.STATUS_INACTIVE);
                toDeactivate.add(row);
            }
        }

        // Flush deactivations BEFORE activating/inserting so a partial unique index on active (batch_id, course_id)
        // cannot trip on Hibernate's INSERT-before-UPDATE statement ordering.
        if (!toDeactivate.isEmpty()) {
            assignmentRepository.saveAll(toDeactivate);
            assignmentRepository.flush();
        }

        List<TrainerAssignment> toActivate = new ArrayList<>();
        for (String trainerId : desiredTrainerIds) {
            if (trainerId == null) {
                continue;
            }
            TrainerAssignment existing = existingByTrainer.get(trainerId);
            if (existing == null) {
                toActivate.add(TrainerAssignment.builder()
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
                toActivate.add(existing);
            }
        }

        if (!toActivate.isEmpty()) {
            assignmentRepository.saveAll(toActivate);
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

    private void validateProposedTrainerAssignments(
            @NonNull String trainerId,
            @NonNull Map<String, Set<Long>> proposedTrainerCoursesByBatch,
            boolean replaceAllForTrainer) {
        if (proposedTrainerCoursesByBatch.isEmpty()) {
            return;
        }
        Set<Long> targetCourseIds = new LinkedHashSet<>();
        for (Set<Long> cids : proposedTrainerCoursesByBatch.values()) {
            if (cids != null) {
                targetCourseIds.addAll(cids);
            }
        }
        if (targetCourseIds.isEmpty()) {
            return;
        }

        List<TrainerAssignment> activeForCourses = assignmentRepository.findByCourseIdInAndActiveTrue(targetCourseIds);
        Map<String, Map<Long, Set<String>>> effectiveTrainersByBatchCourse = new HashMap<>();
        for (TrainerAssignment ta : activeForCourses) {
            String bId = ta.getBatchId();
            Long cId = ta.getCourseId();
            String tId = ta.getTrainerId();
            if (bId == null || cId == null || tId == null) {
                continue;
            }
            if (trainerId.equalsIgnoreCase(tId)
                    && (replaceAllForTrainer || proposedTrainerCoursesByBatch.containsKey(bId))) {
                continue;
            }
            effectiveTrainersByBatchCourse
                    .computeIfAbsent(bId, k -> new HashMap<>())
                    .computeIfAbsent(cId, k -> new LinkedHashSet<>())
                    .add(tId);
        }

        for (Map.Entry<String, Set<Long>> entry : proposedTrainerCoursesByBatch.entrySet()) {
            String bId = entry.getKey();
            Set<Long> cIds = entry.getValue();
            if (bId == null || cIds == null) {
                continue;
            }
            for (Long cId : cIds) {
                if (cId == null) {
                    continue;
                }
                Set<String> trainersInSlot = effectiveTrainersByBatchCourse
                        .computeIfAbsent(bId, k -> new HashMap<>())
                        .computeIfAbsent(cId, k -> new LinkedHashSet<>());
                for (String existingOtherTrainerId : trainersInSlot) {
                    if (existingOtherTrainerId != null && !trainerId.equalsIgnoreCase(existingOtherTrainerId)) {
                        Map<String, String> batchNames = loadBatchNames();
                        throw buildBatchCourseTrainerConflict(
                                bId,
                                resolveBatchLabel(bId, batchNames),
                                cId,
                                existingOtherTrainerId);
                    }
                }
                trainersInSlot.add(trainerId);
            }
        }

        Map<String, Set<String>> batchToStudents = new HashMap<>();
        Map<String, Set<String>> studentToBatches = new HashMap<>();
        for (Object[] pair : batchRepository.findAllBatchStudentPairs()) {
            if (pair == null || pair.length < 2 || pair[0] == null || pair[1] == null) {
                continue;
            }
            String bId = pair[0].toString();
            String sId = pair[1].toString();
            batchToStudents.computeIfAbsent(bId, k -> new LinkedHashSet<>()).add(sId);
            studentToBatches.computeIfAbsent(sId, k -> new LinkedHashSet<>()).add(bId);
        }

        for (Map.Entry<String, Set<Long>> entry : proposedTrainerCoursesByBatch.entrySet()) {
            String bId = entry.getKey();
            Set<Long> cIds = entry.getValue();
            if (bId == null || cIds == null || cIds.isEmpty()) {
                continue;
            }
            Set<String> studentsInBatch = batchToStudents.getOrDefault(bId, Set.of());
            if (studentsInBatch.isEmpty()) {
                continue;
            }
            for (String sId : studentsInBatch) {
                if (sId == null) {
                    continue;
                }
                Set<String> sBatches = studentToBatches.getOrDefault(sId, Set.of());
                if (sBatches.size() <= 1) {
                    continue;
                }
                for (Long cId : cIds) {
                    if (cId == null) {
                        continue;
                    }
                    for (String otherBatchId : sBatches) {
                        if (otherBatchId == null || otherBatchId.equalsIgnoreCase(bId)) {
                            continue;
                        }
                        Set<String> otherTrainers = effectiveTrainersByBatchCourse
                                .getOrDefault(otherBatchId, Map.of())
                                .getOrDefault(cId, Set.of());
                        for (String otherTrainerId : otherTrainers) {
                            if (otherTrainerId != null && !trainerId.equalsIgnoreCase(otherTrainerId)) {
                                Map<String, String> batchNames = loadBatchNames();
                                throw buildStudentCourseTrainerConflict(
                                        sId,
                                        cId,
                                        otherBatchId,
                                        resolveBatchLabel(otherBatchId, batchNames),
                                        otherTrainerId);
                            }
                        }
                    }
                }
            }
        }
    }

    private void validateCrossBatchStudentConflictForBatchCourse(
            @NonNull String batchId,
            @NonNull Long courseId,
            @NonNull String trainerId) {
        Set<String> studentsInBatch = new LinkedHashSet<>();
        for (Object[] row : batchRepository.findBatchStudentPairsByBatchIdIn(singleItemList(batchId))) {
            if (row != null && row.length >= 2 && row[1] != null) {
                studentsInBatch.add(row[1].toString());
            }
        }
        if (studentsInBatch.isEmpty()) {
            return;
        }

        Map<String, Set<String>> otherBatchesByStudent = new HashMap<>();
        Set<String> otherBatchIds = new LinkedHashSet<>();
        Map<String, String> batchNames = new HashMap<>();
        for (Object[] row : batchRepository.findBatchSummariesByStudentIdIn(studentsInBatch)) {
            if (row == null || row.length < 3 || row[0] == null || row[1] == null) {
                continue;
            }
            String sId = row[0].toString();
            String bId = row[1].toString();
            String bName = row[2] != null ? row[2].toString() : bId;
            batchNames.put(bId, bName);
            if (!bId.equalsIgnoreCase(batchId)) {
                otherBatchesByStudent.computeIfAbsent(sId, k -> new LinkedHashSet<>()).add(bId);
                otherBatchIds.add(bId);
            }
        }
        if (otherBatchIds.isEmpty()) {
            return;
        }

        List<TrainerAssignment> otherAssignments =
                assignmentRepository.findByBatchIdInAndCourseIdInAndActiveTrue(otherBatchIds, singleItemList(courseId));
        if (otherAssignments.isEmpty()) {
            return;
        }

        Map<String, Set<String>> otherTrainersByBatch = new HashMap<>();
        for (TrainerAssignment ta : otherAssignments) {
            String ob = ta.getBatchId();
            String ot = ta.getTrainerId();
            if (ob != null && ot != null && !trainerId.equalsIgnoreCase(ot)) {
                otherTrainersByBatch.computeIfAbsent(ob, k -> new LinkedHashSet<>()).add(ot);
            }
        }
        if (otherTrainersByBatch.isEmpty()) {
            return;
        }

        for (Map.Entry<String, Set<String>> entry : otherBatchesByStudent.entrySet()) {
            String sId = entry.getKey();
            Set<String> studentOtherBatches = entry.getValue();
            if (sId == null || studentOtherBatches == null) {
                continue;
            }
            for (String otherBatchId : studentOtherBatches) {
                if (otherBatchId == null) {
                    continue;
                }
                Set<String> conflicting = otherTrainersByBatch.get(otherBatchId);
                if (conflicting != null && !conflicting.isEmpty()) {
                    String otherTrainerId = conflicting.iterator().next();
                    String safeOtherTrainerId = otherTrainerId != null ? otherTrainerId : "";
                    throw buildStudentCourseTrainerConflict(
                            sId,
                            courseId,
                            otherBatchId,
                            resolveBatchLabel(otherBatchId, batchNames),
                            safeOtherTrainerId);
                }
            }
        }
    }

    @NonNull
    private ResourceConflictException buildBatchCourseTrainerConflict(
            @NonNull String batchId,
            @NonNull String batchName,
            @NonNull Long courseId,
            @NonNull String existingTrainerId) {
        Map<Long, String> courseTitles = loadCourseTitles(singleItemList(courseId));
        String courseTitle = resolveCourseLabel(courseId, courseTitles);
        Map<String, Trainer> trainers = loadTrainerMap(singleItemList(existingTrainerId));
        Trainer existingTrainer = trainers.get(existingTrainerId);
        String trainerName = existingTrainer != null && existingTrainer.getName() != null
                ? existingTrainer.getName()
                : existingTrainerId;
        String message = "Course '" + courseTitle + "' in batch '" + batchName
                + "' is already assigned to trainer " + trainerName
                + ". Only one trainer can teach a course in a batch.";
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("conflictType", CONFLICT_BATCH_COURSE_MULTIPLE_TRAINERS);
        details.put("batchId", batchId);
        details.put("batchName", batchName);
        details.put("courseId", courseId);
        details.put("courseTitle", courseTitle);
        details.put("existingTrainerId", existingTrainerId);
        details.put("existingTrainerName", trainerName);
        return new ResourceConflictException(message, details);
    }

    @NonNull
    private ResourceConflictException buildStudentCourseTrainerConflict(
            @NonNull String studentId,
            @NonNull Long courseId,
            @NonNull String otherBatchId,
            @NonNull String otherBatchName,
            @NonNull String otherTrainerId) {
        Student student = studentRepository.findById(studentId).orElse(null);
        String studentName = student != null && student.getName() != null ? student.getName() : studentId;
        Map<Long, String> courseTitles = loadCourseTitles(singleItemList(courseId));
        String courseTitle = resolveCourseLabel(courseId, courseTitles);
        Map<String, Trainer> trainers = otherTrainerId.isBlank()
                ? new HashMap<>(0)
                : loadTrainerMap(singleItemList(otherTrainerId));
        Trainer otherTrainer = trainers.get(otherTrainerId);
        String trainerName = otherTrainer != null && otherTrainer.getName() != null
                ? otherTrainer.getName()
                : otherTrainerId;
        String message = "Learner " + studentName + " is already taught course '" + courseTitle
                + "' by " + trainerName + " in batch '" + otherBatchName
                + "'. A student can have only one trainer per course.";
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("conflictType", CONFLICT_STUDENT_CROSS_BATCH_MULTIPLE_TRAINERS);
        details.put("studentId", studentId);
        details.put("studentName", studentName);
        details.put("courseId", courseId);
        details.put("courseTitle", courseTitle);
        details.put("conflictingBatchId", otherBatchId);
        details.put("conflictingBatchName", otherBatchName);
        details.put("conflictingTrainerId", otherTrainerId);
        details.put("conflictingTrainerName", trainerName);
        return new ResourceConflictException(message, details);
    }

    @NonNull
    private Map<String, String> loadBatchNames() {
        Map<String, String> map = new HashMap<>();
        for (Object[] row : batchRepository.findAllBatchTrainerSummaries()) {
            if (row == null || row.length < 2 || row[0] == null) {
                continue;
            }
            String bId = row[0].toString();
            String bName = row[1] != null ? row[1].toString() : bId;
            map.put(bId, bName);
        }
        return map;
    }

    @NonNull
    private Map<String, Student> loadStudentMap(@NonNull Collection<String> studentIds) {
        if (studentIds.isEmpty()) {
            return new HashMap<>(0);
        }
        Map<String, Student> map = new HashMap<>(studentIds.size() * 2);
        for (Student st : studentRepository.findAllById(studentIds)) {
            String sid = st != null ? st.getId() : null;
            if (st != null && sid != null) {
                map.put(sid, st);
            }
        }
        return map;
    }

    @NonNull
    private static String resolveBatchLabel(@NonNull String batchId, @NonNull Map<String, String> batchNames) {
        String label = batchNames.get(batchId);
        return label != null && !label.isBlank() ? label : batchId;
    }

    @NonNull
    private static String resolveCourseLabel(@NonNull Long courseId, @NonNull Map<Long, String> courseTitles) {
        String label = courseTitles.get(courseId);
        return label != null && !label.isBlank() ? label : "Course #" + courseId;
    }

    @NonNull
    private static List<ConflictTrainerOption> buildConflictTrainerOptions(
            @NonNull List<TrainerAssignment> rows,
            @NonNull Map<String, String> batchNameById,
            @NonNull Map<String, Trainer> trainerById) {
        List<ConflictTrainerOption> options = new ArrayList<>(rows.size());
        for (TrainerAssignment row : rows) {
            String tid = row.getTrainerId();
            if (tid == null) {
                continue;
            }
            Trainer tr = trainerById.get(tid);
            String resolvedName = tr != null ? tr.getName() : null;
            String tName = resolvedName != null ? resolvedName : tid;
            String bid = row.getBatchId();
            String bName = bid != null ? resolveBatchLabel(bid, batchNameById) : null;
            options.add(new ConflictTrainerOption(
                    tid,
                    tName,
                    tr != null ? tr.getEmail() : null,
                    bid,
                    bName,
                    row.getId()
            ));
        }
        options.sort(ConflictTrainerOption::compareByName);
        return options;
    }

    @NonNull
    private static <T> List<T> singleItemList(@NonNull T item) {
        List<T> list = new ArrayList<>(1);
        list.add(item);
        return list;
    }

    private record StudentCrossBatchConflictCandidate(
            @NonNull String studentId,
            @NonNull Long courseId,
            @NonNull List<TrainerAssignment> assignments
    ) {}
}
