package com.lms.backend.batch;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface BatchCourseRepository extends JpaRepository<BatchCourse, Long> {

    @NonNull
    List<BatchCourse> findByBatchId(String batchId);

    @NonNull
    List<BatchCourse> findByBatchIdIn(@NonNull Collection<String> batchIds);

    @NonNull
    List<BatchCourse> findByCourseId(@NonNull Long courseId);

    @NonNull
    List<BatchCourse> findByCourseIdIn(@NonNull Collection<Long> courseIds);

    @NonNull
    @Query("SELECT DISTINCT bc.courseId FROM BatchCourse bc WHERE bc.batchId IN :batchIds")
    List<Long> findDistinctCourseIdsByBatchIdIn(@Param("batchIds") @NonNull Collection<String> batchIds);

    @Modifying
    @Query("DELETE FROM BatchCourse bc WHERE bc.batchId = :batchId")
    void deleteByBatchId(@Param("batchId") String batchId);

    @Modifying
    @Query("DELETE FROM BatchCourse bc WHERE bc.courseId = :courseId")
    void deleteByCourseId(@Param("courseId") @NonNull Long courseId);
}
