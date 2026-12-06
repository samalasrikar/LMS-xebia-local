package com.lms.backend.learning.course;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.NonNull;

public interface CourseRepository extends JpaRepository<Course, Long> {

    boolean existsByTitle(String title);
    @NonNull
    Optional<Course> findFirstByTitleIgnoreCase(String title);
    @NonNull
    List<Course> findTop5ByOrderByIdDesc();

    @NonNull
    @Query("SELECT c FROM Course c LEFT JOIN FETCH c.category ORDER BY c.id DESC")
    List<Course> findRecentWithCategory(@NonNull Pageable pageable);
    @NonNull
    List<Course> findByIdIn(@NonNull Collection<Long> ids);

    @NonNull
    @Query("SELECT c FROM Course c LEFT JOIN FETCH c.category WHERE c.id IN :ids")
    List<Course> findAllWithCategoryByIdIn(@Param("ids") @NonNull Collection<Long> ids);

    @NonNull
    @Query("SELECT c FROM Course c LEFT JOIN FETCH c.category")
    List<Course> findAllWithCategory();

    @NonNull
    @Query("SELECT c.status, c.title FROM Course c")
    List<Object[]> findAllStatusAndTitle();

    @NonNull
    @Query("SELECT c.id, c.title FROM Course c WHERE c.id IN :ids")
    List<Object[]> findIdAndTitleByIdIn(@Param("ids") @NonNull Collection<Long> ids);

    @NonNull
    @Query("SELECT c.id, c.title FROM Course c WHERE LOWER(TRIM(c.title)) IN :normalizedTitles")
    List<Object[]> findIdAndTitleByNormalizedTitleIn(@Param("normalizedTitles") @NonNull Collection<String> normalizedTitles);

    @Modifying
    @Query("UPDATE Course c SET c.updatedAt = :updatedAt WHERE c.id = :courseId")
    void touchUpdatedAt(@Param("courseId") Long courseId, @Param("updatedAt") LocalDateTime updatedAt);
}