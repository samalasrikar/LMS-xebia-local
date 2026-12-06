package com.lms.backend.submission;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.lms.backend.assignment.Assignment;
import org.hibernate.annotations.BatchSize;

import jakarta.persistence.*;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(
        name = "submissions",
        indexes = {
                @Index(name = "idx_submissions_student_assign_att", columnList = "student_id, assignment_id, attempt"),
                @Index(name = "idx_submissions_assign_status", columnList = "assignment_id, status"),
                @Index(name = "idx_submissions_status", columnList = "status")
        }
)
public class Submission {

    @Id
    private String id;

    @Column(
            name = "assignment_id",
            insertable = false,
            updatable = false
    )
    private String assignmentId;

    @Column(name = "assignment_title")
    private String assignmentTitle;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assignment_id")
    private Assignment assignment;

    @Column(name = "student_id")
    private String studentId;

    @Column(name = "student_name")
    private String studentName;

    @Column(name = "student_avatar")
    private String studentAvatar;

    private String batch;

    @Column(name = "submitted_at")
    private String submittedAt;

    @Column(name = "submitted_date_raw")
    private String submittedDateRaw;

    private String status;

    private Integer attempt;

    @Column(name = "student_note", length = 2000)
    private String studentNote;

    private Integer score;

    @Column(length = 2000)
    private String feedback;

    @Column(name = "private_notes", length = 2000)
    private String privateNotes;

    private String evaluator;

    @Column(name = "evaluated_date")
    private String evaluatedDate;

    @OneToMany(
            mappedBy = "submission",
            cascade = CascadeType.ALL,
            orphanRemoval = true,
            fetch = FetchType.LAZY
    )
    @BatchSize(size = 25)
    private List<SubmissionFile> files = new ArrayList<>();

    public Submission() {}

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getAssignmentId() {
        return assignmentId;
    }

    public void setAssignmentId(String assignmentId) {
        this.assignmentId = assignmentId;
    }

    public String getAssignmentTitle() {
        return assignmentTitle;
    }

    public void setAssignmentTitle(String assignmentTitle) {
        this.assignmentTitle = assignmentTitle;
    }

    public Assignment getAssignment() {
        return assignment;
    }

    public void setAssignment(Assignment assignment) {
        this.assignment = assignment;
    }

    public String getStudentId() {
        return studentId;
    }

    public void setStudentId(String studentId) {
        this.studentId = studentId;
    }

    public String getStudentName() {
        return studentName;
    }

    public void setStudentName(String studentName) {
        this.studentName = studentName;
    }

    public String getStudentAvatar() {
        return studentAvatar;
    }

    public void setStudentAvatar(String studentAvatar) {
        this.studentAvatar = studentAvatar;
    }

    public String getBatch() {
        return batch;
    }

    public void setBatch(String batch) {
        this.batch = batch;
    }

    public String getSubmittedAt() {
        return submittedAt;
    }

    public void setSubmittedAt(String submittedAt) {
        this.submittedAt = submittedAt;
    }

    public String getSubmittedDateRaw() {
        return submittedDateRaw;
    }

    public void setSubmittedDateRaw(String submittedDateRaw) {
        this.submittedDateRaw = submittedDateRaw;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public Integer getAttempt() {
        return attempt;
    }

    public void setAttempt(Integer attempt) {
        this.attempt = attempt;
    }

    public String getStudentNote() {
        return studentNote;
    }

    public void setStudentNote(String studentNote) {
        this.studentNote = studentNote;
    }

    public Integer getScore() {
        return score;
    }

    public void setScore(Integer score) {
        this.score = score;
    }

    public String getFeedback() {
        return feedback;
    }

    public void setFeedback(String feedback) {
        this.feedback = feedback;
    }

    public String getPrivateNotes() {
        return privateNotes;
    }

    public void setPrivateNotes(String privateNotes) {
        this.privateNotes = privateNotes;
    }

    public String getEvaluator() {
        return evaluator;
    }

    public void setEvaluator(String evaluator) {
        this.evaluator = evaluator;
    }

    public String getEvaluatedDate() {
        return evaluatedDate;
    }

    public void setEvaluatedDate(String evaluatedDate) {
        this.evaluatedDate = evaluatedDate;
    }

    @Column(name = "evaluated_at", length = 80)
    private String evaluatedAt;

    @Column(name = "rejection_reason", length = 2000)
    private String rejectionReason;

    @Column(name = "evaluator_id", length = 100)
    private String evaluatorId;

    @Transient
    private List<AttemptHistoryItem> attemptHistory;

    public String getEvaluatedAt() {
        return evaluatedAt;
    }

    public void setEvaluatedAt(String evaluatedAt) {
        this.evaluatedAt = evaluatedAt;
    }

    public String getRejectionReason() {
        return rejectionReason;
    }

    public void setRejectionReason(String rejectionReason) {
        this.rejectionReason = rejectionReason;
    }

    public String getEvaluatorId() {
        return evaluatorId;
    }

    public void setEvaluatorId(String evaluatorId) {
        this.evaluatorId = evaluatorId;
    }

    public List<AttemptHistoryItem> getAttemptHistory() {
        return attemptHistory;
    }

    public void setAttemptHistory(List<AttemptHistoryItem> attemptHistory) {
        this.attemptHistory = attemptHistory;
    }

    public record AttemptFileItem(
            String id,
            String name,
            String size,
            String type
    ) {}

    public record AttemptHistoryItem(
            String id,
            Integer attempt,
            String status,
            String submittedAt,
            String submittedDateRaw,
            Integer score,
            String feedback,
            String rejectionReason,
            String evaluator,
            String evaluatedDate,
            String evaluatedAt,
            String studentNote,
            List<AttemptFileItem> files
    ) {}

    public List<SubmissionFile> getFiles() {
        return files;
    }

    public void setFiles(List<SubmissionFile> files) {
        this.files = files;
    }
}