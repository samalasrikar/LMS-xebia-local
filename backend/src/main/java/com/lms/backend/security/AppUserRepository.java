package com.lms.backend.security;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface AppUserRepository extends JpaRepository<AppUser, String> {
    Optional<AppUser> findByEmailIgnoreCase(String email);
    Optional<AppUser> findFirstByNameIgnoreCase(String name);
    boolean existsByEmailIgnoreCase(String email);
    List<AppUser> findByRoleIgnoreCase(String role);

    @Query("SELECT u.id, u.email FROM AppUser u WHERE LOWER(u.role) = LOWER(:role)")
    List<Object[]> findIdAndEmailByRoleIgnoreCase(@Param("role") String role);
}
