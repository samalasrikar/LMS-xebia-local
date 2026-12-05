package com.lms.backend.assignment;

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
    private CourseEnrolmentRepository courseEnrolmentRepository;

    public List<Assignment> getAllAssignments() {
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && AuthContextUtils.isStudent() && studentAccessResolver != null) {
            String studentId = studentAccessResolver.resolvePrimaryStudentId(Objects.requireNonNull(currentUserOpt.get()));
            return getAssignmentsForStudent(studentId);
        }

        List<Assignment> assignments = assignmentRepository.findAll();
        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerTeachingScope scope =
                    studentAccessResolver.resolveTrainerTeachingScope(Objects.requireNonNull(currentUserOpt.get()));
            List<Assignment> filtered = new ArrayList<>();
            for (Assignment a : assignments) {
                if (isAssignmentAccessibleToTrainer(a, scope, false)) {
                    updateAssignmentStatusBasedOnDueDate(a);
                    filtered.add(a);
                }
            }
            return filtered;
        }

        for (Assignment a : assignments) {
            updateAssignmentStatusBasedOnDueDate(a);
        }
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
        for (Assignment assignment : assignmentRepository.findAll()) {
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

        Map<String, Submission> submissionsByAssignmentId = new HashMap<>();
        for (Submission sub : submissionRepository.findByStudentIdIn(ownIds)) {
            if (sub.getAssignmentId() != null) {
                submissionsByAssignmentId.putIfAbsent(sub.getAssignmentId(), sub);
            }
        }

        LocalDateTime now = LocalDateTime.now();
        for (Assignment a : assigned) {
            Submission sub = submissionsByAssignmentId.get(a.getId());
            if (sub != null) {
                a.setSubmissionId(sub.getId());
                if ("Graded".equalsIgnoreCase(sub.getStatus())) {
                    a.setDisplayStatus("Reviewed");
                    a.setScore(sub.getScore());
                } else if ("Late Submitted".equalsIgnoreCase(sub.getStatus())) {
                    a.setDisplayStatus("Late Submitted");
                } else if ("Revision Needed".equalsIgnoreCase(sub.getStatus())) {
                    a.setDisplayStatus("Needs Revision");
                } else {
                    a.setDisplayStatus("Submitted");
                }
            } else {
                boolean isOverdue = isPastDue(a.getDueDate(), now);
                if (isOverdue) {
                    a.setDisplayStatus("Overdue");
                } else if ("Active".equalsIgnoreCase(a.getStatus()) || "Pending".equalsIgnoreCase(a.getStatus())) {
                    a.setDisplayStatus("Pending");
                } else {
                    a.setDisplayStatus(a.getStatus());
                }
            }
        }

        return assigned;
    }

    public Optional<Assignment> getAssignmentById(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        Optional<Assignment> assignmentOptional = assignmentRepository.findById(id);
        if (assignmentOptional.isEmpty()) {
            return Optional.empty();
        }

        Assignment assignment = assignmentOptional.get();
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && studentAccessResolver != null) {
            LmsUserDetails user = Objects.requireNonNull(currentUserOpt.get());
            if (AuthContextUtils.isTrainer()) {
                StudentAccessResolver.TrainerTeachingScope scope =
                        studentAccessResolver.resolveTrainerTeachingScope(user);
                if (!isAssignmentAccessibleToTrainer(assignment, scope, false)) {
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
        return Optional.of(assignment);
    }

    @Transactional
    public Assignment createAssignment(@Nullable Assignment assignment) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (assignment == null) {
            throw new BadRequestException("Assignment payload is required");
        }

        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerTeachingScope scope =
                    studentAccessResolver.resolveTrainerTeachingScope(Objects.requireNonNull(currentUserOpt.get()));
            if (!isAssignmentAccessibleToTrainer(assignment, scope, true)) {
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
        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerTeachingScope scope =
                    studentAccessResolver.resolveTrainerTeachingScope(Objects.requireNonNull(currentUserOpt.get()));
            if (!isAssignmentAccessibleToTrainer(existing, scope, false)) {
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
        if (updatedAssignment.getDescription() != null) existing.setDescription(updatedAssignment.getDescription());
        if (updatedAssignment.getInstructions() != null) existing.setInstructions(updatedAssignment.getInstructions());
        if (updatedAssignment.getAttachments() != null) existing.setAttachments(updatedAssignment.getAttachments());
        if (updatedAssignment.getSubmissionFormats() != null) {
            existing.setSubmissionFormats(updatedAssignment.getSubmissionFormats());
        }

        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerTeachingScope scope =
                    studentAccessResolver.resolveTrainerTeachingScope(Objects.requireNonNull(currentUserOpt.get()));
            if (!isAssignmentAccessibleToTrainer(existing, scope, true)) {
                throw new AccessDeniedException("Trainers cannot assign work outside their assigned batch courses");
            }
        }

        updateAssignmentStatusBasedOnDueDate(existing);
        return Optional.of(assignmentRepository.save(existing));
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
            StudentAccessResolver.TrainerTeachingScope scope =
                    studentAccessResolver.resolveTrainerTeachingScope(Objects.requireNonNull(currentUserOpt.get()));
            if (!isAssignmentAccessibleToTrainer(existing, scope, false)) {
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
                    return "Pending".equalsIgnoreCase(disp) || "Needs Revision".equalsIgnoreCase(disp) || "Overdue".equalsIgnoreCase(disp);
                } else if ("Completed".equalsIgnoreCase(status)) {
                    return "Submitted".equalsIgnoreCase(disp) || "Late Submitted".equalsIgnoreCase(disp) || "Reviewed".equalsIgnoreCase(disp);
                } else if ("Reviewed".equalsIgnoreCase(status)) {
                    return "Reviewed".equalsIgnoreCase(disp);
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
                        saved.getId(),
                        "assignment");
            }
        } catch (RuntimeException e) {
            log.warn("Unable to dispatch assignment notifications for {}: {}", saved.getId(), e.getMessage());
        }
    }

    public boolean isAssignmentAccessibleToTrainer(
            @NonNull Assignment assignment,
            @NonNull LmsUserDetails trainerUser) {
        return isAssignmentAccessibleToTrainer(
                assignment,
                studentAccessResolver.resolveTrainerTeachingScope(trainerUser),
                false);
    }

    private static boolean isAssignmentAccessibleToTrainer(
            Assignment assignment,
            StudentAccessResolver.TrainerTeachingScope scope,
            boolean requireAllBatches) {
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
            return true;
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
            return requireAllBatches ? matchedTokens == validTokens : matchedTokens > 0;
        }

        return true;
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

    private static boolean isPastDue(@Nullable String dueDateString, LocalDateTime now) {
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
