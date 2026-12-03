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

    @Query("SELECT DISTINCT sid, bc.courseId FROM Batch b JOIN b.studentIds sid JOIN BatchCourse bc ON bc.batchId = b.id WHERE sid IN :studentIds")
    List<Object[]> findBatchLearnerCoursePairsByStudentIdIn(@Param("studentIds") Collection<String> studentIds);

    @Query("SELECT sid, b.id, COALESCE(b.name, b.title) FROM Batch b JOIN b.studentIds sid WHERE sid IN :studentIds")
    List<Object[]> findBatchSummariesByStudentIdIn(@Param("studentIds") Collection<String> studentIds);

    @Query("SELECT DISTINCT b FROM Batch b JOIN b.studentIds sid WHERE sid IN :studentIds")
    List<Batch> findBatchesContainingAnyStudent(@Param("studentIds") Collection<String> studentIds);

    @Query("SELECT DISTINCT bc.courseId FROM Batch b JOIN BatchCourse bc ON bc.batchId = b.id WHERE (b.trainerId IS NOT NULL AND LOWER(TRIM(b.trainerId)) IN :identifiers) OR (b.instructor IS NOT NULL AND LOWER(TRIM(b.instructor)) IN :identifiers)")
    List<Long> findCourseIdsForTrainerIdentifiers(@Param("identifiers") Collection<String> identifiers);

    @Query("SELECT DISTINCT c.id FROM Batch b JOIN com.lms.backend.learning.course.Course c ON LOWER(TRIM(c.title)) = LOWER(TRIM(b.course)) WHERE b.course IS NOT NULL AND ((b.trainerId IS NOT NULL AND LOWER(TRIM(b.trainerId)) IN :identifiers) OR (b.instructor IS NOT NULL AND LOWER(TRIM(b.instructor)) IN :identifiers))")
    List<Long> findLegacyCourseIdsForTrainerIdentifiers(@Param("identifiers") Collection<String> identifiers);

    @Query("SELECT DISTINCT sid FROM Batch b JOIN b.studentIds sid WHERE (b.trainerId IS NOT NULL AND LOWER(TRIM(b.trainerId)) IN :identifiers) OR (b.instructor IS NOT NULL AND LOWER(TRIM(b.instructor)) IN :identifiers)")
    List<String> findStudentIdsByTrainerIdentifiers(@Param("identifiers") Collection<String> identifiers);

    @Query("SELECT DISTINCT sid FROM Batch b JOIN b.studentIds sid WHERE LOWER(TRIM(b.id)) = :normalizedBatch OR LOWER(TRIM(COALESCE(b.name, ''))) = :normalizedBatch OR LOWER(TRIM(COALESCE(b.title, ''))) = :normalizedBatch")
    List<String> findStudentIdsByBatchIdentifier(@Param("normalizedBatch") String normalizedBatch);

    @Query("SELECT b FROM Batch b WHERE (b.trainerId IS NOT NULL AND LOWER(TRIM(b.trainerId)) IN :identifiers) OR (b.instructor IS NOT NULL AND LOWER(TRIM(b.instructor)) IN :identifiers)")
    List<Batch> findBatchesByTrainerIdentifiers(@Param("identifiers") Collection<String> identifiers);

    @Query("SELECT b.id, COALESCE(b.name, b.title), b.status, b.trainerId, b.instructor, b.course FROM Batch b")
    List<Object[]> findAllBatchTrainerSummaries();

    @Query("SELECT b.id, sid FROM Batch b JOIN b.studentIds sid")
    List<Object[]> findAllBatchStudentPairs();

    @Query("SELECT b.id, sid FROM Batch b JOIN b.studentIds sid WHERE b.id IN :batchIds")
    List<Object[]> findBatchStudentPairsByBatchIdIn(@Param("batchIds") Collection<String> batchIds);
}
