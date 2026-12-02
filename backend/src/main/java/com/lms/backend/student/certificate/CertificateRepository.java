package com.lms.backend.student.certificate;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface CertificateRepository extends JpaRepository<Certificate, String>, JpaSpecificationExecutor<Certificate> {
    long countByStudentId(String studentId);
    long countByStudentIdIn(Collection<String> studentIds);
    List<Certificate> findByStudentId(String studentId);
    List<Certificate> findByStudentIdIn(Collection<String> studentIds);
}
