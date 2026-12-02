package com.lms.backend.batch;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface BatchRepository extends JpaRepository<Batch, String>, JpaSpecificationExecutor<Batch> {
    long countByStatus(String status);

    @Query("SELECT sid FROM Batch b JOIN b.studentIds sid WHERE b.instructor IS NOT NULL AND LOWER(TRIM(b.instructor)) IN :instructors")
    List<String> findStudentIdsByNormalizedInstructors(@Param("instructors") Collection<String> instructors);

    @Query("SELECT LOWER(TRIM(b.course)), sid FROM Batch b JOIN b.studentIds sid WHERE b.course IS NOT NULL AND LOWER(TRIM(b.course)) IN :normalizedCourses")
    List<Object[]> findEnrolledStudentIdsByNormalizedCourseIn(@Param("normalizedCourses") Collection<String> normalizedCourses);
}
