package com.lms.backend.quiz;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Repository;

@Repository
public interface QuizRepository extends JpaRepository<Quiz, String>, JpaSpecificationExecutor<Quiz> {
    @NonNull
    List<Quiz> findByStatusIgnoreCase(@NonNull String status);
    long countByStatusIgnoreCase(@NonNull String status);

    @Query("SELECT COUNT(q) FROM Quiz q WHERE LOWER(q.status) = 'draft' AND q.questionsCount > 0")
    long countImportedDrafts();
}
