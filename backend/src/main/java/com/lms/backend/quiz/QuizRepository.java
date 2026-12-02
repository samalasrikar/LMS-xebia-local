package com.lms.backend.quiz;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

@Repository
public interface QuizRepository extends JpaRepository<Quiz, String>, JpaSpecificationExecutor<Quiz> {
    List<Quiz> findByStatusIgnoreCase(String status);
    long countByStatusIgnoreCase(String status);

    @Query("SELECT COUNT(q) FROM Quiz q WHERE LOWER(q.status) = 'draft' AND q.questionsCount > 0")
    long countImportedDrafts();
}
