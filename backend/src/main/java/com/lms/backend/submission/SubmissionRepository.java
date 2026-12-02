package com.lms.backend.submission;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Query;

@Repository
public interface SubmissionRepository extends JpaRepository<Submission, String> {
    List<Submission> findByStudentId(String studentId);
    List<Submission> findByStudentIdIn(Collection<String> studentIds);
    Optional<Submission> findByStudentIdAndAssignmentId(String studentId, String assignmentId);
    boolean existsByAssignmentIdAndStatusIgnoreCaseAndIdNot(String assignmentId, String status, String id);

    @Query("SELECT COUNT(s) FROM Submission s WHERE LOWER(s.status) IN ('submitted', 'pending')")
    long countPendingSubmissions();

    @Query("SELECT AVG(s.score) FROM Submission s WHERE LOWER(s.status) = 'graded' AND s.score IS NOT NULL")
    Double findAverageGradedScore();
}
