package com.lms.backend.progress;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface LessonProgressRepository extends JpaRepository<LessonProgress, Long> {

    @NonNull
    Optional<LessonProgress> findByLearnerIdAndSubModuleId(@NonNull String learnerId, @NonNull Long subModuleId);

    @NonNull
    List<LessonProgress> findByLearnerIdInAndCourseId(@NonNull Collection<String> learnerIds, @NonNull Long courseId);

    @NonNull
    List<LessonProgress> findByLearnerIdAndCourseId(@NonNull String learnerId, @NonNull Long courseId);

    @NonNull
    List<LessonProgress> findByLearnerIdIn(@NonNull Collection<String> learnerIds);

    long countByLearnerIdAndCourseIdAndCompletedTrue(@NonNull String learnerId, @NonNull Long courseId);

    @NonNull
    @Query("SELECT lp.learnerId, lp.courseId, COUNT(DISTINCT lp.subModuleId) FROM LessonProgress lp WHERE lp.completed = true AND lp.learnerId IN :learnerIds GROUP BY lp.learnerId, lp.courseId")
    List<Object[]> countCompletedLessonsByLearnerAndCourse(@Param("learnerIds") @NonNull Collection<String> learnerIds);
}
