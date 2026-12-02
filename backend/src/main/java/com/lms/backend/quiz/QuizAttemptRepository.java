package com.lms.backend.quiz;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Query;

@Repository
public interface QuizAttemptRepository extends JpaRepository<QuizAttempt, String> {
    List<QuizAttempt> findByQuizId(String quizId);
    List<QuizAttempt> findByStudentId(String studentId);
    List<QuizAttempt> findByStudentIdIn(Collection<String> studentIds);
    Optional<QuizAttempt> findByQuizIdAndStudentId(String quizId, String studentId);

    @Query("SELECT AVG(a.percentage) FROM QuizAttempt a WHERE a.percentage IS NOT NULL")
    Double findAveragePercentage();
}
