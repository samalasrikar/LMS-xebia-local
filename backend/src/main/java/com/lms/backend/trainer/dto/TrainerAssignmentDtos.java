package com.lms.backend.trainer.dto;

import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Immutable DTOs for explicit Trainer -> Batch -> Course teaching assignment management.
 */
public final class TrainerAssignmentDtos {

    private TrainerAssignmentDtos() {
    }

    public record CoTrainerSummary(
            @NonNull String trainerId,
            @NonNull String name,
            @Nullable String email,
            @Nullable String specialization,
            @Nullable String status,
            @Nullable Long assignmentId,
            @Nullable String assignedBy,
            @Nullable LocalDateTime assignedAt,
            @Nullable LocalDateTime updatedAt
    ) {
        public static int compareByName(@Nullable CoTrainerSummary a, @Nullable CoTrainerSummary b) {
            if (a == b) {
                return 0;
            }
            if (a == null) {
                return -1;
            }
            if (b == null) {
                return 1;
            }
            return String.CASE_INSENSITIVE_ORDER.compare(a.name(), b.name());
        }
    }

    public record BatchCourseOptionView(
            @NonNull Long courseId,
            @NonNull String courseTitle,
            boolean assignedToTargetTrainer,
            @Nullable Long targetAssignmentId,
            @Nullable LocalDateTime assignedAt,
            @Nullable String assignedBy,
            @NonNull List<CoTrainerSummary> assignedTrainers
    ) {
        public static int compareByCourseTitle(@Nullable BatchCourseOptionView a, @Nullable BatchCourseOptionView b) {
            if (a == b) {
                return 0;
            }
            if (a == null) {
                return -1;
            }
            if (b == null) {
                return 1;
            }
            return String.CASE_INSENSITIVE_ORDER.compare(a.courseTitle(), b.courseTitle());
        }
    }

    public record TrainerBatchWorkspaceGroup(
            @NonNull String batchId,
            @NonNull String batchName,
            @Nullable String batchStatus,
            @Nullable String startDate,
            @Nullable String endDate,
            int enrolledCount,
            int assignedCourseCount,
            @NonNull List<BatchCourseOptionView> courses
    ) {}

    public record TrainerAssignmentsWorkspaceResponse(
            @NonNull String trainerId,
            @Nullable String trainerName,
            @Nullable String trainerEmail,
            @Nullable String specialization,
            boolean active,
            boolean canEditCourseContent,
            int assignedBatchesCount,
            int uniqueCoursesCount,
            int totalAssignmentsCount,
            int scopedLearnersCount,
            @NonNull List<TrainerBatchWorkspaceGroup> batches
    ) {}

    public record BatchCourseTrainersView(
            @NonNull Long courseId,
            @NonNull String courseTitle,
            int trainerCount,
            @NonNull List<CoTrainerSummary> trainers
    ) {
        public static int compareByCourseTitle(
                @Nullable BatchCourseTrainersView a,
                @Nullable BatchCourseTrainersView b) {
            if (a == b) {
                return 0;
            }
            if (a == null) {
                return -1;
            }
            if (b == null) {
                return 1;
            }
            return String.CASE_INSENSITIVE_ORDER.compare(a.courseTitle(), b.courseTitle());
        }
    }

    public record BatchCourseTrainersWorkspaceResponse(
            @NonNull String batchId,
            @NonNull String batchName,
            @Nullable String batchStatus,
            @Nullable String startDate,
            @Nullable String endDate,
            int enrolledCount,
            int totalCourseCount,
            int unassignedCourseCount,
            @NonNull List<BatchCourseTrainersView> courses
    ) {}

    public record BatchCourseAssignmentUpdateRequest(
            @Nullable List<Long> courseIds
    ) {}

    public record TrainerAssignmentPairInput(
            @Nullable String batchId,
            @Nullable List<Long> courseIds
    ) {}

    public record TrainerAssignmentsBulkUpdateRequest(
            @Nullable List<TrainerAssignmentPairInput> batches
    ) {}

    public record CourseTrainersUpdateRequest(
            @Nullable List<String> trainerIds
    ) {}

    public record CourseContentPermissionRequest(
            @Nullable Boolean canEditCourseContent
    ) {}

    public record AffectedTrainerAssignment(
            @Nullable Long assignmentId,
            @Nullable Long courseId,
            @NonNull String courseTitle,
            @NonNull String trainerId,
            @NonNull String trainerName
    ) {
        public AffectedTrainerAssignment {
            courseTitle = courseTitle != null ? courseTitle : "";
            trainerId = trainerId != null ? trainerId : "";
            trainerName = trainerName != null ? trainerName : "";
        }

        public static int compareByCourseAndTrainer(
                @Nullable AffectedTrainerAssignment a,
                @Nullable AffectedTrainerAssignment b) {
            if (a == b) {
                return 0;
            }
            if (a == null) {
                return -1;
            }
            if (b == null) {
                return 1;
            }
            int byCourse = String.CASE_INSENSITIVE_ORDER.compare(a.courseTitle(), b.courseTitle());
            if (byCourse != 0) {
                return byCourse;
            }
            return String.CASE_INSENSITIVE_ORDER.compare(a.trainerName(), b.trainerName());
        }
    }

    public record ConflictTrainerOption(
            @NonNull String trainerId,
            @NonNull String trainerName,
            @Nullable String trainerEmail,
            @Nullable String batchId,
            @Nullable String batchName,
            @Nullable Long assignmentId
    ) {
        public ConflictTrainerOption {
            trainerId = trainerId != null ? trainerId : "";
            trainerName = trainerName != null ? trainerName : "";
        }

        public static int compareByName(
                @Nullable ConflictTrainerOption a,
                @Nullable ConflictTrainerOption b) {
            if (a == b) {
                return 0;
            }
            if (a == null) {
                return -1;
            }
            if (b == null) {
                return 1;
            }
            return String.CASE_INSENSITIVE_ORDER.compare(a.trainerName(), b.trainerName());
        }
    }

    public record TrainerAssignmentConflictView(
            @NonNull String conflictType,
            @Nullable String batchId,
            @Nullable String batchName,
            @NonNull Long courseId,
            @NonNull String courseTitle,
            @Nullable String studentId,
            @Nullable String studentName,
            @Nullable String studentEmail,
            int affectedStudentCount,
            @NonNull List<ConflictTrainerOption> conflictingTrainers,
            @NonNull String message
    ) {}

    public record TrainerAssignmentConflictsResponse(
            int batchCourseConflictCount,
            int studentConflictCount,
            int totalConflictCount,
            boolean databaseConstraintActive,
            @NonNull List<TrainerAssignmentConflictView> conflicts
    ) {}
}
