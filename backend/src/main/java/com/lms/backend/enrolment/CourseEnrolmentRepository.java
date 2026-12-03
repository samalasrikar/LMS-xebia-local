package com.lms.backend.enrolment;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface CourseEnrolmentRepository extends JpaRepository<CourseEnrolment, Long> {

    Optional<CourseEnrolment> findByLearnerIdAndCourseId(String learnerId, Long courseId);

    boolean existsByLearnerIdInAndCourseIdAndActiveTrue(Collection<String> learnerIds, Long courseId);

    List<CourseEnrolment> findByLearnerIdInAndActiveTrue(Collection<String> learnerIds);

    List<CourseEnrolment> findByLearnerIdIn(Collection<String> learnerIds);

    List<CourseEnrolment> findByLearnerIdAndActiveTrue(String learnerId);

    List<CourseEnrolment> findByCourseIdAndActiveTrue(Long courseId);

    long countByCourseIdAndActiveTrue(Long courseId);

    long countByActiveTrue();

    @Query("SELECT ce.courseId, COUNT(DISTINCT ce.learnerId) FROM CourseEnrolment ce WHERE ce.active = true AND ce.courseId IN :courseIds GROUP BY ce.courseId")
    List<Object[]> countActiveLearnersByCourseIdIn(@Param("courseIds") Collection<Long> courseIds);

    @Query("SELECT ce.courseId, ce.learnerId FROM CourseEnrolment ce WHERE ce.active = true AND ce.courseId IN :courseIds")
    List<Object[]> findActiveCourseAndLearnerIdsByCourseIdIn(@Param("courseIds") Collection<Long> courseIds);

    @Query("SELECT ce.learnerId, ce.courseId FROM CourseEnrolment ce WHERE ce.active = true AND ce.learnerId IN :learnerIds")
    List<Object[]> findActiveLearnerAndCourseIdsByLearnerIdIn(@Param("learnerIds") Collection<String> learnerIds);

    @Query("SELECT LOWER(TRIM(c.title)), ce.learnerId FROM CourseEnrolment ce JOIN com.lms.backend.learning.course.Course c ON c.id = ce.courseId WHERE ce.active = true AND c.title IS NOT NULL AND LOWER(TRIM(c.title)) IN :normalizedTitles")
    List<Object[]> findActiveLearnerIdsByNormalizedCourseTitleIn(@Param("normalizedTitles") Collection<String> normalizedTitles);

    @Query("SELECT ce.enrolledAt FROM CourseEnrolment ce WHERE ce.active = true AND ce.enrolledAt IS NOT NULL")
    List<java.time.LocalDateTime> findActiveEnrolledTimestamps();
}
