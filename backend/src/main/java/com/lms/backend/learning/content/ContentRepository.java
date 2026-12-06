package com.lms.backend.learning.content;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.NonNull;

public interface ContentRepository extends JpaRepository<Content, Long> {

    boolean existsByTitleAndSubModule_Id(String title, Long subModuleId);

    @EntityGraph(attributePaths = {"subModule", "subModule.module", "subModule.module.course"})
    @NonNull
    List<Content> findBySubModule_IdOrderByIdAsc(Long subModuleId);

    @EntityGraph(attributePaths = {"subModule", "subModule.module", "subModule.module.course"})
    @NonNull
    List<Content> findBySubModule_IdOrderBySortOrderAscIdAsc(Long subModuleId);

    @EntityGraph(attributePaths = {"subModule", "subModule.module", "subModule.module.course"})
    @NonNull
    List<Content> findBySubModule_IdInOrderByIdAsc(Collection<Long> subModuleIds);

    @EntityGraph(attributePaths = {"subModule", "subModule.module", "subModule.module.course"})
    @NonNull
    List<Content> findBySubModule_IdInOrderBySortOrderAscIdAsc(Collection<Long> subModuleIds);

    @NonNull
    @Query("SELECT c FROM Content c LEFT JOIN FETCH c.subModule sm LEFT JOIN FETCH sm.module m LEFT JOIN FETCH m.course")
    List<Content> findAllWithHierarchy();

    @EntityGraph(attributePaths = {"subModule", "subModule.module", "subModule.module.course"})
    @NonNull
    List<Content> findWithHierarchyByIdIn(@NonNull Collection<Long> ids);

    @Query("SELECT COALESCE(MAX(c.sortOrder), -1) FROM Content c WHERE c.subModule.id = :subModuleId")
    Integer findMaxSortOrderBySubModuleId(@Param("subModuleId") Long subModuleId);

    @Query("SELECT DISTINCT c.subModule.module.course.id FROM Content c " +
            "WHERE c.subModule.module.course.id IS NOT NULL " +
            "AND (LOWER(COALESCE(c.videoUrl, '')) LIKE :pattern " +
            "OR LOWER(COALESCE(c.pdfUrl, '')) LIKE :pattern " +
            "OR LOWER(COALESCE(c.imageUrl, '')) LIKE :pattern " +
            "OR LOWER(COALESCE(c.content, '')) LIKE :pattern)")
    List<Long> findCourseIdsReferencingFile(@Param("pattern") String lowerWildcardPattern);
}
