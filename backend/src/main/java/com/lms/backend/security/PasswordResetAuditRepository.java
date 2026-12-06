package com.lms.backend.security;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface PasswordResetAuditRepository extends JpaRepository<PasswordResetAudit, String> {
    @NonNull
    List<PasswordResetAudit> findByTargetUserIdOrderByCreatedAtDesc(@NonNull String targetUserId);

    @Modifying
    @Query("DELETE FROM PasswordResetAudit p WHERE p.targetUserId IN :targetUserIds")
    int deleteByTargetUserIdIn(@Param("targetUserIds") @NonNull Collection<String> targetUserIds);
}
