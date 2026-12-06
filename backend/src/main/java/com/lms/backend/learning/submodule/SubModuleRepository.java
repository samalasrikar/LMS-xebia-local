package com.lms.backend.learning.submodule;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.NonNull;

public interface SubModuleRepository extends JpaRepository<SubModule, Long> {

    boolean existsByTitleAndModule_Id(String title, Long moduleId);

    @EntityGraph(attributePaths = {"module", "module.course"})
    @NonNull
    List<SubModule> findByModule_IdOrderBySortOrderAsc(Long moduleId);

    @EntityGraph(attributePaths = {"module", "module.course"})
    @NonNull
    List<SubModule> findByModule_IdInOrderBySortOrderAsc(Collection<Long> moduleIds);

    @NonNull
    @Query("SELECT sm FROM SubModule sm LEFT JOIN FETCH sm.module m LEFT JOIN FETCH m.course")
    List<SubModule> findAllWithHierarchy();

    @EntityGraph(attributePaths = {"module", "module.course"})
    @NonNull
    List<SubModule> findWithHierarchyByIdIn(@NonNull Collection<Long> ids);

    @Query("SELECT COUNT(sm) FROM SubModule sm WHERE sm.module.course.id = :courseId")
    long countByCourseId(@Param("courseId") Long courseId);

    @Query("SELECT sm.module.course.id, COUNT(sm) FROM SubModule sm WHERE sm.module.course.id IN :courseIds GROUP BY sm.module.course.id")
    List<Object[]> countSubModulesByCourseIds(@Param("courseIds") Collection<Long> courseIds);

    @Query("SELECT sm.module.course.id, sm.module.id, sm.id FROM SubModule sm WHERE sm.module.course.id IN :courseIds ORDER BY sm.module.sortOrder ASC, sm.module.id ASC, sm.sortOrder ASC, sm.id ASC")
    List<Object[]> findOrderedLessonTuplesByCourseIdIn(@Param("courseIds") Collection<Long> courseIds);
}
