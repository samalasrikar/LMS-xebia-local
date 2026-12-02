package com.lms.backend.learning.course;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CourseRepository extends JpaRepository<Course, Long> {

    boolean existsByTitle(String title);
    List<Course> findTop5ByOrderByIdDesc();

    @Query("SELECT c FROM Course c LEFT JOIN FETCH c.category")
    List<Course> findAllWithCategory();

    @Query("SELECT c.status, c.title FROM Course c")
    List<Object[]> findAllStatusAndTitle();

    @Modifying
    @Query("UPDATE Course c SET c.updatedAt = :updatedAt WHERE c.id = :courseId")
    void touchUpdatedAt(@Param("courseId") Long courseId, @Param("updatedAt") LocalDateTime updatedAt);
}