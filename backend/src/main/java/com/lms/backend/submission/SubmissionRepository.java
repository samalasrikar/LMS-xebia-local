package com.lms.backend.submission;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface SubmissionRepository extends JpaRepository<Submission, String>, JpaSpecificationExecutor<Submission> {
    @NonNull
    List<Submission> findByStudentId(@NonNull String studentId);
    @NonNull
    List<Submission> findByStudentIdIn(@NonNull Collection<String> studentIds);
    @NonNull
    List<Submission> findByStudentIdAndAssignmentIdOrderByAttemptDescSubmittedDateRawDescIdDesc(
            @NonNull String studentId,
            @NonNull String assignmentId);

    @NonNull
    List<Submission> findByStudentIdInAndAssignmentIdOrderByAttemptDescSubmittedDateRawDescIdDesc(
            @NonNull Collection<String> studentIds,
            @NonNull String assignmentId);

    @NonNull
    List<Submission> findByStudentIdInOrderByAttemptDescSubmittedDateRawDescIdDesc(
            @NonNull Collection<String> studentIds);
    boolean existsByAssignmentIdAndStatusIgnoreCaseAndIdNot(
            @NonNull String assignmentId,
            @NonNull String status,
            @NonNull String id);

    @Query("SELECT COUNT(s) FROM Submission s WHERE LOWER(s.status) IN ('submitted', 'pending')")
    long countPendingSubmissions();

    @Nullable
    @Query("SELECT AVG(s.score) FROM Submission s WHERE LOWER(s.status) = 'graded' AND s.score IS NOT NULL")
    Double findAverageGradedScore();
}
