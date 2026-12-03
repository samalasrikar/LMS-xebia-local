package com.lms.backend.progress;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface LessonProgressRepository extends JpaRepository<LessonProgress, Long> {

    Optional<LessonProgress> findByLearnerIdAndSubModuleId(String learnerId, Long subModuleId);

    List<LessonProgress> findByLearnerIdInAndCourseId(Collection<String> learnerIds, Long courseId);

    List<LessonProgress> findByLearnerIdAndCourseId(String learnerId, Long courseId);

    List<LessonProgress> findByLearnerIdIn(Collection<String> learnerIds);

    long countByLearnerIdAndCourseIdAndCompletedTrue(String learnerId, Long courseId);

    @Query("SELECT lp.learnerId, lp.courseId, COUNT(DISTINCT lp.subModuleId) FROM LessonProgress lp WHERE lp.completed = true AND lp.learnerId IN :learnerIds GROUP BY lp.learnerId, lp.courseId")
    List<Object[]> countCompletedLessonsByLearnerAndCourse(@Param("learnerIds") Collection<String> learnerIds);
}
