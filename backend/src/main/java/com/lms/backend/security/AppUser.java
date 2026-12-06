package com.lms.backend.security;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.Locale;

@Entity
@Table(
        name = "users",
        indexes = {
                @Index(name = "idx_users_role_active", columnList = "role, active"),
                @Index(name = "idx_users_phone_number", columnList = "phone_number")
        }
)
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AppUser {

    @Id
    private String id;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false, unique = true, length = 150)
    private String email;

    @Column(nullable = false)
    private String password;

    @Column(nullable = false, length = 30)
    private String role;

    @Column(length = 100)
    private String department;

    @Column(name = "phone_number", length = 20)
    private String phoneNumber;

    @Builder.Default
    @Column(nullable = false)
    private boolean active = true;

    @Builder.Default
    @Column(name = "must_change_password", nullable = false, columnDefinition = "boolean default false not null")
    private boolean mustChangePassword = false;

    @Builder.Default
    @Column(name = "can_edit_course_content", nullable = false, columnDefinition = "boolean default false not null")
    private boolean canEditCourseContent = false;

    @Column(name = "temp_password_expires_at")
    private LocalDateTime tempPasswordExpiresAt;

    @Builder.Default
    @Column(name = "token_version", nullable = false, columnDefinition = "integer default 0 not null")
    private int tokenVersion = 0;

    @Column(name = "password_changed_at")
    private LocalDateTime passwordChangedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = LocalDateTime.now();
        }
        normalizeIdentityFields();
    }

    @PreUpdate
    protected void onUpdate() {
        normalizeIdentityFields();
    }

    private void normalizeIdentityFields() {
        if (this.email != null) {
            this.email = this.email.trim().toLowerCase(Locale.ROOT);
        }
        if (this.name != null) {
            this.name = this.name.trim();
        }
        if (this.role != null) {
            this.role = this.role.trim().toUpperCase(Locale.ROOT);
        }
        if (this.phoneNumber != null) {
            String trimmedPhone = this.phoneNumber.trim();
            this.phoneNumber = trimmedPhone.isEmpty() ? null : trimmedPhone;
        }
    }
}
