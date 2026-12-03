package com.lms.backend.progress;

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
        name = "lesson_progress",
        uniqueConstraints = @UniqueConstraint(name = "uk_progress_learner_submodule", columnNames = {"learner_id", "sub_module_id"}),
        indexes = {
                @Index(name = "idx_progress_learner_course", columnList = "learner_id, course_id"),
                @Index(name = "idx_progress_course_id", columnList = "course_id")
        }
)
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LessonProgress {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "learner_id", nullable = false, length = 100)
    private String learnerId;

    @Column(name = "course_id", nullable = false)
    private Long courseId;

    @Column(name = "sub_module_id", nullable = false)
    private Long subModuleId;

    @Builder.Default
    @Column(nullable = false, columnDefinition = "boolean default false not null")
    private boolean completed = false;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @Column(name = "last_accessed_at", nullable = false)
    private LocalDateTime lastAccessedAt;

    @PrePersist
    protected void onCreate() {
        if (this.lastAccessedAt == null) {
            this.lastAccessedAt = LocalDateTime.now();
        }
    }
}
