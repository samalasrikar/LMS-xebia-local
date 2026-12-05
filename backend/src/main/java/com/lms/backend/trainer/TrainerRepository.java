package com.lms.backend.trainer;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Repository;

@Repository
public interface TrainerRepository extends JpaRepository<Trainer, String>, JpaSpecificationExecutor<Trainer> {
    long countByStatus(@NonNull String status);
    boolean existsByEmailIgnoreCase(@NonNull String email);
    @NonNull
    Optional<Trainer> findByEmailIgnoreCase(@NonNull String email);

    @NonNull
    @Query("SELECT t.id, t.email FROM Trainer t")
    List<Object[]> findAllIdAndEmail();

    @NonNull
    @Query("SELECT t FROM Trainer t WHERE (:id IS NOT NULL AND LOWER(TRIM(t.id)) = LOWER(TRIM(:id))) OR (:email IS NOT NULL AND t.email IS NOT NULL AND LOWER(TRIM(t.email)) = LOWER(TRIM(:email))) OR (:name IS NOT NULL AND t.name IS NOT NULL AND LOWER(TRIM(t.name)) = LOWER(TRIM(:name)))")
    List<Trainer> findMatchingTrainers(
            @Param("id") @Nullable String id,
            @Param("email") @Nullable String email,
            @Param("name") @Nullable String name);

    @Query("SELECT COALESCE(SUM(t.courses), 0) FROM Trainer t")
    long sumCourses();

    @Query("SELECT COALESCE(AVG(t.rating), 0) FROM Trainer t")
    double avgRating();
}
