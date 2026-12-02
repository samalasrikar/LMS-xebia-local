package com.lms.backend.learning.module;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ModuleRepository extends JpaRepository<Module, Long> {

    boolean existsByTitleAndCourse_Id(String title, Long courseId);

    List<Module> findByCourse_IdOrderBySortOrderAsc(Long courseId);

    long countByCourse_Id(Long courseId);

    @Query("SELECT m.course.id, COUNT(m) FROM Module m WHERE m.course.id IN :courseIds GROUP BY m.course.id")
    List<Object[]> countModulesByCourseIds(@Param("courseIds") Collection<Long> courseIds);
}
