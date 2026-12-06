package com.lms.backend.assignment;

import com.lms.backend.batch.Batch;
import com.lms.backend.batch.BatchCourse;
import com.lms.backend.batch.BatchCourseRepository;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.enrolment.CourseEnrolment;
import com.lms.backend.enrolment.CourseEnrolmentRepository;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.notification.NotificationService;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentAccessResolver;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.submission.Submission;
import com.lms.backend.submission.SubmissionRepository;
import org.hibernate.Hibernate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

@Service
@Transactional(readOnly = true)
public class AssignmentService {

    private static final Logger log = LoggerFactory.getLogger(AssignmentService.class);
    private static final DateTimeFormatter DISPLAY_DATE_FORMATTER =
            DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.US);

    @Autowired
    private AssignmentRepository assignmentRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private SubmissionRepository submissionRepository;

    @Autowired
    private NotificationService notificationService;

    @Autowired(required = false)
    private StudentAccessResolver studentAccessResolver;

    @Autowired(required = false)
    private BatchRepository batchRepository;

    @Autowired(required = false)
    private BatchCourseRepository batchCourseRepository;

    @Autowired(required = false)
    private CourseEnrolmentRepository courseEnrolmentRepository;

    public List<Assignment> getAllAssignments() {
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && AuthContextUtils.isStudent() && studentAccessResolver != null) {
            String studentId = studentAccessResolver.resolvePrimaryStudentId(Objects.requireNonNull(currentUserOpt.get()));
            return getAssignmentsForStudent(studentId);
        }

        List<Assignment> assignments = assignmentRepository.findAll();
        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerCourseStudentAccess access =
                    studentAccessResolver.resolveTrainerCourseStudentAccess(Objects.requireNonNull(currentUserOpt.get()));
            StudentLookup studentLookup = buildStudentLookupIfNeeded(assignments);
            List<Assignment> filtered = new ArrayList<>();
            for (Assignment a : assignments) {
                if (a == null) {
                    continue;
                }
                if (isAssignmentAccessibleToTrainer(a, access, studentLookup, false)) {
                    updateAssignmentStatusBasedOnDueDate(a);
                    filtered.add(a);
                }
            }
            populateDisplayMetadata(filtered, access, studentLookup);
            return filtered;
        }

        for (Assignment a : assignments) {
            if (a != null) {
                updateAssignmentStatusBasedOnDueDate(a);
            }
        }
        populateDisplayMetadata(assignments, null, null);
        return assignments;
    }

    public List<Assignment> getAssignmentsForStudent(@NonNull String requestedStudentId) {
        String effectiveId = studentAccessResolver != null
                ? studentAccessResolver.resolveEffectiveStudentId(requestedStudentId)
                : requestedStudentId;
        if (effectiveId == null || effectiveId.isBlank()) {
            return Collections.emptyList();
        }

        Student student = studentRepository.findById(effectiveId).orElse(null);
        Set<String> ownIds = new LinkedHashSet<>();
        ownIds.add(effectiveId);
        LmsUserDetails currentUser = AuthContextUtils.getCurrentUser().orElse(null);
        if (currentUser != null && AuthContextUtils.isStudent() && studentAccessResolver != null) {
            ownIds.addAll(studentAccessResolver.resolveOwnStudentIds(currentUser));
        }

        Set<String> studentBatchKeys = studentAccessResolver != null
                ? studentAccessResolver.resolveStudentBatchKeys(ownIds, student != null ? student.getBatch() : null)
                : Set.of();
        Set<Long> enrolledCourseIds = studentAccessResolver != null
                ? studentAccessResolver.resolveStudentEnrolledCourseIds(ownIds)
                : Set.of();
        Set<String> enrolledCourseTitles = studentAccessResolver != null
                ? studentAccessResolver.resolveStudentEnrolledCourseTitlesLower(ownIds)
                : Set.of();

        String studentName = student != null
                ? student.getName()
                : (currentUser != null ? currentUser.getName() : null);

        List<Assignment> assigned = new ArrayList<>();
        for (Assignment assignment : assignmentRepository.findAllNonDraft()) {
            if ("Draft".equalsIgnoreCase(assignment.getStatus())) {
                continue;
            }
            if (isAssignmentVisibleToStudent(
                    assignment, ownIds, studentName, studentBatchKeys, enrolledCourseIds, enrolledCourseTitles)) {
                assigned.add(assignment);
            }
        }

        if (assigned.isEmpty()) {
            return List.of();
        }

        Map<String, List<Submission>> submissionsByAssignmentId = new HashMap<>();
        for (Submission sub : submissionRepository.findByStudentIdInOrderByAttemptDescSubmittedDateRawDescIdDesc(ownIds)) {
            if (sub != null && sub.getAssignmentId() != null) {
                submissionsByAssignmentId
                        .computeIfAbsent(sub.getAssignmentId(), k -> new ArrayList<>())
                        .add(sub);
            }
        }

        LocalDateTime now = LocalDateTime.now();
        for (Assignment a : assigned) {
            if (a.getAttachments() != null) {
                Hibernate.initialize(a.getAttachments());
            }
            applySubmissionSummaryToAssignment(a, submissionsByAssignmentId.get(a.getId()), now);
        }

        return assigned;
    }

    public Optional<Assignment> getAssignmentById(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        Optional<Assignment> assignmentOptional = assignmentRepository.findById(id);
        Assignment assignment = assignmentOptional.orElse(null);
        if (assignment == null) {
            return Optional.empty();
        }

        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        StudentAccessResolver.TrainerCourseStudentAccess trainerAccess = null;
        StudentLookup studentLookup = null;
        if (currentUserOpt.isPresent() && studentAccessResolver != null) {
            LmsUserDetails user = Objects.requireNonNull(currentUserOpt.get());
            if (AuthContextUtils.isTrainer()) {
                trainerAccess = studentAccessResolver.resolveTrainerCourseStudentAccess(user);
                studentLookup = buildStudentLookupForAssignment(assignment);
                if (!isAssignmentAccessibleToTrainer(assignment, trainerAccess, studentLookup, false)) {
                    throw new AccessDeniedException("Trainers can only access assignments for their assigned batch courses");
                }
            } else if (AuthContextUtils.isStudent()) {
                if ("Draft".equalsIgnoreCase(assignment.getStatus())) {
                    throw new AccessDeniedException("Assignment is not available");
                }
                Set<String> ownIds = studentAccessResolver.resolveOwnStudentIds(user);
                Student student = studentRepository.findById(studentAccessResolver.resolvePrimaryStudentId(user)).orElse(null);
                Set<String> studentBatchKeys = studentAccessResolver.resolveStudentBatchKeys(
                        ownIds, student != null ? student.getBatch() : null);
                Set<Long> enrolledCourseIds = studentAccessResolver.resolveStudentEnrolledCourseIds(ownIds);
                Set<String> enrolledCourseTitles = studentAccessResolver.resolveStudentEnrolledCourseTitlesLower(ownIds);
                String studentName = student != null ? student.getName() : user.getName();
                if (!isAssignmentVisibleToStudent(
                        assignment, ownIds, studentName, studentBatchKeys, enrolledCourseIds, enrolledCourseTitles)) {
                    throw new AccessDeniedException("You do not have access to this assignment");
                }
            }
        }

        updateAssignmentStatusBasedOnDueDate(assignment);
        populateDisplayMetadataForAssignment(assignment, trainerAccess, studentLookup);
        if (currentUserOpt.isPresent() && AuthContextUtils.isStudent() && studentAccessResolver != null) {
            Set<String> ownIds = studentAccessResolver.resolveOwnStudentIds(Objects.requireNonNull(currentUserOpt.get()));
            String aid = assignment.getId();
            List<Submission> attempts = (aid != null && !aid.isBlank() && !ownIds.isEmpty())
                    ? submissionRepository.findByStudentIdInAndAssignmentIdOrderByAttemptDescSubmittedDateRawDescIdDesc(
                            ownIds, aid)
                    : Collections.emptyList();
            applySubmissionSummaryToAssignment(assignment, attempts, LocalDateTime.now());
        }
        return Optional.of(assignment);
    }

    @Transactional
    public Assignment createAssignment(@Nullable Assignment assignment) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (assignment == null) {
            throw new BadRequestException("Assignment payload is required");
        }

        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        StudentAccessResolver.TrainerCourseStudentAccess trainerAccess = null;
        StudentLookup studentLookup = null;
        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            trainerAccess = studentAccessResolver.resolveTrainerCourseStudentAccess(Objects.requireNonNull(currentUserOpt.get()));
            studentLookup = buildStudentLookupForAssignment(assignment);
            if (!isAssignmentAccessibleToTrainer(assignment, trainerAccess, studentLookup, true)) {
                throw new AccessDeniedException("Trainers can only create assignments for their assigned batch courses");
            }
        }

        if (assignment.getId() == null || assignment.getId().trim().isEmpty()) {
            assignment.setId("a_" + System.currentTimeMillis());
        }
        if (assignment.getStatus() == null || assignment.getStatus().trim().isEmpty()) {
            assignment.setStatus("Active");
        }
        updateAssignmentStatusBasedOnDueDate(assignment);

        Assignment saved = assignmentRepository.save(assignment);
        notifyEnrolledLearners(saved);
        populateDisplayMetadataForAssignment(saved, trainerAccess, studentLookup);
        return saved;
    }

    @Transactional
    public Optional<Assignment> updateAssignment(@NonNull String id, @Nullable Assignment updatedAssignment) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        if (updatedAssignment == null) {
            throw new BadRequestException("Assignment update payload is required");
        }
        Assignment existing = assignmentRepository.findById(id).orElse(null);
        if (existing == null) {
            return Optional.empty();
        }

        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        StudentAccessResolver.TrainerCourseStudentAccess trainerAccess = null;
        StudentLookup existingLookup = null;
        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            trainerAccess = studentAccessResolver.resolveTrainerCourseStudentAccess(Objects.requireNonNull(currentUserOpt.get()));
            existingLookup = buildStudentLookupForAssignment(existing);
            if (!isAssignmentAccessibleToTrainer(existing, trainerAccess, existingLookup, false)) {
                throw new AccessDeniedException("Trainers can only update assignments for their assigned batch courses");
            }
        }

        if (updatedAssignment.getTitle() != null) existing.setTitle(updatedAssignment.getTitle());
        if (updatedAssignment.getCourse() != null) existing.setCourse(updatedAssignment.getCourse());
        if (updatedAssignment.getCourseId() != null) existing.setCourseId(updatedAssignment.getCourseId());
        if (updatedAssignment.getBatch() != null) existing.setBatch(updatedAssignment.getBatch());
        if (updatedAssignment.getBatchId() != null) existing.setBatchId(updatedAssignment.getBatchId());
        if (updatedAssignment.getScope() != null) existing.setScope(updatedAssignment.getScope());
        if (updatedAssignment.getDueDate() != null) existing.setDueDate(updatedAssignment.getDueDate());
        if (updatedAssignment.getStatus() != null) existing.setStatus(updatedAssignment.getStatus());
        if (updatedAssignment.getMaxMarks() != null) existing.setMaxMarks(updatedAssignment.getMaxMarks());
        if (updatedAssignment.getWeightage() != null) existing.setWeightage(updatedAssignment.getWeightage());
        if (updatedAssignment.getAttemptsAllowed() != null) existing.setAttemptsAllowed(updatedAssignment.getAttemptsAllowed());
        if (updatedAssignment.getAllowLate() != null) existing.setAllowLate(updatedAssignment.getAllowLate());
        if (updatedAssignment.getDescription() != null) existing.setDescription(updatedAssignment.getDescription());
        if (updatedAssignment.getInstructions() != null) existing.setInstructions(updatedAssignment.getInstructions());
        if (updatedAssignment.getAttachments() != null) existing.setAttachments(updatedAssignment.getAttachments());
        if (updatedAssignment.getSubmissionFormats() != null) {
            existing.setSubmissionFormats(updatedAssignment.getSubmissionFormats());
        }

        StudentLookup finalLookup = existingLookup;
        if (trainerAccess != null) {
            finalLookup = buildStudentLookupForAssignment(existing);
            if (!isAssignmentAccessibleToTrainer(existing, trainerAccess, finalLookup, true)) {
                throw new AccessDeniedException("Trainers cannot assign work outside their assigned batch courses");
            }
        }

        updateAssignmentStatusBasedOnDueDate(existing);
        Assignment saved = assignmentRepository.save(existing);
        populateDisplayMetadataForAssignment(saved, trainerAccess, finalLookup);
        return Optional.of(saved);
    }

    @Transactional
    public boolean deleteAssignment(@NonNull String id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (id == null || id.isBlank()) {
            return false;
        }
        Assignment existing = assignmentRepository.findById(id).orElse(null);
        if (existing == null) {
            return false;
        }
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerCourseStudentAccess access =
                    studentAccessResolver.resolveTrainerCourseStudentAccess(Objects.requireNonNull(currentUserOpt.get()));
            StudentLookup studentLookup = buildStudentLookupForAssignment(existing);
            if (!isAssignmentAccessibleToTrainer(existing, access, studentLookup, false)) {
                throw new AccessDeniedException("Trainers can only delete assignments for their assigned batch courses");
            }
        }
        assignmentRepository.deleteById(id);
        return true;
    }

    public Page<Assignment> getAssignmentsForStudentPaginated(
            @NonNull String studentId,
            @Nullable String query,
            @Nullable String status,
            @NonNull Pageable pageable) {
        List<Assignment> list = getAssignmentsForStudent(studentId);
        if (query != null && !query.trim().isEmpty()) {
            String qLower = query.trim().toLowerCase(Locale.ROOT);
            list = list.stream()
                    .filter(a -> (a.getTitle() != null && a.getTitle().toLowerCase(Locale.ROOT).contains(qLower))
                            || (a.getCourse() != null && a.getCourse().toLowerCase(Locale.ROOT).contains(qLower)))
                    .toList();
        }
        if (status != null && !"All".equalsIgnoreCase(status)) {
            list = list.stream().filter(a -> {
                String disp = a.getDisplayStatus();
                if ("Pending".equalsIgnoreCase(status)) {
                    return "Pending".equalsIgnoreCase(disp)
                            || "Needs Revision".equalsIgnoreCase(disp)
                            || "Rejected".equalsIgnoreCase(disp)
                            || "Overdue".equalsIgnoreCase(disp);
                } else if ("Completed".equalsIgnoreCase(status)) {
                    return "Submitted".equalsIgnoreCase(disp)
                            || "Resubmitted".equalsIgnoreCase(disp)
                            || "Under Review".equalsIgnoreCase(disp)
                            || "Late Submitted".equalsIgnoreCase(disp)
                            || "Reviewed".equalsIgnoreCase(disp);
                } else if ("Reviewed".equalsIgnoreCase(status)) {
                    return "Reviewed".equalsIgnoreCase(disp);
                } else if ("Rejected".equalsIgnoreCase(status)) {
                    return "Rejected".equalsIgnoreCase(disp);
                } else if ("Under Review".equalsIgnoreCase(status)) {
                    return "Under Review".equalsIgnoreCase(disp);
                } else if ("Resubmitted".equalsIgnoreCase(status)) {
                    return "Resubmitted".equalsIgnoreCase(disp);
                } else if ("Overdue".equalsIgnoreCase(status)) {
                    return "Overdue".equalsIgnoreCase(disp);
                }
                return true;
            }).toList();
        }
        int start = (int) pageable.getOffset();
        int end = Math.min(start + pageable.getPageSize(), list.size());
        List<Assignment> subList = (start <= end && start < list.size()) ? list.subList(start, end) : Collections.emptyList();
        return new PageImpl<>(Objects.requireNonNull(subList), pageable, list.size());
    }

    private void notifyEnrolledLearners(Assignment saved) {
        if (notificationService == null || "Draft".equalsIgnoreCase(saved.getStatus())) {
            return;
        }
        try {
            Set<String> targetLearnerIds = new LinkedHashSet<>();
            String rawBatchId = saved.getBatchId();
            if (batchRepository != null && rawBatchId != null && !rawBatchId.isBlank()) {
                String trimmedBatchId = trimNonNull(rawBatchId);
                batchRepository.findById(trimmedBatchId)
                        .ifPresent(b -> {
                            if (b.getStudentIds() != null) {
                                targetLearnerIds.addAll(b.getStudentIds());
                            }
                        });
            }
            if (targetLearnerIds.isEmpty() && batchRepository != null && saved.getBatch() != null && !saved.getBatch().isBlank()) {
                for (String token : saved.getBatch().split(",")) {
                    String normalized = token.trim().toLowerCase(Locale.ROOT);
                    if (!normalized.isEmpty()) {
                        targetLearnerIds.addAll(batchRepository.findStudentIdsByBatchIdentifier(normalized));
                    }
                }
            }
            Long parsedCourseId = StudentAccessResolver.parseLongSafe(saved.getCourseId());
            if (targetLearnerIds.isEmpty() && courseEnrolmentRepository != null && parsedCourseId != null) {
                for (CourseEnrolment ce : courseEnrolmentRepository.findByCourseIdAndActiveTrue(parsedCourseId)) {
                    if (ce.getLearnerId() != null) {
                        targetLearnerIds.add(ce.getLearnerId());
                    }
                }
            }
            if (!targetLearnerIds.isEmpty()) {
                notificationService.createNotificationsBatch(
                        targetLearnerIds,
                        "student",
                        "reminder",
                        "ClipboardList",
                        "New Assignment Assigned",
                        "Assignment '" + saved.getTitle() + "' has been published. Due date: " + saved.getDueDate(),
                        "assignment",
                        saved.getId());
            }
        } catch (RuntimeException e) {
            log.warn("Unable to dispatch assignment notifications for {}: {}", saved.getId(), e.getMessage());
        }
    }

    public boolean isAssignmentAccessibleToTrainer(
            @NonNull Assignment assignment,
            @NonNull LmsUserDetails trainerUser) {
        if (studentAccessResolver == null) {
            return true;
        }
        StudentAccessResolver.TrainerCourseStudentAccess access =
                studentAccessResolver.resolveTrainerCourseStudentAccess(trainerUser);
        StudentLookup lookup = buildStudentLookupForAssignment(assignment);
        return isAssignmentAccessibleToTrainer(assignment, access, lookup, false);
    }

    public boolean isAssignmentAccessibleToTrainer(
            @NonNull Assignment assignment,
            @NonNull StudentAccessResolver.TrainerCourseStudentAccess access,
            @Nullable StudentLookup studentLookup,
            boolean requireAllTargets) {
        StudentAccessResolver.TrainerTeachingScope scope = access.teachingScope();
        Long cid = StudentAccessResolver.parseLongSafe(assignment.getCourseId());
        String courseTitle = assignment.getCourse();
        if (!scope.teachesCourse(cid, courseTitle)) {
            return false;
        }

        if (assignment.getBatchId() != null && !assignment.getBatchId().isBlank()) {
            return scope.teachesBatchAndCourse(assignment.getBatchId(), cid, courseTitle);
        }

        String assignmentScope = assignment.getScope() != null ? assignment.getScope().trim() : "";
        if ("Individual Students".equalsIgnoreCase(assignmentScope)) {
            String rawTargets = assignment.getBatch();
            if (rawTargets == null || rawTargets.isBlank()) {
                return !requireAllTargets;
            }
            if (studentLookup == null) {
                return true;
            }
            int validTokens = 0;
            int matchedTokens = 0;
            for (String token : rawTargets.split(",")) {
                String trimmed = token.trim();
                if (trimmed.isEmpty()) {
                    continue;
                }
                validTokens++;
                String resolvedStudentId = studentLookup.resolveStudentId(trimmed);
                if (resolvedStudentId != null && access.canAccessStudentForCourse(resolvedStudentId, cid, courseTitle)) {
                    matchedTokens++;
                }
            }
            if (validTokens == 0) {
                return false;
            }
            return requireAllTargets ? matchedTokens == validTokens : matchedTokens > 0;
        }

        if (assignment.getBatch() != null && !assignment.getBatch().isBlank()
                && !"All Batches".equalsIgnoreCase(assignment.getBatch().trim())) {
            int validTokens = 0;
            int matchedTokens = 0;
            for (String token : assignment.getBatch().split(",")) {
                String trimmed = token.trim();
                if (trimmed.isEmpty()) {
                    continue;
                }
                validTokens++;
                if (scope.teachesBatchAndCourse(trimmed, cid, courseTitle)) {
                    matchedTokens++;
                }
            }
            if (validTokens == 0) {
                return false;
            }
            return requireAllTargets ? matchedTokens == validTokens : matchedTokens > 0;
        }

        return true;
    }

    @Nullable
    public StudentLookup buildStudentLookupForAssignment(@NonNull Assignment assignment) {
        if (!isIndividualStudentsScope(assignment)) {
            return StudentLookup.empty();
        }
        return loadStudentLookup();
    }

    @Nullable
    public StudentLookup buildStudentLookupIfNeeded(@NonNull Collection<Assignment> assignments) {
        boolean hasIndividual = false;
        for (Assignment a : assignments) {
            if (a != null && isIndividualStudentsScope(a)) {
                hasIndividual = true;
                break;
            }
        }
        if (!hasIndividual) {
            return StudentLookup.empty();
        }
        return loadStudentLookup();
    }

    private static boolean isIndividualStudentsScope(@NonNull Assignment assignment) {
        String scope = assignment.getScope();
        return scope != null && "Individual Students".equalsIgnoreCase(scope.trim());
    }

    @Nullable
    private StudentLookup loadStudentLookup() {
        if (studentRepository == null) {
            return null;
        }
        Map<String, String> studentIdByIdLower = new HashMap<>();
        Map<String, String> studentIdByNameLower = new HashMap<>();
        Map<String, String> studentBatchById = new HashMap<>();
        for (Object[] row : studentRepository.findAllIdNameAndBatch()) {
            if (row == null || row.length < 3 || row[0] == null) {
                continue;
            }
            String sid = row[0].toString();
            String sName = row[1] != null ? row[1].toString() : null;
            String sBatch = row[2] != null ? row[2].toString() : null;
            studentIdByIdLower.put(sid.trim().toLowerCase(Locale.ROOT), sid);
            if (sName != null && !sName.isBlank()) {
                studentIdByNameLower.putIfAbsent(sName.trim().toLowerCase(Locale.ROOT), sid);
            }
            if (sBatch != null && !sBatch.isBlank()) {
                studentBatchById.put(sid, sBatch);
            }
        }
        return new StudentLookup(studentIdByIdLower, studentIdByNameLower, studentBatchById);
    }

    private void populateDisplayMetadataForAssignment(
            @NonNull Assignment assignment,
            @Nullable StudentAccessResolver.TrainerCourseStudentAccess trainerAccess,
            @Nullable StudentLookup precomputedLookup) {
        List<Assignment> single = new ArrayList<>(1);
        single.add(assignment);
        populateDisplayMetadata(single, trainerAccess, precomputedLookup);
    }

    private void populateDisplayMetadata(
            @NonNull List<Assignment> assignments,
            @Nullable StudentAccessResolver.TrainerCourseStudentAccess trainerAccess,
            @Nullable StudentLookup precomputedLookup) {
        if (assignments.isEmpty()) {
            return;
        }
        List<Batch> allBatches = batchRepository != null ? batchRepository.findAll() : new ArrayList<>(0);
        Map<String, Batch> batchByKeyLower = new HashMap<>();
        Map<String, Set<String>> batchNamesByStudentId = new HashMap<>();
        for (Batch batch : allBatches) {
            if (batch == null) {
                continue;
            }
            String displayName = batch.getName() != null && !batch.getName().isBlank()
                    ? batch.getName().trim()
                    : (batch.getId() != null ? batch.getId() : "");
            if (batch.getId() != null && !batch.getId().isBlank()) {
                batchByKeyLower.put(batch.getId().trim().toLowerCase(Locale.ROOT), batch);
            }
            if (batch.getName() != null && !batch.getName().isBlank()) {
                batchByKeyLower.put(batch.getName().trim().toLowerCase(Locale.ROOT), batch);
            }
            if (batch.getTitle() != null && !batch.getTitle().isBlank()) {
                batchByKeyLower.put(batch.getTitle().trim().toLowerCase(Locale.ROOT), batch);
            }
            if (batch.getStudentIds() != null && !displayName.isEmpty()) {
                for (String sid : batch.getStudentIds()) {
                    if (sid != null && !sid.isBlank()) {
                        batchNamesByStudentId.computeIfAbsent(sid, k -> new LinkedHashSet<>()).add(displayName);
                    }
                }
            }
        }

        Set<Long> courseIds = new LinkedHashSet<>();
        for (Assignment a : assignments) {
            Long cid = StudentAccessResolver.parseLongSafe(a.getCourseId());
            if (cid != null) {
                courseIds.add(cid);
            }
        }

        Map<Long, List<Batch>> batchesByCourseId = new HashMap<>();
        if (batchCourseRepository != null && !courseIds.isEmpty()) {
            Map<String, Batch> batchById = new HashMap<>();
            for (Batch b : allBatches) {
                if (b != null && b.getId() != null) {
                    batchById.put(b.getId(), b);
                }
            }
            for (BatchCourse bc : batchCourseRepository.findByCourseIdIn(courseIds)) {
                if (bc != null && bc.getCourseId() != null && bc.getBatchId() != null) {
                    Batch b = batchById.get(bc.getBatchId());
                    if (b != null) {
                        batchesByCourseId.computeIfAbsent(bc.getCourseId(), k -> new ArrayList<>()).add(b);
                    }
                }
            }
        }

        Map<Long, Set<String>> enrolledByCourse = new HashMap<>();
        if (courseEnrolmentRepository != null && !courseIds.isEmpty()) {
            for (Object[] row : courseEnrolmentRepository.findActiveCourseAndLearnerIdsByCourseIdIn(courseIds)) {
                if (row != null && row.length >= 2 && row[0] != null && row[1] != null) {
                    Long cid = ((Number) row[0]).longValue();
                    enrolledByCourse.computeIfAbsent(cid, k -> new LinkedHashSet<>()).add(row[1].toString());
                }
            }
        }

        StudentLookup studentLookup = precomputedLookup != null
                ? precomputedLookup
                : buildStudentLookupIfNeeded(assignments);

        for (Assignment a : assignments) {
            if (a.getAttachments() != null) {
                Hibernate.initialize(a.getAttachments());
            }
            String scope = a.getScope() != null ? a.getScope().trim() : "";
            Long cid = StudentAccessResolver.parseLongSafe(a.getCourseId());
            Set<String> courseEnrolled = cid != null ? enrolledByCourse.getOrDefault(cid, Set.of()) : Set.of();

            if ("Individual Students".equalsIgnoreCase(scope)) {
                Set<String> resolvedBatchNames = new LinkedHashSet<>();
                Set<String> targetStudentIds = new LinkedHashSet<>();
                int rawTokenCount = 0;
                if (a.getBatch() != null && !a.getBatch().isBlank()) {
                    for (String token : a.getBatch().split(",")) {
                        String trimmed = token.trim();
                        if (trimmed.isEmpty()) {
                            continue;
                        }
                        rawTokenCount++;
                        String sid = studentLookup != null ? studentLookup.resolveStudentId(trimmed) : null;
                        if (studentLookup != null && sid != null) {
                            if (trainerAccess == null || trainerAccess.canAccessStudentForCourse(sid, cid, a.getCourse())) {
                                targetStudentIds.add(sid);
                                Set<String> bNames = batchNamesByStudentId.get(sid);
                                if (bNames != null && !bNames.isEmpty()) {
                                    resolvedBatchNames.addAll(bNames);
                                } else {
                                    String fallback = studentLookup.studentBatchById().get(sid);
                                    if (fallback != null && !fallback.isBlank() && !"Unassigned".equalsIgnoreCase(fallback.trim())) {
                                        resolvedBatchNames.add(fallback.trim());
                                    }
                                }
                            }
                        }
                    }
                }
                a.setBatchDisplay(resolvedBatchNames.isEmpty() ? "Unassigned" : String.join(", ", resolvedBatchNames));
                a.setTargetStudentCount(studentLookup != null ? targetStudentIds.size() : rawTokenCount);
                continue;
            }

            if ("Specific Batches".equalsIgnoreCase(scope)) {
                Set<String> batchNames = new LinkedHashSet<>();
                Set<String> matchedStudents = new LinkedHashSet<>();
                List<String> tokens = new ArrayList<>();
                if (a.getBatchId() != null && !a.getBatchId().isBlank()) {
                    tokens.add(a.getBatchId().trim());
                }
                if (a.getBatch() != null && !a.getBatch().isBlank()) {
                    for (String t : a.getBatch().split(",")) {
                        if (!t.trim().isEmpty()) {
                            tokens.add(t.trim());
                        }
                    }
                }
                for (String token : tokens) {
                    Batch matchedBatch = batchByKeyLower.get(token.toLowerCase(Locale.ROOT));
                    if (matchedBatch == null) {
                        batchNames.add(token);
                        continue;
                    }
                    if (trainerAccess != null
                            && !trainerAccess.teachingScope().teachesBatchAndCourse(matchedBatch.getId(), cid, a.getCourse())) {
                        continue;
                    }
                    String bName = matchedBatch.getName() != null && !matchedBatch.getName().isBlank()
                            ? matchedBatch.getName().trim()
                            : matchedBatch.getId();
                    if (bName != null) {
                        batchNames.add(bName);
                    }
                    if (matchedBatch.getStudentIds() != null) {
                        for (String sid : matchedBatch.getStudentIds()) {
                            if (sid != null && (courseEnrolled.isEmpty() || courseEnrolled.contains(sid))) {
                                matchedStudents.add(sid);
                            }
                        }
                    }
                }
                a.setBatchDisplay(batchNames.isEmpty() ? "—" : String.join(", ", batchNames));
                a.setTargetStudentCount(matchedStudents.size());
                continue;
            }

            // Entire Course or default scope
            Set<String> courseBatchNames = new LinkedHashSet<>();
            Set<String> targetLearners = new LinkedHashSet<>();
            List<Batch> linkedBatches = cid != null ? batchesByCourseId.getOrDefault(cid, List.of()) : List.of();
            for (Batch b : linkedBatches) {
                if (trainerAccess != null
                        && !trainerAccess.teachingScope().teachesBatchAndCourse(b.getId(), cid, a.getCourse())) {
                    continue;
                }
                String bName = b.getName() != null && !b.getName().isBlank() ? b.getName().trim() : b.getId();
                if (bName != null) {
                    courseBatchNames.add(bName);
                }
                if (b.getStudentIds() != null) {
                    for (String sid : b.getStudentIds()) {
                        if (sid != null && (courseEnrolled.isEmpty() || courseEnrolled.contains(sid))) {
                            targetLearners.add(sid);
                        }
                    }
                }
            }
            if (trainerAccess == null && targetLearners.isEmpty() && !courseEnrolled.isEmpty()) {
                targetLearners.addAll(courseEnrolled);
            }
            a.setBatchDisplay(courseBatchNames.isEmpty() ? "All Batches" : String.join(", ", courseBatchNames));
            a.setTargetStudentCount(targetLearners.size());
        }
    }

    public record StudentLookup(
            @NonNull Map<String, String> studentIdByIdLower,
            @NonNull Map<String, String> studentIdByNameLower,
            @NonNull Map<String, String> studentBatchById
    ) {
        @NonNull
        public static StudentLookup empty() {
            return new StudentLookup(new HashMap<>(0), new HashMap<>(0), new HashMap<>(0));
        }

        public boolean isEmpty() {
            return studentIdByIdLower.isEmpty();
        }

        @Nullable
        public String resolveStudentId(@Nullable String rawToken) {
            if (rawToken == null || rawToken.isBlank()) {
                return null;
            }
            String lower = rawToken.trim().toLowerCase(Locale.ROOT);
            String byId = studentIdByIdLower.get(lower);
            if (byId != null) {
                return byId;
            }
            return studentIdByNameLower.get(lower);
        }
    }

    private static boolean isAssignmentVisibleToStudent(
            Assignment assignment,
            Set<String> ownIds,
            @Nullable String studentName,
            Set<String> studentBatchKeys,
            Set<Long> enrolledCourseIds,
            Set<String> enrolledCourseTitles) {
        String scope = assignment.getScope() != null ? assignment.getScope().trim() : "";

        if ("Specific Batches".equalsIgnoreCase(scope)) {
            if (assignment.getBatchId() != null && !assignment.getBatchId().isBlank()
                    && studentBatchKeys.contains(assignment.getBatchId().trim().toLowerCase(Locale.ROOT))) {
                return true;
            }
            String batchField = assignment.getBatch();
            if (batchField == null || batchField.isBlank()) {
                return false;
            }
            for (String item : batchField.split(",")) {
                if (studentBatchKeys.contains(item.trim().toLowerCase(Locale.ROOT))) {
                    return true;
                }
            }
            return false;
        }

        if ("Individual Students".equalsIgnoreCase(scope)) {
            String batchField = assignment.getBatch();
            if (batchField == null || batchField.isBlank()) {
                return false;
            }
            for (String item : batchField.split(",")) {
                String token = item.trim();
                if (ownIds.contains(token) || (studentName != null && token.equalsIgnoreCase(studentName.trim()))) {
                    return true;
                }
            }
            return false;
        }

        // Entire Course or default scope requires active enrolment in the target course
        Long cid = StudentAccessResolver.parseLongSafe(assignment.getCourseId());
        if (cid != null) {
            return enrolledCourseIds.contains(cid);
        }
        if (assignment.getCourse() != null && !assignment.getCourse().isBlank()) {
            return enrolledCourseTitles.contains(assignment.getCourse().trim().toLowerCase(Locale.ROOT));
        }
        return false;
    }

    public static boolean isPastDue(@Nullable String dueDateString, LocalDateTime now) {
        if (dueDateString == null || dueDateString.isEmpty()) {
            return false;
        }
        try {
            LocalDateTime dueDateTime = parseDueDateTime(dueDateString, true);
            return now.isAfter(dueDateTime);
        } catch (RuntimeException e) {
            log.warn("Unable to parse assignment due date '{}': {}", dueDateString, e.getMessage());
            return false;
        }
    }

    @Nullable
    public static Integer parseMaxAttempts(@Nullable Assignment assignment) {
        if (assignment == null) {
            return null;
        }
        String raw = assignment.getAttemptsAllowed();
        if (raw == null || raw.isBlank() || "Unlimited".equalsIgnoreCase(raw.trim())) {
            return null;
        }
        StringBuilder digits = new StringBuilder();
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            if (Character.isDigit(c)) {
                digits.append(c);
            } else if (digits.length() > 0) {
                break;
            }
        }
        if (digits.isEmpty()) {
            return null;
        }
        try {
            int parsed = Integer.parseInt(digits.toString());
            return parsed > 0 ? parsed : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    public static ResubmissionPolicy evaluateSubmissionPolicy(
            @Nullable Assignment assignment,
            @Nullable Submission latestSubmission,
            int attemptsUsed,
            LocalDateTime now) {
        Integer maxAttempts = parseMaxAttempts(assignment);
        boolean allowLate = assignment == null || !Boolean.FALSE.equals(assignment.getAllowLate());
        boolean pastDue = assignment != null && isPastDue(assignment.getDueDate(), now);

        if (latestSubmission == null) {
            if (maxAttempts != null && attemptsUsed >= maxAttempts) {
                return new ResubmissionPolicy(
                        false,
                        false,
                        maxAttempts,
                        "Maximum allowed attempts (" + maxAttempts + ") reached for this assignment.");
            }
            if (!allowLate && pastDue) {
                return new ResubmissionPolicy(
                        false,
                        false,
                        maxAttempts,
                        "The submission deadline has passed and late submissions are disabled.");
            }
            return new ResubmissionPolicy(true, false, maxAttempts, null);
        }

        String status = latestSubmission.getStatus() != null ? latestSubmission.getStatus().trim() : "";
        if ("Rejected".equalsIgnoreCase(status)
                || "Revision Needed".equalsIgnoreCase(status)
                || "Needs Revision".equalsIgnoreCase(status)) {
            if (maxAttempts != null && attemptsUsed >= maxAttempts) {
                return new ResubmissionPolicy(
                        false,
                        true,
                        maxAttempts,
                        "Maximum allowed attempts (" + maxAttempts + ") reached for this assignment.");
            }
            if (!allowLate && pastDue) {
                return new ResubmissionPolicy(
                        false,
                        true,
                        maxAttempts,
                        "The submission deadline has passed and resubmission is closed.");
            }
            return new ResubmissionPolicy(true, true, maxAttempts, null);
        }

        if ("Graded".equalsIgnoreCase(status)
                || "Accepted".equalsIgnoreCase(status)
                || "Evaluated".equalsIgnoreCase(status)) {
            return new ResubmissionPolicy(false, false, maxAttempts, "This assignment has already been evaluated.");
        }

        return new ResubmissionPolicy(
                false,
                false,
                maxAttempts,
                "Your latest submission is currently awaiting trainer review.");
    }

    public static void applySubmissionSummaryToAssignment(
            @NonNull Assignment assignment,
            @Nullable List<Submission> sortedAttempts,
            LocalDateTime now) {
        int attemptsUsed = sortedAttempts != null ? sortedAttempts.size() : 0;
        Submission latest = (sortedAttempts != null && !sortedAttempts.isEmpty()) ? sortedAttempts.get(0) : null;
        ResubmissionPolicy policy = evaluateSubmissionPolicy(assignment, latest, attemptsUsed, now);

        assignment.setAttemptsUsed(attemptsUsed);
        assignment.setMaxAttempts(policy.maxAttempts());
        assignment.setCanResubmit(latest != null && policy.isResubmission() && policy.canSubmit());
        assignment.setResubmitBlockedReason(!policy.canSubmit() ? policy.blockedReason() : null);

        if (latest != null) {
            assignment.setSubmissionId(latest.getId());
            assignment.setSubmissionStatus(latest.getStatus());
            assignment.setRejectionReason(latest.getRejectionReason());
            assignment.setFeedback(latest.getFeedback());
            assignment.setEvaluator(latest.getEvaluator());
            assignment.setEvaluatedDate(latest.getEvaluatedDate());
            assignment.setEvaluatedAt(latest.getEvaluatedAt());

            String subStatus = latest.getStatus() != null ? latest.getStatus().trim() : "";
            if ("Graded".equalsIgnoreCase(subStatus)
                    || "Accepted".equalsIgnoreCase(subStatus)
                    || "Evaluated".equalsIgnoreCase(subStatus)) {
                assignment.setDisplayStatus("Reviewed");
                assignment.setScore(latest.getScore());
            } else if ("Rejected".equalsIgnoreCase(subStatus)) {
                assignment.setDisplayStatus("Rejected");
                assignment.setScore(null);
            } else if ("Under Review".equalsIgnoreCase(subStatus)) {
                assignment.setDisplayStatus("Under Review");
                assignment.setScore(null);
            } else if ("Resubmitted".equalsIgnoreCase(subStatus)) {
                assignment.setDisplayStatus("Resubmitted");
                assignment.setScore(null);
            } else if ("Late Submitted".equalsIgnoreCase(subStatus)) {
                assignment.setDisplayStatus("Late Submitted");
                assignment.setScore(null);
            } else if ("Revision Needed".equalsIgnoreCase(subStatus)
                    || "Needs Revision".equalsIgnoreCase(subStatus)) {
                assignment.setDisplayStatus("Needs Revision");
                assignment.setScore(null);
            } else {
                assignment.setDisplayStatus("Submitted");
                assignment.setScore(null);
            }
        } else {
            assignment.setSubmissionStatus("Not Submitted");
            boolean isOverdue = isPastDue(assignment.getDueDate(), now);
            if (isOverdue) {
                assignment.setDisplayStatus("Overdue");
            } else if ("Active".equalsIgnoreCase(assignment.getStatus()) || "Pending".equalsIgnoreCase(assignment.getStatus())) {
                assignment.setDisplayStatus("Pending");
            } else {
                assignment.setDisplayStatus(assignment.getStatus());
            }
        }
    }

    public record ResubmissionPolicy(
            boolean canSubmit,
            boolean isResubmission,
            @Nullable Integer maxAttempts,
            @Nullable String blockedReason
    ) {}

    public static LocalDateTime parseDueDateTime(@NonNull String dueDateString, boolean includeSubSecond) {
        String trimmed = dueDateString.trim();
        if (trimmed.contains("T")) {
            return Instant.parse(trimmed)
                    .atZone(ZoneId.systemDefault())
                    .toLocalDateTime();
        }
        LocalDate dueDate;
        if (trimmed.matches("\\d{4}-\\d{2}-\\d{2}")) {
            dueDate = LocalDate.parse(trimmed);
        } else {
            dueDate = LocalDate.parse(trimmed, DISPLAY_DATE_FORMATTER);
        }
        return includeSubSecond ? dueDate.atTime(23, 59, 59, 999) : dueDate.atTime(23, 59);
    }

    private void updateAssignmentStatusBasedOnDueDate(Assignment assignment) {
        String dueDateStr = assignment.getDueDate();
        try {
            if ("Draft".equalsIgnoreCase(assignment.getStatus())) {
                return;
            }
            if (dueDateStr == null || dueDateStr.trim().isEmpty()) {
                assignment.setStatus("Active");
                return;
            }
            LocalDateTime dueDateTime = parseDueDateTime(dueDateStr, false);
            assignment.setStatus(LocalDateTime.now().isAfter(dueDateTime) ? "Completed" : "Active");
        } catch (RuntimeException e) {
            log.warn("Unable to parse assignment due date '{}': {}", dueDateStr, e.getMessage());
            assignment.setStatus("Active");
        }
    }

    // JDK String.trim() lacks @NonNull return annotation under Eclipse JDT.
    @SuppressWarnings("null")
    @NonNull
    private static String trimNonNull(@NonNull String value) {
        return value.trim();
    }
}
