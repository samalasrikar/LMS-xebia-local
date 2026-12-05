package com.lms.backend.security;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PasswordResetAuditRepository extends JpaRepository<PasswordResetAudit, String> {
    @NonNull
    List<PasswordResetAudit> findByTargetUserIdOrderByCreatedAtDesc(@NonNull String targetUserId);
}
