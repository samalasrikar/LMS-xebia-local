package com.lms.backend.assignment;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.lms.backend.submission.Submission;
import org.hibernate.annotations.BatchSize;

import jakarta.persistence.*;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

@Entity
@Table(
        name = "assignments",
        indexes = {
                @Index(name = "idx_assignments_status", columnList = "status"),
                @Index(name = "idx_assignments_course_id", columnList = "course_id"),
                @Index(name = "idx_assignments_batch_id", columnList = "batch_id")
        }
)
public class Assignment {

    @Id
    private String id;

    private String title;

    private String course;

    @Column(name = "course_id")
    private String courseId;

    private String batch;

    @Column(name = "batch_id")
    private String batchId;

    private String scope;

    @Column(name = "due_date")
    private String dueDate;

    @Column(name = "allow_late")
    private Boolean allowLate;

    private String status;

    @Column(name = "max_marks")
    private Integer maxMarks;

    private String weightage;

    @Column(name = "attempts_allowed")
    private String attemptsAllowed;

    @Column(length = 2000)
    private String description;

    @Column(length = 2000)
    private String instructions;

    @ElementCollection(fetch = FetchType.LAZY)
    @BatchSize(size = 25)
    @CollectionTable(
            name = "assignments_attachments",
            joinColumns = @JoinColumn(name = "assignment_id")
    )
    private List<AssignmentAttachment> attachments =
            new ArrayList<>();

    @JsonIgnore
    @OneToMany(
            mappedBy = "assignment",
            cascade = CascadeType.ALL,
            orphanRemoval = true,
            fetch = FetchType.LAZY
    )
    private List<Submission> submissions =
            new ArrayList<>();

    @JsonIgnore
    @Column(name = "submission_formats")
    private String submissionFormats;

    @Transient
    private String displayStatus;

    @Transient
    private Integer score;

    @Transient
    private String submissionId;

    @Transient
    private String batchDisplay;

    @Transient
    private Integer targetStudentCount;

    @Transient
    private String submissionStatus;

    @Transient
    private String rejectionReason;

    @Transient
    private String feedback;

    @Transient
    private String evaluator;

    @Transient
    private String evaluatedDate;

    @Transient
    private String evaluatedAt;

    @Transient
    private Integer attemptsUsed;

    @Transient
    private Integer maxAttempts;

    @Transient
    private Boolean canResubmit;

    @Transient
    private String resubmitBlockedReason;

    public Assignment() {}

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getCourse() {
        return course;
    }

    public void setCourse(String course) {
        this.course = course;
    }

    public String getCourseId() {
        return courseId;
    }

    public void setCourseId(String courseId) {
        this.courseId = courseId;
    }

    public String getBatch() {
        return batch;
    }

    public void setBatch(String batch) {
        this.batch = batch;
    }

    public String getBatchId() {
        return batchId;
    }

    public void setBatchId(String batchId) {
        this.batchId = batchId;
    }

    public String getScope() {
        return scope;
    }

    public void setScope(String scope) {
        this.scope = scope;
    }

    public String getDueDate() {
        return dueDate;
    }

    public void setDueDate(String dueDate) {
        this.dueDate = dueDate;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public Integer getMaxMarks() {
        return maxMarks;
    }

    public void setMaxMarks(Integer maxMarks) {
        this.maxMarks = maxMarks;
    }

    public String getWeightage() {
        return weightage;
    }

    public void setWeightage(String weightage) {
        this.weightage = weightage;
    }

    public String getAttemptsAllowed() {
        return attemptsAllowed;
    }

    public void setAttemptsAllowed(String attemptsAllowed) {
        this.attemptsAllowed = attemptsAllowed;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getInstructions() {
        return instructions;
    }

    public void setInstructions(String instructions) {
        this.instructions = instructions;
    }

    public List<AssignmentAttachment> getAttachments() {
        return attachments;
    }

    public void setAttachments(
            List<AssignmentAttachment> attachments
    ) {
        this.attachments = attachments;
    }

    public List<Submission> getSubmissions() {
        return submissions;
    }

    public void setSubmissions(
            List<Submission> submissions
    ) {
        this.submissions = submissions;
    }

    public List<String> getSubmissionFormats() {

        if (submissionFormats == null ||
                submissionFormats.trim().isEmpty()) {

            return Collections.emptyList();
        }

        return Arrays.asList(
                submissionFormats.split(",")
        );
    }

    public void setSubmissionFormats(
            List<String> formats
    ) {

        if (formats == null || formats.isEmpty()) {

            this.submissionFormats = "";

        } else {

            this.submissionFormats =
                    String.join(",", formats);
        }
    }
    public String getDisplayStatus() {
        return displayStatus;
    }

    public void setDisplayStatus(String displayStatus) {
        this.displayStatus = displayStatus;
    }

    public Integer getScore() {
        return score;
    }

    public void setScore(Integer score) {
        this.score = score;
    }

    public String getSubmissionId() {
        return submissionId;
    }

    public void setSubmissionId(String submissionId) {
        this.submissionId = submissionId;
    }

    public String getBatchDisplay() {
        return batchDisplay;
    }

    public void setBatchDisplay(String batchDisplay) {
        this.batchDisplay = batchDisplay;
    }

    public Integer getTargetStudentCount() {
        return targetStudentCount;
    }

    public void setTargetStudentCount(Integer targetStudentCount) {
        this.targetStudentCount = targetStudentCount;
    }

    public String getSubmissionStatus() {
        return submissionStatus;
    }

    public void setSubmissionStatus(String submissionStatus) {
        this.submissionStatus = submissionStatus;
    }

    public String getRejectionReason() {
        return rejectionReason;
    }

    public void setRejectionReason(String rejectionReason) {
        this.rejectionReason = rejectionReason;
    }

    public String getFeedback() {
        return feedback;
    }

    public void setFeedback(String feedback) {
        this.feedback = feedback;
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

    public String getEvaluatedAt() {
        return evaluatedAt;
    }

    public void setEvaluatedAt(String evaluatedAt) {
        this.evaluatedAt = evaluatedAt;
    }

    public Integer getAttemptsUsed() {
        return attemptsUsed;
    }

    public void setAttemptsUsed(Integer attemptsUsed) {
        this.attemptsUsed = attemptsUsed;
    }

    public Integer getMaxAttempts() {
        return maxAttempts;
    }

    public void setMaxAttempts(Integer maxAttempts) {
        this.maxAttempts = maxAttempts;
    }

    public Boolean getCanResubmit() {
        return canResubmit;
    }

    public void setCanResubmit(Boolean canResubmit) {
        this.canResubmit = canResubmit;
    }

    public String getResubmitBlockedReason() {
        return resubmitBlockedReason;
    }

    public void setResubmitBlockedReason(String resubmitBlockedReason) {
        this.resubmitBlockedReason = resubmitBlockedReason;
    }

    public Boolean getAllowLate() {
        return allowLate;
    }

    public void setAllowLate(Boolean allowLate) {
        this.allowLate = allowLate;
    }
}
