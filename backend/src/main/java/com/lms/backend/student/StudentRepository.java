package com.lms.backend.student;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface StudentRepository extends JpaRepository<Student, String>, JpaSpecificationExecutor<Student> {
    Optional<Student> findByEmail(String email);
    Optional<Student> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
    List<Student> findByBatch(String batch);
    long countByStatus(String status);

    @Query("SELECT s FROM Student s WHERE (:id IS NOT NULL AND LOWER(TRIM(s.id)) = LOWER(TRIM(:id))) OR (:email IS NOT NULL AND s.email IS NOT NULL AND LOWER(TRIM(s.email)) = LOWER(TRIM(:email))) OR (:name IS NOT NULL AND s.name IS NOT NULL AND LOWER(TRIM(s.name)) = LOWER(TRIM(:name)))")
    List<Student> findFirstMatchingByIdentifier(@Param("id") String id, @Param("email") String email, @Param("name") String name);

    @Query("SELECT s.id, s.email FROM Student s")
    List<Object[]> findAllIdAndEmail();

    @Query("SELECT LOWER(TRIM(s.course)), s.id FROM Student s WHERE s.course IS NOT NULL AND LOWER(TRIM(s.course)) IN :normalizedCourses")
    List<Object[]> findStudentIdsByNormalizedCourseIn(@Param("normalizedCourses") Collection<String> normalizedCourses);
}
