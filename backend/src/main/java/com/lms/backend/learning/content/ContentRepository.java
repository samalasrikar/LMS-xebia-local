package com.lms.backend.learning.content;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ContentRepository extends JpaRepository<Content, Long> {

    boolean existsByTitleAndSubModule_Id(String title, Long subModuleId);

    List<Content> findBySubModule_IdOrderByIdAsc(Long subModuleId);

    List<Content> findBySubModule_IdInOrderByIdAsc(Collection<Long> subModuleIds);

    @Query("SELECT DISTINCT c.subModule.module.course.id FROM Content c " +
            "WHERE c.subModule.module.course.id IS NOT NULL " +
            "AND (LOWER(COALESCE(c.videoUrl, '')) LIKE :pattern " +
            "OR LOWER(COALESCE(c.pdfUrl, '')) LIKE :pattern " +
            "OR LOWER(COALESCE(c.imageUrl, '')) LIKE :pattern " +
            "OR LOWER(COALESCE(c.content, '')) LIKE :pattern)")
    List<Long> findCourseIdsReferencingFile(@Param("pattern") String lowerWildcardPattern);
}
