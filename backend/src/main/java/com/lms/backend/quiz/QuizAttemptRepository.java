package com.lms.backend.quiz;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Repository;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface QuizAttemptRepository extends JpaRepository<QuizAttempt, String> {
    @NonNull
    List<QuizAttempt> findByQuizId(@NonNull String quizId);
    @NonNull
    List<QuizAttempt> findByStudentId(@NonNull String studentId);
    @NonNull
    List<QuizAttempt> findByStudentIdIn(@NonNull Collection<String> studentIds);
    @NonNull
    Optional<QuizAttempt> findByQuizIdAndStudentId(@NonNull String quizId, @NonNull String studentId);

    @Nullable
    @Query("SELECT AVG(a.percentage) FROM QuizAttempt a WHERE a.percentage IS NOT NULL")
    Double findAveragePercentage();
}
