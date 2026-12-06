package com.lms.backend.trainer;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface TrainerAssignmentRepository extends JpaRepository<TrainerAssignment, Long> {

    @NonNull
    List<TrainerAssignment> findByTrainerId(@NonNull String trainerId);

    @NonNull
    List<TrainerAssignment> findByTrainerIdAndActiveTrue(@NonNull String trainerId);

    @NonNull
    List<TrainerAssignment> findByTrainerIdInAndActiveTrue(@NonNull Collection<String> trainerIds);

    @NonNull
    List<TrainerAssignment> findByTrainerIdAndBatchId(@NonNull String trainerId, @NonNull String batchId);

    @NonNull
    List<TrainerAssignment> findByTrainerIdAndBatchIdAndActiveTrue(@NonNull String trainerId, @NonNull String batchId);

    @NonNull
    List<TrainerAssignment> findByBatchIdAndActiveTrue(String batchId);

    @NonNull
    List<TrainerAssignment> findByBatchIdInAndActiveTrue(@NonNull Collection<String> batchIds);

    @NonNull
    List<TrainerAssignment> findByBatchIdAndCourseId(@NonNull String batchId, @NonNull Long courseId);

    @NonNull
    List<TrainerAssignment> findByBatchIdAndCourseIdAndActiveTrue(@NonNull String batchId, @NonNull Long courseId);

    @NonNull
    List<TrainerAssignment> findByBatchIdAndCourseIdInAndActiveTrue(
            @NonNull String batchId,
            @NonNull Collection<Long> courseIds);

    @NonNull
    List<TrainerAssignment> findByBatchIdInAndCourseIdInAndActiveTrue(
            @NonNull Collection<String> batchIds,
            @NonNull Collection<Long> courseIds);

    @NonNull
    List<TrainerAssignment> findByActiveTrue();

    @NonNull
    List<TrainerAssignment> findByCourseIdAndActiveTrue(@NonNull Long courseId);

    @NonNull
    List<TrainerAssignment> findByCourseIdInAndActiveTrue(@NonNull Collection<Long> courseIds);

    boolean existsByTrainerIdAndBatchIdAndCourseIdAndActiveTrue(
            @NonNull String trainerId,
            @NonNull String batchId,
            @NonNull Long courseId);

    boolean existsByTrainerIdInAndBatchIdAndCourseIdAndActiveTrue(
            @NonNull Collection<String> trainerIds,
            @NonNull String batchId,
            @NonNull Long courseId);

    boolean existsByTrainerIdInAndCourseIdAndActiveTrue(
            @NonNull Collection<String> trainerIds,
            @NonNull Long courseId);

    @NonNull
    @Query("SELECT DISTINCT ta.batchId FROM TrainerAssignment ta WHERE ta.active = true AND ta.trainerId IN :trainerIds")
    List<String> findDistinctActiveBatchIdsByTrainerIdIn(@Param("trainerIds") @NonNull Collection<String> trainerIds);

    @NonNull
    @Query("SELECT DISTINCT ta.courseId FROM TrainerAssignment ta WHERE ta.active = true AND ta.trainerId IN :trainerIds")
    List<Long> findDistinctActiveCourseIdsByTrainerIdIn(@Param("trainerIds") @NonNull Collection<String> trainerIds);

    @NonNull
    @Query("SELECT DISTINCT ta.courseId FROM TrainerAssignment ta WHERE ta.active = true")
    List<Long> findAllDistinctActiveCourseIds();

    @Query("SELECT COUNT(DISTINCT ta.courseId) FROM TrainerAssignment ta WHERE ta.active = true")
    long countDistinctActiveCourseIds();

    @NonNull
    @Query("SELECT DISTINCT ta.batchId, ta.courseId FROM TrainerAssignment ta WHERE ta.active = true AND ta.trainerId IN :trainerIds")
    List<Object[]> findActiveBatchCoursePairsByTrainerIdIn(@Param("trainerIds") @NonNull Collection<String> trainerIds);

    @Modifying
    @Query("DELETE FROM TrainerAssignment ta WHERE ta.trainerId = :trainerId")
    void deleteByTrainerId(@Param("trainerId") @NonNull String trainerId);

    @Modifying
    @Query("DELETE FROM TrainerAssignment ta WHERE ta.batchId = :batchId")
    void deleteByBatchId(@Param("batchId") @NonNull String batchId);

    @Modifying
    @Query("DELETE FROM TrainerAssignment ta WHERE ta.courseId = :courseId")
    void deleteByCourseId(@Param("courseId") @NonNull Long courseId);

    @Modifying
    @Query("DELETE FROM TrainerAssignment ta WHERE ta.batchId = :batchId AND ta.courseId IN :courseIds")
    void deleteByBatchIdAndCourseIdIn(
            @Param("batchId") @NonNull String batchId,
            @Param("courseIds") @NonNull Collection<Long> courseIds);
}
