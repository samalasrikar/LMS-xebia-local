package com.lms.backend.quiz;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Repository;

@Repository
public interface QuizRepository extends JpaRepository<Quiz, String>, JpaSpecificationExecutor<Quiz> {
    @EntityGraph(attributePaths = "questions")
    @NonNull
    Optional<Quiz> findWithQuestionsById(@NonNull String id);

    @NonNull
    List<Quiz> findByStatusIgnoreCase(@NonNull String status);
    long countByStatusIgnoreCase(@NonNull String status);

    @Query("SELECT COUNT(q) FROM Quiz q WHERE LOWER(q.status) = 'draft' AND q.questionsCount > 0")
    long countImportedDrafts();

    @Query("SELECT COUNT(q) FROM Quiz q WHERE LOWER(q.status) = 'draft' AND q.description LIKE '%Imported from Excel%'")
    long countExcelImportedDrafts();

    @Query("""
            SELECT COUNT(q),
                   COALESCE(SUM(CASE WHEN LOWER(q.status) = 'published' THEN 1 ELSE 0 END), 0),
                   COALESCE(SUM(CASE WHEN LOWER(q.status) = 'draft' THEN 1 ELSE 0 END), 0),
                   COALESCE(SUM(CASE WHEN LOWER(q.status) = 'draft' AND q.description LIKE '%Imported from Excel%' THEN 1 ELSE 0 END), 0)
            FROM Quiz q
            """)
    List<Object[]> getQuizAggregateCounts();
}
