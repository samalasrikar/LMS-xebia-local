package com.lms.backend.enrolment;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface CourseEnrolmentRepository extends JpaRepository<CourseEnrolment, Long> {

    @NonNull
    Optional<CourseEnrolment> findByLearnerIdAndCourseId(@NonNull String learnerId, @NonNull Long courseId);

    boolean existsByLearnerIdInAndCourseIdAndActiveTrue(@NonNull Collection<String> learnerIds, @NonNull Long courseId);

    @NonNull
    List<CourseEnrolment> findByLearnerIdInAndActiveTrue(@NonNull Collection<String> learnerIds);

    @NonNull
    List<CourseEnrolment> findByLearnerIdIn(@NonNull Collection<String> learnerIds);

    @NonNull
    List<CourseEnrolment> findByLearnerIdAndActiveTrue(@NonNull String learnerId);

    @NonNull
    List<CourseEnrolment> findByCourseIdAndActiveTrue(@NonNull Long courseId);

    long countByCourseIdAndActiveTrue(@NonNull Long courseId);

    long countByActiveTrue();

    @NonNull
    @Query("SELECT ce.courseId, COUNT(DISTINCT ce.learnerId) FROM CourseEnrolment ce WHERE ce.active = true AND ce.courseId IN :courseIds GROUP BY ce.courseId")
    List<Object[]> countActiveLearnersByCourseIdIn(@Param("courseIds") @NonNull Collection<Long> courseIds);

    @NonNull
    @Query("SELECT ce.courseId, ce.learnerId FROM CourseEnrolment ce WHERE ce.active = true AND ce.courseId IN :courseIds")
    List<Object[]> findActiveCourseAndLearnerIdsByCourseIdIn(@Param("courseIds") @NonNull Collection<Long> courseIds);

    @NonNull
    @Query("SELECT ce.learnerId, ce.courseId FROM CourseEnrolment ce WHERE ce.active = true AND ce.learnerId IN :learnerIds")
    List<Object[]> findActiveLearnerAndCourseIdsByLearnerIdIn(@Param("learnerIds") @NonNull Collection<String> learnerIds);

    @NonNull
    @Query("SELECT LOWER(TRIM(c.title)), ce.learnerId FROM CourseEnrolment ce JOIN com.lms.backend.learning.course.Course c ON c.id = ce.courseId WHERE ce.active = true AND c.title IS NOT NULL AND LOWER(TRIM(c.title)) IN :normalizedTitles")
    List<Object[]> findActiveLearnerIdsByNormalizedCourseTitleIn(@Param("normalizedTitles") @NonNull Collection<String> normalizedTitles);

    @NonNull
    @Query("SELECT ce.enrolledAt FROM CourseEnrolment ce WHERE ce.active = true AND ce.enrolledAt IS NOT NULL")
    List<LocalDateTime> findActiveEnrolledTimestamps();
}
