package com.lms.backend.assignment;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AssignmentRepository extends JpaRepository<Assignment, String>, JpaSpecificationExecutor<Assignment> {
    @NonNull
    @Query("SELECT a FROM Assignment a WHERE a.status IS NULL OR LOWER(a.status) <> 'draft'")
    List<Assignment> findAllNonDraft();
}
