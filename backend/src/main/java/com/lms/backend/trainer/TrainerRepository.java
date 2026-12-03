package com.lms.backend.trainer;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface TrainerRepository extends JpaRepository<Trainer, String>, JpaSpecificationExecutor<Trainer> {
    long countByStatus(String status);
    boolean existsByEmailIgnoreCase(String email);
    Optional<Trainer> findByEmailIgnoreCase(String email);

    @Query("SELECT t.id, t.email FROM Trainer t")
    List<Object[]> findAllIdAndEmail();

    @Query("SELECT t FROM Trainer t WHERE (:id IS NOT NULL AND LOWER(TRIM(t.id)) = LOWER(TRIM(:id))) OR (:email IS NOT NULL AND t.email IS NOT NULL AND LOWER(TRIM(t.email)) = LOWER(TRIM(:email))) OR (:name IS NOT NULL AND t.name IS NOT NULL AND LOWER(TRIM(t.name)) = LOWER(TRIM(:name)))")
    List<Trainer> findMatchingTrainers(@Param("id") String id, @Param("email") String email, @Param("name") String name);

    @Query("SELECT COALESCE(SUM(t.courses), 0) FROM Trainer t")
    long sumCourses();

    @Query("SELECT COALESCE(AVG(t.rating), 0) FROM Trainer t")
    double avgRating();
}
