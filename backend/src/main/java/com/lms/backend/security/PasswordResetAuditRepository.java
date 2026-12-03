package com.lms.backend.security;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PasswordResetAuditRepository extends JpaRepository<PasswordResetAudit, String> {
    List<PasswordResetAudit> findByTargetUserIdOrderByCreatedAtDesc(String targetUserId);
}
