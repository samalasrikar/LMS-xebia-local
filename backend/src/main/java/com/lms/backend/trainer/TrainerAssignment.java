package com.lms.backend.trainer;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.lang.Nullable;

import java.time.LocalDateTime;

/**
 * Authoritative normalized teaching assignment mapping an explicit
 * {@code (trainer_id, batch_id, course_id)} tuple.
 *
 * <p>Direct course teaching without a batch is disallowed, and assigning a trainer to one course in
 * a batch never implies access to other courses in that batch.
 */
@Entity
@Table(
        name = "trainer_assignments",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_trainer_batch_course",
                columnNames = {"trainer_id", "batch_id", "course_id"}
        ),
        indexes = {
                @Index(name = "idx_trainer_assign_trainer_active", columnList = "trainer_id, active"),
                @Index(name = "idx_trainer_assign_batch_active", columnList = "batch_id, active"),
                @Index(name = "idx_trainer_assign_batch_course_active", columnList = "batch_id, course_id, active"),
                @Index(name = "idx_trainer_assign_course_active", columnList = "course_id, active")
        }
)
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TrainerAssignment {

    public static final String STATUS_ACTIVE = "ACTIVE";
    public static final String STATUS_INACTIVE = "INACTIVE";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "trainer_id", nullable = false, length = 100)
    private String trainerId;

    @Column(name = "batch_id", nullable = false, length = 100)
    private String batchId;

    @Column(name = "course_id", nullable = false)
    private Long courseId;

    @Builder.Default
    @Column(name = "status", nullable = false, length = 30)
    private String status = STATUS_ACTIVE;

    @Builder.Default
    @Column(name = "active", nullable = false, columnDefinition = "boolean default true not null")
    private boolean active = true;

    @Nullable
    @Column(name = "assigned_by", length = 150)
    private String assignedBy;

    @Column(name = "assigned_at", nullable = false, updatable = false)
    private LocalDateTime assignedAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        if (this.assignedAt == null) {
            this.assignedAt = now;
        }
        this.updatedAt = now;
        this.status = this.active ? STATUS_ACTIVE : STATUS_INACTIVE;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
        this.status = this.active ? STATUS_ACTIVE : STATUS_INACTIVE;
    }
}
