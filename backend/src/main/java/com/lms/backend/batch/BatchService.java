package com.lms.backend.batch;

import com.lms.backend.enrolment.EnrolmentService;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.exception.ResourceConflictException;
import com.lms.backend.learning.course.Course;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.student.StudentAccessResolver;
import com.lms.backend.trainer.Trainer;
import com.lms.backend.trainer.TrainerAssignment;
import com.lms.backend.trainer.TrainerAssignmentRepository;
import com.lms.backend.trainer.TrainerAssignmentService;
import com.lms.backend.trainer.TrainerRepository;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.AffectedTrainerAssignment;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.hibernate.Hibernate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class BatchService {

    private final BatchRepository batchRepository;
    private final BatchCourseRepository batchCourseRepository;
    private final CourseRepository courseRepository;
    private final TrainerRepository trainerRepository;
    private final StudentAccessResolver studentAccessResolver;
    private final EnrolmentService enrolmentService;
    private final TrainerAssignmentRepository trainerAssignmentRepository;
    private final TrainerAssignmentService trainerAssignmentService;

    @Autowired
    public BatchService(
            BatchRepository batchRepository,
            BatchCourseRepository batchCourseRepository,
            CourseRepository courseRepository,
            TrainerRepository trainerRepository,
            StudentAccessResolver studentAccessResolver,
            EnrolmentService enrolmentService,
            TrainerAssignmentRepository trainerAssignmentRepository,
            TrainerAssignmentService trainerAssignmentService) {
        this.batchRepository = batchRepository;
        this.batchCourseRepository = batchCourseRepository;
        this.courseRepository = courseRepository;
        this.trainerRepository = trainerRepository;
        this.studentAccessResolver = studentAccessResolver;
        this.enrolmentService = enrolmentService;
        this.trainerAssignmentRepository = trainerAssignmentRepository;
        this.trainerAssignmentService = trainerAssignmentService;
    }

    @NonNull
    private Specification<Batch> getSpec(@Nullable String query, @Nullable String status) {
        LmsUserDetails user = AuthContextUtils.getCurrentUser().orElse(null);
        boolean restrictToTrainer = user != null && AuthContextUtils.isTrainer();
        boolean restrictToStudent = user != null && AuthContextUtils.isStudent();
        Set<String> trainerBatchIds = restrictToTrainer
                ? studentAccessResolver.resolveTrainerAssignedBatchIds(Objects.requireNonNull(user))
                : Set.of();
        Set<String> studentKeys = restrictToStudent
                ? studentAccessResolver.resolveOwnStudentIds(Objects.requireNonNull(user))
                : Set.of();

        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (restrictToTrainer) {
                if (trainerBatchIds.isEmpty()) {
                    predicates.add(cb.disjunction());
                } else {
                    predicates.add(root.get("id").in(trainerBatchIds));
                }
            } else if (restrictToStudent) {
                if (studentKeys.isEmpty()) {
                    predicates.add(cb.disjunction());
                } else if (criteriaQuery != null) {
                    Subquery<String> subquery = criteriaQuery.subquery(String.class);
                    Root<Batch> subRoot = subquery.correlate(root);
                    Join<Batch, String> studentJoin = subRoot.join("studentIds");
                    subquery.select(studentJoin).where(studentJoin.in(studentKeys));
                    predicates.add(cb.exists(subquery));
                } else {
                    Join<Batch, String> studentJoin = root.join("studentIds");
                    predicates.add(studentJoin.in(studentKeys));
                }
            }

            if (query != null && !query.trim().isEmpty()) {
                String searchPattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(cb.coalesce(root.get("title"), "")), searchPattern),
                        cb.like(cb.lower(cb.coalesce(root.get("name"), "")), searchPattern),
                        cb.like(cb.lower(cb.coalesce(root.get("id"), "")), searchPattern),
                        cb.like(cb.lower(cb.coalesce(root.get("course"), "")), searchPattern),
                        cb.like(cb.lower(cb.coalesce(root.get("instructor"), "")), searchPattern)
                ));
            }

            if (status != null && !status.trim().isEmpty() && !"All".equalsIgnoreCase(status)) {
                predicates.add(cb.equal(cb.lower(cb.coalesce(root.get("status"), "")), status.trim().toLowerCase(Locale.ROOT)));
            }

            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private Specification<Batch> hasStatusIgnoreCase(String statusValue) {
        return (root, query, cb) -> cb.equal(cb.lower(cb.coalesce(root.get("status"), "")), statusValue.toLowerCase(Locale.ROOT));
    }

    @Transactional(readOnly = true)
    public Page<Batch> getBatchesPaginated(@Nullable String query, @Nullable String status, @NonNull Pageable pageable) {
        Page<Batch> page = batchRepository.findAll(getSpec(query, status), pageable);
        hydrateBatchCourses(page.getContent());
        return page;
    }

    @Transactional(readOnly = true)
    public List<Batch> getBatches(@Nullable String query, @Nullable String status, @NonNull Sort sort) {
        List<Batch> batches = batchRepository.findAll(getSpec(query, status), sort);
        hydrateBatchCourses(batches);
        return batches;
    }

    @Transactional(readOnly = true)
    public List<Batch> getAllBatches() {
        List<Batch> batches = batchRepository.findAll(getSpec(null, null));
        hydrateBatchCourses(batches);
        return batches;
    }

    @Transactional(readOnly = true)
    public Optional<Batch> getBatchById(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        Optional<Batch> found = batchRepository.findById(id);
        found.ifPresent(batch -> {
            verifyCanView(batch);
            hydrateBatchCourses(List.of(batch));
        });
        return found;
    }

    private static void validateDateRange(@Nullable String startDate, @Nullable String endDate) {
        if (startDate != null && !startDate.isEmpty() && endDate != null && !endDate.isEmpty()) {
            if (endDate.compareTo(startDate) < 0) {
                throw new IllegalArgumentException("End date cannot be earlier than start date.");
            }
        }
    }

    @Transactional
    public Batch createBatch(@Nullable Batch batch) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        if (batch == null) {
            throw new BadRequestException("Batch payload is required");
        }
        if ((batch.getName() == null || batch.getName().isBlank())
                && (batch.getTitle() == null || batch.getTitle().isBlank())) {
            throw new BadRequestException("Batch name is required");
        }
        validateDateRange(batch.getStartDate(), batch.getEndDate());
        if (batch.getCapacity() != null && batch.getCapacity() < 0) {
            throw new IllegalArgumentException("Batch capacity cannot be negative");
        }
        if (batch.getId() == null || batch.getId().trim().isEmpty()) {
            batch.setId(generateUniqueBatchId());
        }
        if (batch.getStatus() == null || batch.getStatus().trim().isEmpty()) {
            batch.setStatus("Active");
        }

        // Legacy single-trainer fields are no longer authoritative; course-level assignments use trainer_assignments.
        batch.setTrainerId(null);
        batch.setInstructor(null);

        List<String> deduplicatedStudentIds = deduplicateIds(batch.getStudentIds());
        enforceCapacity(batch.getCapacity(), deduplicatedStudentIds.size());
        batch.setStudentIds(deduplicatedStudentIds);
        batch.setEnrolled(deduplicatedStudentIds.size());

        List<Long> requestedCourseIds = resolveCourseIdsForMutation(batch.getCourseIds(), batch.getCourse());
        List<Long> validCourseIds = enrolmentService.validateAndDistinctCourseIds(requestedCourseIds);
        trainerAssignmentService.validateProposedBatchStateForBatchMutation(
                Objects.requireNonNull(batch.getId()),
                validCourseIds,
                deduplicatedStudentIds,
                deduplicatedStudentIds,
                batch.getCourseTrainers());
        updateCourseDisplaySummary(batch, validCourseIds);

        Batch saved = batchRepository.saveAndFlush(batch);
        String savedId = Objects.requireNonNull(saved.getId());

        enrolmentService.setBatchCoursesAndSync(savedId, validCourseIds, List.of(), deduplicatedStudentIds);
        if (batch.getCourseTrainers() != null && !batch.getCourseTrainers().isEmpty()) {
            trainerAssignmentService.syncCourseTrainerInputsForBatch(savedId, batch.getCourseTrainers());
        }
        hydrateBatchCourses(List.of(saved));
        return saved;
    }

    @Transactional
    public Optional<Batch> updateBatch(@NonNull String id, @Nullable Batch updatedBatch) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        if (updatedBatch == null) {
            throw new BadRequestException("Batch update payload is required");
        }
        Batch existing = batchRepository.findById(id).orElse(null);
        if (existing == null) {
            return Optional.empty();
        }

        List<String> previousStudentIds = existing.getStudentIds() != null
                ? new ArrayList<>(existing.getStudentIds())
                : List.of();
        List<Long> previousCourseIds = loadCurrentBatchCourseIds(id);

        String resolvedStart = updatedBatch.getStartDate() != null ? updatedBatch.getStartDate() : existing.getStartDate();
        String resolvedEnd = updatedBatch.getEndDate() != null ? updatedBatch.getEndDate() : existing.getEndDate();
        validateDateRange(resolvedStart, resolvedEnd);

        Integer nextCapacity = updatedBatch.getCapacity() != null ? updatedBatch.getCapacity() : existing.getCapacity();
        if (nextCapacity != null && nextCapacity < 0) {
            throw new IllegalArgumentException("Batch capacity cannot be negative");
        }

        if (updatedBatch.getTitle() != null) existing.setTitle(updatedBatch.getTitle());
        if (updatedBatch.getName() != null) existing.setName(updatedBatch.getName());
        if (updatedBatch.getCourse() != null) existing.setCourse(updatedBatch.getCourse());
        if (updatedBatch.getCapacity() != null) existing.setCapacity(updatedBatch.getCapacity());
        if (updatedBatch.getMinEnrollment() != null) existing.setMinEnrollment(updatedBatch.getMinEnrollment());
        if (updatedBatch.getTimezone() != null) existing.setTimezone(updatedBatch.getTimezone());
        if (updatedBatch.getStartDate() != null) existing.setStartDate(updatedBatch.getStartDate());
        if (updatedBatch.getEndDate() != null) existing.setEndDate(updatedBatch.getEndDate());
        if (updatedBatch.getStatus() != null) existing.setStatus(updatedBatch.getStatus());

        List<String> nextStudentIds = updatedBatch.isStudentIdsSpecified()
                ? deduplicateIds(updatedBatch.getStudentIds())
                : previousStudentIds;
        enforceCapacity(nextCapacity, nextStudentIds.size());
        existing.setStudentIds(nextStudentIds);
        existing.setEnrolled(nextStudentIds.size());

        List<Long> validCourseIds;
        if (updatedBatch.isCourseIdsSpecified()) {
            validCourseIds = enrolmentService.validateAndDistinctCourseIds(updatedBatch.getCourseIds());
            updateCourseDisplaySummary(existing, validCourseIds);
        } else if (updatedBatch.getCourse() != null && !updatedBatch.getCourse().isBlank()) {
            validCourseIds = resolveCourseIdsForMutation(null, updatedBatch.getCourse());
        } else {
            validCourseIds = previousCourseIds;
        }

        Set<Long> nextCourseIdSet = new LinkedHashSet<>(validCourseIds);
        List<Long> removedCourseIds = new ArrayList<>();
        for (Long prevCourseId : previousCourseIds) {
            if (!nextCourseIdSet.contains(prevCourseId)) {
                removedCourseIds.add(prevCourseId);
            }
        }
        if (!removedCourseIds.isEmpty()) {
            List<AffectedTrainerAssignment> affected =
                    trainerAssignmentService.findActiveAffectedAssignments(id, removedCourseIds);
            if (!affected.isEmpty()) {
                if (!updatedBatch.isConfirmRemoveAssignedCourses()) {
                    throw new ResourceConflictException(
                            "Removing course(s) from this batch will revoke " + affected.size()
                                    + " active trainer teaching assignment(s). Confirm removal to proceed.",
                            Map.of("affectedAssignments", affected));
                }
                trainerAssignmentService.deactivateAssignmentsForBatchCourses(id, removedCourseIds);
            }
        }

        Set<String> prevStudentSet = new LinkedHashSet<>(previousStudentIds);
        List<String> newlyAddedStudentIds = new ArrayList<>();
        for (String sid : nextStudentIds) {
            if (sid != null && !prevStudentSet.contains(sid)) {
                newlyAddedStudentIds.add(sid);
            }
        }
        trainerAssignmentService.validateProposedBatchStateForBatchMutation(
                id,
                validCourseIds,
                nextStudentIds,
                newlyAddedStudentIds,
                updatedBatch.getCourseTrainers());

        Batch saved = batchRepository.saveAndFlush(existing);
        enrolmentService.setBatchCoursesAndSync(id, validCourseIds, previousStudentIds, nextStudentIds);
        if (updatedBatch.getCourseTrainers() != null) {
            trainerAssignmentService.syncCourseTrainerInputsForBatch(id, updatedBatch.getCourseTrainers());
        }
        hydrateBatchCourses(List.of(saved));
        return Optional.of(saved);
    }

    @Transactional
    public boolean deleteBatch(@NonNull String id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        if (id == null || id.isBlank()) {
            return false;
        }
        Batch existing = batchRepository.findById(id).orElse(null);
        if (existing == null) {
            return false;
        }
        List<String> formerStudentIds = existing.getStudentIds() != null
                ? new ArrayList<>(existing.getStudentIds())
                : List.of();
        trainerAssignmentService.deleteAllForBatch(id);
        batchRepository.deleteById(id);
        batchRepository.flush();
        enrolmentService.removeBatchAndSync(id, formerStudentIds);
        return true;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getBatchStats() {
        LmsUserDetails currentUser = AuthContextUtils.getCurrentUser().orElse(null);
        boolean isScopedRole = currentUser != null && (AuthContextUtils.isTrainer() || AuthContextUtils.isStudent());
        if (!isScopedRole) {
            long total = 0L;
            long active = 0L;
            long completed = 0L;
            long upcoming = 0L;
            List<Object[]> rows = batchRepository.findBatchStatusAggregates();
            if (!rows.isEmpty() && rows.get(0) != null && rows.get(0).length >= 4) {
                Object[] row = rows.get(0);
                total = row[0] instanceof Number n ? n.longValue() : 0L;
                active = row[1] instanceof Number n ? n.longValue() : 0L;
                completed = row[2] instanceof Number n ? n.longValue() : 0L;
                upcoming = row[3] instanceof Number n ? n.longValue() : 0L;
            }
            Map<String, Object> stats = new LinkedHashMap<>();
            stats.put("totalBatches", total);
            stats.put("activeBatches", active);
            stats.put("upcomingBatches", upcoming);
            stats.put("completedBatches", completed);
            return stats;
        }

        Specification<Batch> baseSpec = getSpec(null, null);
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalBatches", batchRepository.count(baseSpec));
        stats.put("activeBatches", batchRepository.count(baseSpec.and(hasStatusIgnoreCase("active"))));
        stats.put("upcomingBatches", batchRepository.count(baseSpec.and(hasStatusIgnoreCase("upcoming"))));
        stats.put("completedBatches", batchRepository.count(baseSpec.and(hasStatusIgnoreCase("completed"))));
        return stats;
    }

    public Set<String> resolveTrainerIdentifiers(@NonNull LmsUserDetails user) {
        return studentAccessResolver.resolveTrainerIdentifiers(user);
    }

    private List<Long> resolveCourseIdsForMutation(
            @Nullable Collection<Long> explicitCourseIds,
            @Nullable String legacyCourseTitle) {
        if (explicitCourseIds != null && !explicitCourseIds.isEmpty()) {
            return new ArrayList<>(new LinkedHashSet<>(explicitCourseIds));
        }
        if (legacyCourseTitle != null && !legacyCourseTitle.isBlank()) {
            Optional<Course> byTitle = courseRepository.findFirstByTitleIgnoreCase(legacyCourseTitle.trim());
            if (byTitle.isPresent() && byTitle.get().getId() != null) {
                return List.of(byTitle.get().getId());
            }
        }
        return List.of();
    }

    private List<Long> loadCurrentBatchCourseIds(String batchId) {
        List<BatchCourse> existing = batchCourseRepository.findByBatchId(batchId);
        List<Long> ids = new ArrayList<>(existing.size());
        for (BatchCourse bc : existing) {
            if (bc.getCourseId() != null) {
                ids.add(bc.getCourseId());
            }
        }
        return ids;
    }

    private void updateCourseDisplaySummary(Batch batch, List<Long> courseIds) {
        if (courseIds.isEmpty()) {
            batch.setCourse("");
            return;
        }
        List<Course> courses = courseRepository.findByIdIn(courseIds);
        Map<Long, String> titleById = new HashMap<>(courses.size());
        for (Course c : courses) {
            if (c.getId() != null && c.getTitle() != null) {
                titleById.put(c.getId(), c.getTitle());
            }
        }
        List<String> titles = new ArrayList<>(courseIds.size());
        for (Long cid : courseIds) {
            String title = titleById.get(cid);
            if (title != null && !title.isBlank()) {
                titles.add(title);
            }
        }
        batch.setCourse(String.join(", ", titles));
    }

    private void hydrateBatchCourses(List<Batch> batches) {
        if (batches == null || batches.isEmpty()) {
            return;
        }
        List<String> batchIds = new ArrayList<>(batches.size());
        for (Batch b : batches) {
            if (b != null && b.getId() != null) {
                batchIds.add(b.getId());
            }
        }
        if (batchIds.isEmpty()) {
            return;
        }

        List<BatchCourse> links = batchCourseRepository.findByBatchIdIn(batchIds);
        Map<String, List<Long>> courseIdsByBatch = new HashMap<>();
        Set<Long> allCourseIds = new LinkedHashSet<>();
        for (BatchCourse link : links) {
            if (link.getBatchId() != null && link.getCourseId() != null) {
                courseIdsByBatch.computeIfAbsent(link.getBatchId(), k -> new ArrayList<>())
                        .add(link.getCourseId());
                allCourseIds.add(link.getCourseId());
            }
        }

        List<TrainerAssignment> activeAssignments = trainerAssignmentRepository.findByBatchIdInAndActiveTrue(batchIds);
        Map<String, Map<Long, List<TrainerAssignment>>> assignmentsByBatchCourse = new HashMap<>();
        Set<String> allTrainerIds = new LinkedHashSet<>();
        for (TrainerAssignment ta : activeAssignments) {
            if (ta.getBatchId() == null || ta.getCourseId() == null || ta.getTrainerId() == null) {
                continue;
            }
            assignmentsByBatchCourse
                    .computeIfAbsent(ta.getBatchId(), k -> new HashMap<>())
                    .computeIfAbsent(ta.getCourseId(), k -> new ArrayList<>())
                    .add(ta);
            allTrainerIds.add(ta.getTrainerId());
        }

        Map<Long, String> titleById = new HashMap<>();
        if (!allCourseIds.isEmpty()) {
            for (Object[] row : courseRepository.findIdAndTitleByIdIn(allCourseIds)) {
                if (row != null && row.length >= 2 && row[0] != null && row[1] != null) {
                    titleById.put(((Number) row[0]).longValue(), row[1].toString());
                }
            }
        }

        Map<String, Trainer> trainerById = new HashMap<>();
        if (!allTrainerIds.isEmpty()) {
            for (Trainer t : trainerRepository.findAllById(allTrainerIds)) {
                if (t != null && t.getId() != null) {
                    trainerById.put(t.getId(), t);
                }
            }
        }

        boolean trainerView = AuthContextUtils.isTrainer();
        Set<String> currentTrainerProfileIds = Set.of();
        if (trainerView) {
            LmsUserDetails user = AuthContextUtils.getCurrentUser().orElse(null);
            if (user != null) {
                currentTrainerProfileIds = studentAccessResolver.resolveTrainerProfileIds(user);
            }
        }

        for (Batch batch : batches) {
            if (batch == null || batch.getId() == null) {
                continue;
            }
            if (batch.getStudentIds() != null) {
                Hibernate.initialize(batch.getStudentIds());
            }
            List<Long> rawBatchCourses = courseIdsByBatch.getOrDefault(batch.getId(), List.of());
            Map<Long, List<TrainerAssignment>> byCourse =
                    assignmentsByBatchCourse.getOrDefault(batch.getId(), Map.of());

            List<Long> visibleCourseIds;
            if (trainerView) {
                visibleCourseIds = new ArrayList<>();
                for (Long cid : rawBatchCourses) {
                    List<TrainerAssignment> rowTrainers = byCourse.getOrDefault(cid, List.of());
                    boolean assignedToCurrentTrainer = false;
                    for (TrainerAssignment ta : rowTrainers) {
                        if (ta.getTrainerId() != null && currentTrainerProfileIds.contains(ta.getTrainerId())) {
                            assignedToCurrentTrainer = true;
                            break;
                        }
                    }
                    if (assignedToCurrentTrainer) {
                        visibleCourseIds.add(cid);
                    }
                }
            } else {
                visibleCourseIds = new ArrayList<>(rawBatchCourses);
            }

            batch.setCourseIds(visibleCourseIds);
            List<Batch.CourseSummary> summaries = new ArrayList<>(visibleCourseIds.size());
            List<Batch.TrainerCourseSummary> courseTrainerList = new ArrayList<>(visibleCourseIds.size());
            List<String> titles = new ArrayList<>(visibleCourseIds.size());
            Set<String> distinctBatchTrainerIds = new LinkedHashSet<>();
            Set<String> distinctBatchTrainerNames = new LinkedHashSet<>();
            int unassignedCourses = 0;
            int conflictCourses = 0;

            for (Long cid : visibleCourseIds) {
                String title = titleById.getOrDefault(cid, "Course #" + cid);
                summaries.add(new Batch.CourseSummary(cid, title));
                titles.add(title);

                List<TrainerAssignment> courseAssignments = byCourse.getOrDefault(cid, List.of());
                List<Batch.TrainerSummary> trainersForCourse = new ArrayList<>(courseAssignments.size());
                Set<String> courseTrainerIds = new LinkedHashSet<>();
                for (TrainerAssignment ta : courseAssignments) {
                    Trainer tr = trainerById.get(ta.getTrainerId());
                    String trName = tr != null && tr.getName() != null ? tr.getName() : ta.getTrainerId();
                    String trEmail = tr != null ? tr.getEmail() : null;
                    trainersForCourse.add(new Batch.TrainerSummary(ta.getTrainerId(), trName, trEmail));
                    distinctBatchTrainerIds.add(ta.getTrainerId());
                    if (ta.getTrainerId() != null) {
                        courseTrainerIds.add(ta.getTrainerId());
                    }
                    if (trName != null && !trName.isBlank()) {
                        distinctBatchTrainerNames.add(trName);
                    }
                }
                trainersForCourse.sort(Comparator.comparing(
                        t -> t.name() != null ? t.name() : "",
                        String.CASE_INSENSITIVE_ORDER));
                if (trainersForCourse.isEmpty()) {
                    unassignedCourses++;
                } else if (courseTrainerIds.size() > 1) {
                    conflictCourses++;
                }
                courseTrainerList.add(new Batch.TrainerCourseSummary(cid, title, trainersForCourse));
            }

            summaries.sort(Comparator.comparing(
                    c -> c.title() != null ? c.title() : "",
                    String.CASE_INSENSITIVE_ORDER));
            courseTrainerList.sort(Comparator.comparing(
                    c -> c.courseTitle() != null ? c.courseTitle() : "",
                    String.CASE_INSENSITIVE_ORDER));

            batch.setCourses(summaries);
            batch.setCourseTrainerSummaries(courseTrainerList);
            batch.setAssignedTrainerCount(distinctBatchTrainerIds.size());
            batch.setUnassignedCourseCount(unassignedCourses);
            batch.setConflictCourseCount(conflictCourses);
            if (trainerView || !titles.isEmpty()) {
                batch.setCourse(String.join(", ", titles));
            }
            batch.setInstructor(distinctBatchTrainerNames.isEmpty()
                    ? "Unassigned"
                    : String.join(", ", distinctBatchTrainerNames));
        }
    }

    private static List<String> deduplicateIds(@Nullable Collection<String> ids) {
        if (ids == null || ids.isEmpty()) {
            return new ArrayList<>();
        }
        Set<String> set = new LinkedHashSet<>();
        for (String id : ids) {
            if (id != null && !id.isBlank()) {
                set.add(id.trim());
            }
        }
        return new ArrayList<>(set);
    }

    private static void enforceCapacity(@Nullable Integer capacity, int enrolledCount) {
        if (capacity != null && capacity > 0 && enrolledCount > capacity) {
            throw new BadRequestException(
                    "Assigned learners (" + enrolledCount + ") exceed batch capacity (" + capacity + ")");
        }
    }

    private String generateUniqueBatchId() {
        String candidate;
        do {
            candidate = "BT-" + ThreadLocalRandom.current().nextInt(1000, 10000);
        } while (batchRepository.existsById(candidate));
        return candidate;
    }

    private void verifyCanView(Batch batch) {
        Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
        if (currentUser.isEmpty() || AuthContextUtils.isAdmin()) {
            return;
        }
        if (AuthContextUtils.isTrainer()) {
            verifyTrainerOwnsBatch(batch, "Trainers can only access batches where they have an active teaching assignment");
        } else if (AuthContextUtils.isStudent()) {
            Set<String> studentKeys = studentAccessResolver.resolveOwnStudentIds(Objects.requireNonNull(currentUser.get()));
            List<String> enrolledIds = batch.getStudentIds() != null ? batch.getStudentIds() : List.of();
            boolean enrolled = false;
            for (String sid : enrolledIds) {
                if (studentKeys.contains(sid)) {
                    enrolled = true;
                    break;
                }
            }
            if (!enrolled) {
                throw new AccessDeniedException("Students can only view batches they are enrolled in");
            }
        }
    }

    private void verifyTrainerOwnsBatch(Batch batch, String deniedMessage) {
        if (!AuthContextUtils.isTrainer()) {
            return;
        }
        Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
        if (currentUser.isPresent()) {
            Set<String> assignedBatchIds = studentAccessResolver.resolveTrainerAssignedBatchIds(
                    Objects.requireNonNull(currentUser.get()));
            if (batch.getId() == null || !assignedBatchIds.contains(batch.getId())) {
                throw new AccessDeniedException(deniedMessage);
            }
        }
    }
}
