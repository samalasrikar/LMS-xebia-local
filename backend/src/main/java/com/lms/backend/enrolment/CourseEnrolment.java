package com.lms.backend.enrolment;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "course_enrolments",
        uniqueConstraints = @UniqueConstraint(name = "uk_enrolment_learner_course", columnNames = {"learner_id", "course_id"}),
        indexes = {
                @Index(name = "idx_enrolment_learner_active", columnList = "learner_id, active"),
                @Index(name = "idx_enrolment_course_active", columnList = "course_id, active")
        }
)
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CourseEnrolment {

    public static final String STATUS_NOT_STARTED = "NOT_STARTED";
    public static final String STATUS_IN_PROGRESS = "IN_PROGRESS";
    public static final String STATUS_COMPLETED = "COMPLETED";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "learner_id", nullable = false, length = 100)
    private String learnerId;

    @Column(name = "course_id", nullable = false)
    private Long courseId;

    @Builder.Default
    @Column(name = "direct_assigned", nullable = false, columnDefinition = "boolean default false not null")
    private boolean directAssigned = false;

    @Builder.Default
    @Column(name = "active", nullable = false, columnDefinition = "boolean default true not null")
    private boolean active = true;

    @Builder.Default
    @Column(name = "status", nullable = false, length = 30)
    private String status = STATUS_NOT_STARTED;

    @Builder.Default
    @Column(name = "progress_percent", nullable = false, columnDefinition = "integer default 0 not null")
    private int progressPercent = 0;

    @Column(name = "enrolled_at", nullable = false, updatable = false)
    private LocalDateTime enrolledAt;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @Column(name = "last_accessed_at")
    private LocalDateTime lastAccessedAt;

    @Column(name = "last_sub_module_id")
    private Long lastSubModuleId;

    @PrePersist
    protected void onCreate() {
        if (this.enrolledAt == null) {
            this.enrolledAt = LocalDateTime.now();
        }
        if (this.status == null || this.status.isBlank()) {
            this.status = STATUS_NOT_STARTED;
        }
    }
}
