package com.lms.backend.notification;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;

@Repository
public interface NotificationRepository extends JpaRepository<Notification, String> {

    @NonNull
    Page<Notification> findByRecipientRoleAndRecipientId(
            String role,
            String userId,
            @NonNull Pageable pageable);

    @NonNull
    Page<Notification> findByRecipientRoleAndRecipientIdAndCategory(
            String role,
            String userId,
            String category,
            @NonNull Pageable pageable);

    long countByRecipientRoleAndRecipientIdAndIsRead(
            String role,
            String userId,
            boolean isRead);

    boolean existsByRecipientRoleAndRecipientIdAndTitleAndDescriptionAndTargetTypeAndTargetIdAndIsReadFalse(
            String role,
            String recipientId,
            String title,
            @Nullable String description,
            @Nullable String targetType,
            @Nullable String targetId);

    boolean existsByRecipientRoleAndRecipientIdAndTitleAndTargetTypeAndTargetIdAndCreatedAtAfter(
            String role,
            String recipientId,
            String title,
            @Nullable String targetType,
            @Nullable String targetId,
            LocalDateTime createdAfter);

    @NonNull
    @Query("""
            SELECT DISTINCT n.recipientId FROM Notification n
            WHERE n.recipientRole = :role
              AND n.recipientId IN :recipientIds
              AND n.title = :title
              AND COALESCE(n.targetType, '') = :targetType
              AND COALESCE(n.targetId, '') = :targetId
              AND (
                    (n.isRead = false AND COALESCE(n.description, '') = :description)
                    OR n.createdAt > :recentAfter
                  )
            """)
    java.util.List<String> findExistingDuplicateRecipientIds(
            @Param("role") @NonNull String role,
            @Param("recipientIds") @NonNull Collection<String> recipientIds,
            @Param("title") @NonNull String title,
            @Param("description") @NonNull String description,
            @Param("targetType") @NonNull String targetType,
            @Param("targetId") @NonNull String targetId,
            @Param("recentAfter") LocalDateTime recentAfter);

    @Modifying
    @Query("UPDATE Notification n SET n.isRead = true WHERE n.recipientRole = :role AND n.recipientId = :userId")
    void markAllAsRead(@Param("role") String role, @Param("userId") String userId);

    @Modifying
    @Query("DELETE FROM Notification n WHERE LOWER(TRIM(n.recipientRole)) = LOWER(TRIM(:role))")
    int deleteByRecipientRoleIgnoreCase(@Param("role") String role);

    @Modifying
    @Query("DELETE FROM Notification n WHERE LOWER(TRIM(n.recipientRole)) = LOWER(TRIM(:role)) AND n.recipientId IN :recipientIds")
    int deleteByRecipientRoleIgnoreCaseAndRecipientIdIn(
            @Param("role") @NonNull String role,
            @Param("recipientIds") @NonNull Collection<String> recipientIds);
}
