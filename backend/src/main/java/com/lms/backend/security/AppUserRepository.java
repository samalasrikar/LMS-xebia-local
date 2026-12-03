package com.lms.backend.security;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface AppUserRepository extends JpaRepository<AppUser, String> {
    Optional<AppUser> findByEmailIgnoreCase(String email);
    Optional<AppUser> findFirstByPhoneNumber(String phoneNumber);
    Optional<AppUser> findFirstByNameIgnoreCase(String name);
    boolean existsByEmailIgnoreCase(String email);
    List<AppUser> findByRoleIgnoreCase(String role);

    @Query("SELECT u.id, u.email FROM AppUser u WHERE LOWER(u.role) = LOWER(:role)")
    List<Object[]> findIdAndEmailByRoleIgnoreCase(@Param("role") String role);

    List<AppUser> findByIdIn(java.util.Collection<String> ids);

    List<AppUser> findByEmailIgnoreCaseIn(java.util.Collection<String> emails);

    @Modifying
    @Query("UPDATE AppUser u SET u.active = false, u.tokenVersion = u.tokenVersion + 1 WHERE UPPER(TRIM(u.role)) = 'MANAGER' AND u.active = true")
    int deactivateLegacyManagers();
}
