package com.lms.backend.config;

import com.lms.backend.batch.Batch;
import com.lms.backend.batch.BatchCourse;
import com.lms.backend.batch.BatchCourseRepository;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.trainer.TrainerAssignment;
import com.lms.backend.trainer.TrainerAssignmentRepository;
import com.lms.backend.trainer.TrainerAssignmentService;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.TrainerAssignmentConflictView;
import com.lms.backend.trainer.dto.TrainerAssignmentDtos.TrainerAssignmentConflictsResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Audits legacy batch-level trainer ownership and conflicting trainer assignments at startup
 * without overwriting or auto-deleting existing teaching assignments.
 */
@Component
@Order(5)
public class TrainerAssignmentMigration implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(TrainerAssignmentMigration.class);

    private final BatchRepository batchRepository;
    private final BatchCourseRepository batchCourseRepository;
    private final TrainerAssignmentRepository trainerAssignmentRepository;
    private final TrainerAssignmentService trainerAssignmentService;

    public TrainerAssignmentMigration(
            BatchRepository batchRepository,
            BatchCourseRepository batchCourseRepository,
            TrainerAssignmentRepository trainerAssignmentRepository,
            TrainerAssignmentService trainerAssignmentService) {
        this.batchRepository = batchRepository;
        this.batchCourseRepository = batchCourseRepository;
        this.trainerAssignmentRepository = trainerAssignmentRepository;
        this.trainerAssignmentService = trainerAssignmentService;
    }

    @Override
    @Transactional
    public void run(String... args) {
        trainerAssignmentService.ensurePostgresSingleActiveBatchCourseIndex();

        TrainerAssignmentConflictsResponse conflicts = trainerAssignmentService.detectAssignmentConflictsInternal();
        if (conflicts.totalConflictCount() > 0) {
            log.warn(
                    "Detected {} legacy trainer assignment conflict(s) ({} batch-course duplicate(s), {} cross-batch student conflict(s)) requiring Admin review:",
                    conflicts.totalConflictCount(),
                    conflicts.batchCourseConflictCount(),
                    conflicts.studentConflictCount());
            for (TrainerAssignmentConflictView conflict : conflicts.conflicts()) {
                log.warn("  [{}] {}", conflict.conflictType(), conflict.message());
            }
        }

        List<Batch> batches = batchRepository.findAll();
        if (batches.isEmpty()) {
            return;
        }

        for (Batch batch : batches) {
            if (batch.getId() == null) {
                continue;
            }
            String legacyTrainerId = batch.getTrainerId();
            String legacyInstructor = batch.getInstructor();
            boolean hasLegacyTrainer = (legacyTrainerId != null && !legacyTrainerId.isBlank())
                    || (legacyInstructor != null && !legacyInstructor.isBlank()
                    && !"Unassigned".equalsIgnoreCase(legacyInstructor.trim()));
            if (!hasLegacyTrainer) {
                continue;
            }

            List<TrainerAssignment> existing = trainerAssignmentRepository.findByBatchIdAndActiveTrue(batch.getId());
            if (!existing.isEmpty()) {
                continue;
            }

            List<BatchCourse> courses = batchCourseRepository.findByBatchId(batch.getId());
            if (!courses.isEmpty()) {
                log.warn(
                        "Legacy batch '{}' ({}) carries legacy trainer '{}' across {} batch course(s) with no explicit "
                                + "trainer_assignments rows. Left unassigned per migration policy — Admin must assign "
                                + "specific courses explicitly via Manage Assignments / Manage Trainers.",
                        batch.getName() != null ? batch.getName() : batch.getId(),
                        batch.getId(),
                        legacyTrainerId != null && !legacyTrainerId.isBlank() ? legacyTrainerId : legacyInstructor,
                        courses.size());
            }
        }
    }
}
