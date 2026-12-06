package com.lms.backend.learning.module;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.NonNull;

public interface ModuleRepository extends JpaRepository<Module, Long> {

    boolean existsByTitleAndCourse_Id(String title, Long courseId);

    @EntityGraph(attributePaths = "course")
    @NonNull
    List<Module> findByCourse_IdOrderBySortOrderAsc(Long courseId);

    @NonNull
    @Query("SELECT m FROM Module m LEFT JOIN FETCH m.course")
    List<Module> findAllWithCourse();

    @EntityGraph(attributePaths = "course")
    @NonNull
    List<Module> findWithCourseByIdIn(@NonNull Collection<Long> ids);

    long countByCourse_Id(Long courseId);

    @Query("SELECT m.course.id, COUNT(m) FROM Module m WHERE m.course.id IN :courseIds GROUP BY m.course.id")
    List<Object[]> countModulesByCourseIds(@Param("courseIds") Collection<Long> courseIds);
}
