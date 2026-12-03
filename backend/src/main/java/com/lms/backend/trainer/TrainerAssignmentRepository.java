package com.lms.backend.trainer;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface TrainerAssignmentRepository extends JpaRepository<TrainerAssignment, Long> {

    List<TrainerAssignment> findByTrainerId(String trainerId);

    List<TrainerAssignment> findByTrainerIdAndActiveTrue(String trainerId);

    List<TrainerAssignment> findByTrainerIdInAndActiveTrue(Collection<String> trainerIds);

    List<TrainerAssignment> findByTrainerIdAndBatchId(String trainerId, String batchId);

    List<TrainerAssignment> findByTrainerIdAndBatchIdAndActiveTrue(String trainerId, String batchId);

    List<TrainerAssignment> findByBatchIdAndActiveTrue(String batchId);

    List<TrainerAssignment> findByBatchIdInAndActiveTrue(Collection<String> batchIds);

    List<TrainerAssignment> findByBatchIdAndCourseId(String batchId, Long courseId);

    List<TrainerAssignment> findByBatchIdAndCourseIdAndActiveTrue(String batchId, Long courseId);

    List<TrainerAssignment> findByBatchIdAndCourseIdInAndActiveTrue(String batchId, Collection<Long> courseIds);

    List<TrainerAssignment> findByActiveTrue();

    List<TrainerAssignment> findByCourseIdAndActiveTrue(Long courseId);

    boolean existsByTrainerIdAndBatchIdAndCourseIdAndActiveTrue(String trainerId, String batchId, Long courseId);

    boolean existsByTrainerIdInAndBatchIdAndCourseIdAndActiveTrue(
            Collection<String> trainerIds, String batchId, Long courseId);

    boolean existsByTrainerIdInAndCourseIdAndActiveTrue(Collection<String> trainerIds, Long courseId);

    @Query("SELECT DISTINCT ta.batchId FROM TrainerAssignment ta WHERE ta.active = true AND ta.trainerId IN :trainerIds")
    List<String> findDistinctActiveBatchIdsByTrainerIdIn(@Param("trainerIds") Collection<String> trainerIds);

    @Query("SELECT DISTINCT ta.courseId FROM TrainerAssignment ta WHERE ta.active = true AND ta.trainerId IN :trainerIds")
    List<Long> findDistinctActiveCourseIdsByTrainerIdIn(@Param("trainerIds") Collection<String> trainerIds);

    @Query("SELECT DISTINCT ta.courseId FROM TrainerAssignment ta WHERE ta.active = true")
    List<Long> findAllDistinctActiveCourseIds();

    @Query("SELECT COUNT(DISTINCT ta.courseId) FROM TrainerAssignment ta WHERE ta.active = true")
    long countDistinctActiveCourseIds();

    @Query("SELECT DISTINCT ta.batchId, ta.courseId FROM TrainerAssignment ta WHERE ta.active = true AND ta.trainerId IN :trainerIds")
    List<Object[]> findActiveBatchCoursePairsByTrainerIdIn(@Param("trainerIds") Collection<String> trainerIds);

    @Modifying
    @Query("DELETE FROM TrainerAssignment ta WHERE ta.trainerId = :trainerId")
    void deleteByTrainerId(@Param("trainerId") String trainerId);

    @Modifying
    @Query("DELETE FROM TrainerAssignment ta WHERE ta.batchId = :batchId")
    void deleteByBatchId(@Param("batchId") String batchId);

    @Modifying
    @Query("DELETE FROM TrainerAssignment ta WHERE ta.courseId = :courseId")
    void deleteByCourseId(@Param("courseId") Long courseId);

    @Modifying
    @Query("DELETE FROM TrainerAssignment ta WHERE ta.batchId = :batchId AND ta.courseId IN :courseIds")
    void deleteByBatchIdAndCourseIdIn(@Param("batchId") String batchId, @Param("courseIds") Collection<Long> courseIds);
}
