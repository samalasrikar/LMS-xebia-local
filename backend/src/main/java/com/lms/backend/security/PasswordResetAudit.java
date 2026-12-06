package com.lms.backend.security;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "password_reset_audits",
        indexes = {
                @Index(name = "idx_pwd_reset_target_created", columnList = "target_user_id, created_at")
        }
)
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PasswordResetAudit {

    @Id
    private String id;

    @Column(name = "target_user_id", nullable = false, length = 100)
    private String targetUserId;

    @Column(name = "target_email", nullable = false, length = 150)
    private String targetEmail;

    @Column(name = "performed_by_user_id", length = 100)
    private String performedByUserId;

    @Column(name = "performed_by_email", length = 150)
    private String performedByEmail;

    @Column(nullable = false, length = 60)
    private String action;

    @Column(length = 255)
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = LocalDateTime.now();
        }
    }
}
