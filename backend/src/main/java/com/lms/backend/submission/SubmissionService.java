package com.lms.backend.submission;

import com.lms.backend.assignment.Assignment;
import com.lms.backend.assignment.AssignmentRepository;
import com.lms.backend.assignment.AssignmentService;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.security.AppUser;
import com.lms.backend.security.AppUserRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentAccessResolver;
import com.lms.backend.student.StudentRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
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
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

@Service
@Transactional(readOnly = true)
public class SubmissionService {

    private static final Logger log = LoggerFactory.getLogger(SubmissionService.class);
    private static final DateTimeFormatter DISPLAY_DATE_FORMATTER = DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.US);

    @Autowired
    private SubmissionRepository submissionRepository;

    @Autowired
    private AssignmentRepository assignmentRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired(required = false)
    private StudentAccessResolver studentAccessResolver;

    @Autowired(required = false)
    private AssignmentService assignmentService;

    @Autowired(required = false)
    private BatchRepository batchRepository;

    @Autowired(required = false)
    private AppUserRepository appUserRepository;

    public List<Submission> getAllSubmissions() {
        List<Submission> all = submissionRepository.findAll();
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isEmpty() || AuthContextUtils.isAdmin()) {
            return all;
        }
        LmsUserDetails user = Objects.requireNonNull(currentUserOpt.get());
        if (AuthContextUtils.isStudent() && studentAccessResolver != null) {
            Set<String> ownIds = studentAccessResolver.resolveOwnStudentIds(user);
            List<Submission> own = new ArrayList<>();
            for (Submission s : all) {
                if (ownIds.contains(s.getStudentId())) {
                    own.add(s);
                }
            }
            return own;
        }
        if (AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            Set<String> trainerStudents = studentAccessResolver.resolveTrainerBatchStudentIds(user);
            List<Submission> scoped = new ArrayList<>();
            for (Submission s : all) {
                if (canTrainerAccessSubmission(s, user, trainerStudents)) {
                    scoped.add(s);
                }
            }
            return scoped;
        }
        return List.of();
    }

    public Optional<Submission> getSubmissionById(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        Optional<Submission> found = submissionRepository.findById(id);
        found.ifPresent(this::verifyCanViewSubmission);
        return found;
    }

    public List<Submission> getStudentSubmissions(String requestedStudentId) {
        String effectiveId = studentAccessResolver != null
                ? studentAccessResolver.resolveEffectiveStudentId(requestedStudentId)
                : requestedStudentId;
        if (effectiveId == null || effectiveId.isBlank()) {
            return List.of();
        }
        return submissionRepository.findByStudentId(effectiveId);
    }

    @Transactional
    public Optional<Submission> gradeSubmission(@NonNull String id, @Nullable Submission gradeData) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        if (gradeData == null) {
            throw new BadRequestException("Grade payload is required");
        }
        Submission submission = submissionRepository.findById(id).orElse(null);
        if (submission == null) {
            return Optional.empty();
        }
        verifyTrainerCanEvaluateSubmission(submission);

        String defaultEvaluator = AuthContextUtils.getCurrentUserName().orElse("Instructor");
        submission.setStatus("Graded");
        submission.setScore(gradeData.getScore());
        submission.setFeedback(gradeData.getFeedback() != null ? gradeData.getFeedback() : "");
        submission.setPrivateNotes(gradeData.getPrivateNotes() != null ? gradeData.getPrivateNotes() : "");
        submission.setEvaluator(gradeData.getEvaluator() != null && !gradeData.getEvaluator().trim().isEmpty()
                ? gradeData.getEvaluator().trim()
                : defaultEvaluator);
        submission.setEvaluatedDate(LocalDate.now().format(DISPLAY_DATE_FORMATTER));

        return Optional.of(submissionRepository.save(submission));
    }

    @Transactional
    public Optional<Submission> rejectSubmission(@NonNull String id, @Nullable Submission gradeData) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        if (gradeData == null) {
            throw new BadRequestException("Rejection payload is required");
        }
        Submission submission = submissionRepository.findById(id).orElse(null);
        if (submission == null) {
            return Optional.empty();
        }
        verifyTrainerCanEvaluateSubmission(submission);

        String defaultEvaluator = AuthContextUtils.getCurrentUserName().orElse("Instructor");
        submission.setStatus("Rejected");
        submission.setScore(0);
        submission.setFeedback(gradeData.getFeedback() != null ? "[REJECTED] " + gradeData.getFeedback() : "[REJECTED]");
        submission.setPrivateNotes(gradeData.getPrivateNotes() != null ? gradeData.getPrivateNotes() : "");
        submission.setEvaluator(gradeData.getEvaluator() != null && !gradeData.getEvaluator().trim().isEmpty()
                ? gradeData.getEvaluator().trim()
                : defaultEvaluator);
        submission.setEvaluatedDate(LocalDate.now().format(DISPLAY_DATE_FORMATTER));

        Submission saved = submissionRepository.save(submission);

        String assignmentId = submission.getAssignmentId();
        if (assignmentId != null && !assignmentId.isBlank()) {
            Assignment assignment = assignmentRepository.findById(assignmentId).orElse(null);
            if (assignment != null && "Active".equalsIgnoreCase(assignment.getStatus())) {
                boolean remainingPending = submissionRepository.existsByAssignmentIdAndStatusIgnoreCaseAndIdNot(
                        assignmentId, "Submitted", id);
                if (!remainingPending) {
                    assignment.setStatus("Completed");
                    assignmentRepository.save(assignment);
                }
            }
        }

        return Optional.of(saved);
    }

    @Transactional
    public Submission submitAssignment(@NonNull String requestedStudentId, @Nullable Submission submissionData) {
        if (requestedStudentId == null || requestedStudentId.isBlank()) {
            throw new BadRequestException("Student ID is required");
        }
        String effectiveStudentId = studentAccessResolver != null
                ? studentAccessResolver.resolveEffectiveStudentId(requestedStudentId)
                : requestedStudentId;
        if (effectiveStudentId == null || effectiveStudentId.isBlank()) {
            throw new BadRequestException("Unable to resolve learner account");
        }
        if (submissionData == null) {
            throw new BadRequestException("Submission payload is required");
        }
        String assignmentId = submissionData.getAssignmentId();

        Assignment assignment = (assignmentId != null && !assignmentId.isBlank())
                ? assignmentRepository.findById(assignmentId).orElse(null)
                : null;
        if (assignment != null && assignmentService != null && AuthContextUtils.isStudent()) {
            assignmentService.getAssignmentById(Objects.requireNonNull(assignment.getId()));
        }

        Submission existingSubmission = submissionRepository
                .findByStudentIdAndAssignmentId(effectiveStudentId, assignmentId)
                .orElse(null);
        if (existingSubmission != null) {
            submissionRepository.delete(existingSubmission);
        }

        String studentName = AuthContextUtils.getCurrentUserName().orElse("");
        String batchLabel = "";
        Optional<Student> studentOpt = studentRepository.findById(effectiveStudentId);
        if (studentOpt.isPresent()) {
            Student st = studentOpt.get();
            if (st.getName() != null && !st.getName().isBlank()) {
                studentName = st.getName();
            }
            if (st.getBatch() != null && !st.getBatch().isBlank() && !"Unassigned".equalsIgnoreCase(st.getBatch())) {
                batchLabel = st.getBatch();
            }
        } else if (appUserRepository != null) {
            Optional<AppUser> appUserOpt = appUserRepository.findById(effectiveStudentId);
            if (appUserOpt.isPresent() && appUserOpt.get().getName() != null) {
                studentName = appUserOpt.get().getName();
            }
        }

        if (batchLabel.isBlank() && batchRepository != null) {
            List<Object[]> summaries = batchRepository.findBatchSummariesByStudentIdIn(List.of(effectiveStudentId));
            if (!summaries.isEmpty() && summaries.get(0)[2] != null) {
                batchLabel = summaries.get(0)[2].toString();
            }
        }

        Submission submission = new Submission();
        submission.setId("sub_" + System.currentTimeMillis());
        submission.setAssignmentId(assignmentId);
        submission.setAssignmentTitle(assignment != null ? assignment.getTitle() : submissionData.getAssignmentTitle());
        submission.setStudentId(effectiveStudentId);
        submission.setStudentName(studentName.isBlank() ? effectiveStudentId : studentName);
        submission.setStudentAvatar("");
        submission.setBatch(batchLabel);
        submission.setSubmittedAt("Just now");
        submission.setSubmittedDateRaw(Instant.now().toString());

        String resolvedStatus = "Submitted";
        if (assignment != null) {
            submission.setAssignment(assignment);
            try {
                if (assignment.getDueDate() != null && !assignment.getDueDate().isEmpty()) {
                    String dueDateString = assignment.getDueDate();
                    LocalDateTime dueDateTime;
                    if (dueDateString.contains("T")) {
                        dueDateTime = Instant.parse(dueDateString)
                                .atZone(ZoneId.systemDefault())
                                .toLocalDateTime();
                    } else {
                        LocalDate dueDate = LocalDate.parse(dueDateString, DISPLAY_DATE_FORMATTER);
                        dueDateTime = dueDate.atTime(23, 59);
                    }
                    if (LocalDateTime.now().isAfter(dueDateTime)) {
                        resolvedStatus = "Late Submitted";
                    }
                }
            } catch (Exception e) {
                log.warn("Unable to parse due date '{}' for assignment {}: {}", assignment.getDueDate(), assignmentId, e.getMessage());
            }
        }

        submission.setStatus(resolvedStatus);
        submission.setAttempt(submissionData.getAttempt() != null ? submissionData.getAttempt() : 1);

        List<SubmissionFile> files = submissionData.getFiles();
        if (files != null) {
            for (SubmissionFile file : files) {
                file.setSubmission(submission);
            }
            submission.setFiles(files);
        }

        submission.setStudentNote(submissionData.getStudentNote() != null ? submissionData.getStudentNote() : "");
        submission.setScore(null);
        submission.setFeedback("");
        submission.setPrivateNotes("");
        submission.setEvaluator("");
        submission.setEvaluatedDate("");

        return submissionRepository.save(submission);
    }

    public Map<String, Object> getGradebookStats() {
        List<Submission> scoped = getAllSubmissions();
        long total = scoped.size();
        long pending = 0;
        long gradedCount = 0;
        long scoreSum = 0;

        for (Submission sub : scoped) {
            String status = sub.getStatus();
            if ("Submitted".equalsIgnoreCase(status) || "Pending".equalsIgnoreCase(status)) {
                pending++;
            } else if ("Graded".equalsIgnoreCase(status) && sub.getScore() != null) {
                gradedCount++;
                scoreSum += sub.getScore();
            }
        }

        String average = gradedCount > 0 ? Math.round((double) scoreSum / gradedCount) + "%" : "N/A";
        Map<String, Object> stats = new HashMap<>();
        stats.put("total", total);
        stats.put("pending", pending);
        stats.put("average", average);
        return stats;
    }

    private void verifyCanViewSubmission(Submission submission) {
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isEmpty() || AuthContextUtils.isAdmin()) {
            return;
        }
        LmsUserDetails user = Objects.requireNonNull(currentUserOpt.get());
        if (AuthContextUtils.isStudent() && studentAccessResolver != null) {
            Set<String> ownIds = studentAccessResolver.resolveOwnStudentIds(user);
            if (!ownIds.contains(submission.getStudentId())) {
                throw new AccessDeniedException("Students can only view their own submissions");
            }
            return;
        }
        if (AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            Set<String> trainerStudents = studentAccessResolver.resolveTrainerBatchStudentIds(user);
            if (!canTrainerAccessSubmission(submission, user, trainerStudents)) {
                throw new AccessDeniedException("Trainers can only access submissions for their assigned batches");
            }
        }
    }

    private void verifyTrainerCanEvaluateSubmission(Submission submission) {
        if (!AuthContextUtils.isTrainer() || studentAccessResolver == null) {
            return;
        }
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isEmpty()) {
            return;
        }
        LmsUserDetails user = Objects.requireNonNull(currentUserOpt.get());
        Set<String> trainerStudents = studentAccessResolver.resolveTrainerBatchStudentIds(user);
        if (!canTrainerAccessSubmission(submission, user, trainerStudents)) {
            throw new AccessDeniedException("Trainers can only grade or reject submissions for their assigned batches");
        }
    }

    private boolean canTrainerAccessSubmission(
            Submission submission,
            LmsUserDetails trainerUser,
            Set<String> trainerStudentIds) {
        String sid = submission.getStudentId();
        boolean studentAllowed = sid == null || sid.isBlank() || trainerStudentIds.contains(sid);
        if (!studentAllowed) {
            return false;
        }
        Assignment assignment = submission.getAssignment();
        if (assignment == null && submission.getAssignmentId() != null && !submission.getAssignmentId().isBlank()) {
            assignment = assignmentRepository.findById(submission.getAssignmentId()).orElse(null);
        }
        if (assignment != null && assignmentService != null) {
            return assignmentService.isAssignmentAccessibleToTrainer(assignment, trainerUser);
        }
        return sid != null && trainerStudentIds.contains(sid);
    }
}
