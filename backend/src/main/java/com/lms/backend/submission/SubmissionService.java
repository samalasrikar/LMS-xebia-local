package com.lms.backend.submission;

import com.lms.backend.assignment.Assignment;
import com.lms.backend.assignment.AssignmentRepository;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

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

    public List<Submission> getAllSubmissions() {
        return submissionRepository.findAll();
    }

    public Optional<Submission> getSubmissionById(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        return submissionRepository.findById(id);
    }

    public List<Submission> getStudentSubmissions(String studentId) {
        return submissionRepository.findByStudentId(studentId);
    }

    @Transactional
    public Optional<Submission> gradeSubmission(@NonNull String id, @Nullable Submission gradeData) {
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

        submission.setStatus("Graded");
        submission.setScore(gradeData.getScore());
        submission.setFeedback(gradeData.getFeedback() != null ? gradeData.getFeedback() : "");
        submission.setPrivateNotes(gradeData.getPrivateNotes() != null ? gradeData.getPrivateNotes() : "");
        submission.setEvaluator(gradeData.getEvaluator() != null && !gradeData.getEvaluator().trim().isEmpty()
                ? gradeData.getEvaluator()
                : "Dr. Sarah Jenkins");
        submission.setEvaluatedDate(LocalDate.now().format(DISPLAY_DATE_FORMATTER));

        return Optional.of(submissionRepository.save(submission));
    }

    @Transactional
    public Optional<Submission> rejectSubmission(@NonNull String id, @Nullable Submission gradeData) {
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

        submission.setStatus("Rejected");
        submission.setScore(0);
        submission.setFeedback(gradeData.getFeedback() != null ? "[REJECTED] " + gradeData.getFeedback() : "[REJECTED]");
        submission.setPrivateNotes(gradeData.getPrivateNotes() != null ? gradeData.getPrivateNotes() : "");
        submission.setEvaluator(gradeData.getEvaluator() != null && !gradeData.getEvaluator().trim().isEmpty()
                ? gradeData.getEvaluator()
                : "Dr. Sarah Jenkins");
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
    public Submission submitAssignment(@NonNull String studentId, @Nullable Submission submissionData) {
        if (studentId == null || studentId.isBlank()) {
            throw new BadRequestException("Student ID is required");
        }
        if (submissionData == null) {
            throw new BadRequestException("Submission payload is required");
        }
        String assignmentId = submissionData.getAssignmentId();

        // Remove existing submission from the same student and assignment to simulate resubmission
        Submission existingSubmission = submissionRepository
                .findByStudentIdAndAssignmentId(studentId, assignmentId)
                .orElse(null);
        if (existingSubmission != null) {
            submissionRepository.delete(existingSubmission);
        }

        // Fetch student details from DB to enforce backend authority
        String studentName = "Jane Doe";
        String batch = "Batch 2023-A";
        Optional<Student> studentOpt = studentRepository.findById(studentId);
        if (studentOpt.isPresent()) {
            studentName = studentOpt.get().getName();
            batch = studentOpt.get().getBatch();
        }

        Submission submission = new Submission();
        submission.setId("sub_" + System.currentTimeMillis());
        submission.setAssignmentId(assignmentId);
        submission.setAssignmentTitle(submissionData.getAssignmentTitle());
        submission.setStudentId(studentId);
        submission.setStudentName(studentName);
        submission.setStudentAvatar("");
        submission.setBatch(batch);
        submission.setSubmittedAt("Just now");
        submission.setSubmittedDateRaw(Instant.now().toString());

        String resolvedStatus = "Submitted";
        Assignment assignment = (assignmentId != null && !assignmentId.isBlank())
                ? assignmentRepository.findById(assignmentId).orElse(null)
                : null;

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
        long total = submissionRepository.count();
        long pending = submissionRepository.countPendingSubmissions();
        Double avgScore = submissionRepository.findAverageGradedScore();
        String average = avgScore != null ? Math.round(avgScore) + "%" : "N/A";

        Map<String, Object> stats = new HashMap<>();
        stats.put("total", total);
        stats.put("pending", pending);
        stats.put("average", average);
        return stats;
    }
}
