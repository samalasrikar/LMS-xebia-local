package com.lms.backend.batch;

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
        name = "batch_courses",
        uniqueConstraints = @UniqueConstraint(name = "uk_batch_course", columnNames = {"batch_id", "course_id"}),
        indexes = {
                @Index(name = "idx_batch_courses_batch_id", columnList = "batch_id"),
                @Index(name = "idx_batch_courses_course_id", columnList = "course_id")
        }
)
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BatchCourse {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "batch_id", nullable = false, length = 100)
    private String batchId;

    @Column(name = "course_id", nullable = false)
    private Long courseId;

    @Column(name = "assigned_at", nullable = false, updatable = false)
    private LocalDateTime assignedAt;

    @PrePersist
    protected void onCreate() {
        if (this.assignedAt == null) {
            this.assignedAt = LocalDateTime.now();
        }
    }
}
