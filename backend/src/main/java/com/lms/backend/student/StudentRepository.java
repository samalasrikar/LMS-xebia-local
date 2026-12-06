package com.lms.backend.student;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Repository;

@Repository
public interface StudentRepository extends JpaRepository<Student, String>, JpaSpecificationExecutor<Student> {
    @NonNull
    Optional<Student> findByEmail(@NonNull String email);
    @NonNull
    Optional<Student> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(@NonNull String email);
    @NonNull
    List<Student> findByBatch(@NonNull String batch);
    long countByStatus(@NonNull String status);

    @NonNull
    @Query("SELECT s FROM Student s WHERE (:id IS NOT NULL AND LOWER(TRIM(s.id)) = LOWER(TRIM(:id))) OR (:email IS NOT NULL AND s.email IS NOT NULL AND LOWER(TRIM(s.email)) = LOWER(TRIM(:email))) OR (:name IS NOT NULL AND s.name IS NOT NULL AND LOWER(TRIM(s.name)) = LOWER(TRIM(:name)))")
    List<Student> findFirstMatchingByIdentifier(
            @Param("id") @Nullable String id,
            @Param("email") @Nullable String email,
            @Param("name") @Nullable String name);

    @NonNull
    @Query("SELECT s.id, s.email FROM Student s")
    List<Object[]> findAllIdAndEmail();

    @NonNull
    @Query("SELECT s.id, s.name, s.batch FROM Student s")
    List<Object[]> findAllIdNameAndBatch();

    @NonNull
    @Query("SELECT LOWER(TRIM(s.course)), s.id FROM Student s WHERE s.course IS NOT NULL AND LOWER(TRIM(s.course)) IN :normalizedCourses")
    List<Object[]> findStudentIdsByNormalizedCourseIn(@Param("normalizedCourses") @NonNull Collection<String> normalizedCourses);

    @NonNull
    @Query("""
            SELECT COUNT(s),
                   COALESCE(SUM(CASE WHEN LOWER(s.status) = 'active' THEN 1 ELSE 0 END), 0),
                   COALESCE(SUM(CASE WHEN LOWER(s.status) = 'completed' THEN 1 ELSE 0 END), 0)
            FROM Student s
            """)
    List<Object[]> findStudentStatusAggregates();

    @Query("""
            SELECT COUNT(DISTINCT s.id)
            FROM Student s, com.lms.backend.security.AppUser u
            WHERE (u.id = s.id OR (s.email IS NOT NULL AND u.email IS NOT NULL AND LOWER(TRIM(u.email)) = LOWER(TRIM(s.email))))
              AND u.mustChangePassword = true
              AND (u.tempPasswordExpiresAt IS NULL OR u.tempPasswordExpiresAt > :now)
            """)
    long countStudentsWithPendingFirstLogin(@Param("now") LocalDateTime now);

    @Query("SELECT COUNT(DISTINCT s.id) FROM Student s WHERE EXISTS (SELECT 1 FROM com.lms.backend.batch.Batch b JOIN b.studentIds sid WHERE sid = s.id)")
    long countDistinctStudentsInBatches();
}
