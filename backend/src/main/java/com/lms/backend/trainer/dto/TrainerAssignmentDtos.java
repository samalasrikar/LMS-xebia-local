package com.lms.backend.trainer.dto;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Immutable DTOs for explicit Trainer -> Batch -> Course teaching assignment management.
 */
public final class TrainerAssignmentDtos {

    private TrainerAssignmentDtos() {
    }

    public record CoTrainerSummary(
            String trainerId,
            String name,
            String email,
            String specialization,
            String status,
            Long assignmentId,
            String assignedBy,
            LocalDateTime assignedAt,
            LocalDateTime updatedAt
    ) {}

    public record BatchCourseOptionView(
            Long courseId,
            String courseTitle,
            boolean assignedToTargetTrainer,
            Long targetAssignmentId,
            LocalDateTime assignedAt,
            String assignedBy,
            List<CoTrainerSummary> assignedTrainers
    ) {}

    public record TrainerBatchWorkspaceGroup(
            String batchId,
            String batchName,
            String batchStatus,
            String startDate,
            String endDate,
            int enrolledCount,
            int assignedCourseCount,
            List<BatchCourseOptionView> courses
    ) {}

    public record TrainerAssignmentsWorkspaceResponse(
            String trainerId,
            String trainerName,
            String trainerEmail,
            String specialization,
            boolean active,
            boolean canEditCourseContent,
            int assignedBatchesCount,
            int uniqueCoursesCount,
            int totalAssignmentsCount,
            int scopedLearnersCount,
            List<TrainerBatchWorkspaceGroup> batches
    ) {}

    public record BatchCourseTrainersView(
            Long courseId,
            String courseTitle,
            int trainerCount,
            List<CoTrainerSummary> trainers
    ) {}

    public record BatchCourseTrainersWorkspaceResponse(
            String batchId,
            String batchName,
            String batchStatus,
            String startDate,
            String endDate,
            int enrolledCount,
            int totalCourseCount,
            int unassignedCourseCount,
            List<BatchCourseTrainersView> courses
    ) {}

    public record BatchCourseAssignmentUpdateRequest(
            List<Long> courseIds
    ) {}

    public record TrainerAssignmentPairInput(
            String batchId,
            List<Long> courseIds
    ) {}

    public record TrainerAssignmentsBulkUpdateRequest(
            List<TrainerAssignmentPairInput> batches
    ) {}

    public record CourseTrainersUpdateRequest(
            List<String> trainerIds
    ) {}

    public record CourseContentPermissionRequest(
            Boolean canEditCourseContent
    ) {}

    public record AffectedTrainerAssignment(
            Long assignmentId,
            Long courseId,
            String courseTitle,
            String trainerId,
            String trainerName
    ) {}
}
