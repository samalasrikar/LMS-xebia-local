package com.lms.backend.batch;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface BatchCourseRepository extends JpaRepository<BatchCourse, Long> {

    List<BatchCourse> findByBatchId(String batchId);

    List<BatchCourse> findByBatchIdIn(Collection<String> batchIds);

    List<BatchCourse> findByCourseId(Long courseId);

    @Query("SELECT DISTINCT bc.courseId FROM BatchCourse bc WHERE bc.batchId IN :batchIds")
    List<Long> findDistinctCourseIdsByBatchIdIn(@Param("batchIds") Collection<String> batchIds);

    @Modifying
    @Query("DELETE FROM BatchCourse bc WHERE bc.batchId = :batchId")
    void deleteByBatchId(@Param("batchId") String batchId);

    @Modifying
    @Query("DELETE FROM BatchCourse bc WHERE bc.courseId = :courseId")
    void deleteByCourseId(@Param("courseId") Long courseId);
}
