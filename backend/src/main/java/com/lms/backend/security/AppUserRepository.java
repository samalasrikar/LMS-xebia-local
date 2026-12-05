package com.lms.backend.security;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface AppUserRepository extends JpaRepository<AppUser, String> {
    @NonNull
    Optional<AppUser> findByEmailIgnoreCase(String email);
    @NonNull
    Optional<AppUser> findFirstByPhoneNumber(@NonNull String phoneNumber);
    @NonNull
    Optional<AppUser> findFirstByNameIgnoreCase(@NonNull String name);
    boolean existsByEmailIgnoreCase(@NonNull String email);
    @NonNull
    List<AppUser> findByRoleIgnoreCase(@NonNull String role);

    @NonNull
    @Query("SELECT u.id, u.email FROM AppUser u WHERE LOWER(u.role) = LOWER(:role)")
    List<Object[]> findIdAndEmailByRoleIgnoreCase(@Param("role") @NonNull String role);

    @NonNull
    List<AppUser> findByIdIn(@NonNull Collection<String> ids);

    @NonNull
    List<AppUser> findByEmailIgnoreCaseIn(@NonNull Collection<String> emails);

    @Modifying
    @Query("UPDATE AppUser u SET u.active = false, u.tokenVersion = u.tokenVersion + 1 WHERE UPPER(TRIM(u.role)) = 'MANAGER' AND u.active = true")
    int deactivateLegacyManagers();
}
