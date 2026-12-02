package com.lms.backend.student.grade;

import com.lms.backend.exception.BadRequestException;
import com.lms.backend.notification.NotificationService;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.student.StudentAccessResolver;
import com.lms.backend.student.certificate.CertificateRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class GradeService {

    @Autowired
    private GradeRepository repository;

    @Autowired
    private CertificateRepository certificateRepository;

    @Autowired(required = false)
    private StudentAccessResolver accessResolver;

    @Autowired(required = false)
    private NotificationService notificationService;

    @Transactional(readOnly = true)
    public Page<Grade> getGradesPaginated(
            @Nullable String studentId,
            @Nullable String semester,
            @Nullable String academicYear,
            @Nullable String query,
            @NonNull Pageable pageable) {
        Set<String> scopedIds = resolveScopedStudentIds(studentId);
        return repository.findAll(buildSpec(scopedIds, studentId, semester, academicYear, query), pageable);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getGradeStats(@Nullable String studentId) {
        Set<String> scopedIds = resolveScopedStudentIds(studentId);
        List<Grade> studentGrades = repository.findAll(buildSpec(scopedIds, studentId, null, null, null));

        long certificatesCount;
        if (scopedIds != null) {
            certificatesCount = scopedIds.isEmpty() ? 0L : certificateRepository.countByStudentIdIn(scopedIds);
        } else if (studentId != null && !studentId.isBlank()) {
            certificatesCount = certificateRepository.countByStudentId(studentId.trim());
        } else {
            certificatesCount = certificateRepository.count();
        }

        long completedCourses = 0;
        int creditsEarned = 0;
        double totalPercentage = 0;
        int gradedCoursesCount = 0;

        double totalPoints = 0;
        int totalCreditsForGpa = 0;

        for (Grade g : studentGrades) {
            int credits = g.getCredits() != null ? g.getCredits() : 0;
            if ("Completed".equalsIgnoreCase(g.getStatus())) {
                completedCourses++;
                creditsEarned += credits;
            }
            if (g.getPercentage() != null) {
                totalPercentage += g.getPercentage();
                gradedCoursesCount++;
            }

            Double points = getPointsForGrade(g.getGrade());
            if (points != null && credits > 0) {
                totalPoints += points * credits;
                totalCreditsForGpa += credits;
            }
        }

        double avgPercentage = gradedCoursesCount > 0 ? (totalPercentage / gradedCoursesCount) : 0.0;
        double cgpa = totalCreditsForGpa > 0 ? (totalPoints / totalCreditsForGpa) : 0.0;

        Map<String, Object> stats = new HashMap<>();
        stats.put("completedCourses", completedCourses);
        stats.put("creditsEarned", creditsEarned);
        stats.put("averagePercentage", Math.round(avgPercentage * 10.0) / 10.0);
        stats.put("cgpa", Math.round(cgpa * 100.0) / 100.0);
        stats.put("certificatesCount", certificatesCount);

        return stats;
    }

    @Transactional
    public Grade createGrade(@Nullable Grade grade) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "MANAGER", "TRAINER");
        if (grade == null) {
            throw new BadRequestException("Grade payload is required");
        }
        if (grade.getStudentId() == null || grade.getStudentId().isBlank()) {
            throw new BadRequestException("Student ID is required");
        }
        if (grade.getCourse() == null || grade.getCourse().isBlank()) {
            throw new BadRequestException("Course name is required");
        }
        validatePercentage(grade.getPercentage());
        if ((grade.getGrade() == null || grade.getGrade().isBlank()) && grade.getPercentage() != null) {
            grade.setGrade(toLetterGrade(grade.getPercentage()));
        }
        if (grade.getCredits() == null) {
            grade.setCredits(3);
        }
        if (grade.getStatus() == null || grade.getStatus().isBlank()) {
            grade.setStatus("Completed");
        }
        Grade saved = repository.save(grade);
        notifyGradePublished(saved);
        return saved;
    }

    @Transactional
    public Optional<Grade> updateGrade(@NonNull Long id, @Nullable Grade updated) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "MANAGER", "TRAINER");
        if (updated == null) {
            throw new BadRequestException("Grade update payload is required");
        }
        Grade existing = repository.findById(id).orElse(null);
        if (existing == null) {
            return Optional.empty();
        }
        if (updated.getPercentage() != null) {
            validatePercentage(updated.getPercentage());
            existing.setPercentage(updated.getPercentage());
        }
        if (updated.getGrade() != null && !updated.getGrade().isBlank()) {
            existing.setGrade(updated.getGrade());
        } else if (updated.getPercentage() != null) {
            existing.setGrade(toLetterGrade(updated.getPercentage()));
        }
        if (updated.getCourse() != null) existing.setCourse(updated.getCourse());
        if (updated.getInstructor() != null) existing.setInstructor(updated.getInstructor());
        if (updated.getCredits() != null) existing.setCredits(updated.getCredits());
        if (updated.getSemester() != null) existing.setSemester(updated.getSemester());
        if (updated.getAcademicYear() != null) existing.setAcademicYear(updated.getAcademicYear());
        if (updated.getStatus() != null) existing.setStatus(updated.getStatus());
        return Optional.of(repository.save(existing));
    }

    @Transactional
    public boolean deleteGrade(@NonNull Long id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "MANAGER");
        if (repository.existsById(id)) {
            repository.deleteById(id);
            return true;
        }
        return false;
    }

    public Double getPointsForGrade(String letterGrade) {
        if (letterGrade == null) return null;
        return switch (letterGrade.trim().toUpperCase()) {
            case "A+", "A" -> 4.0;
            case "A-" -> 3.7;
            case "B+" -> 3.3;
            case "B" -> 3.0;
            case "B-" -> 2.7;
            case "C+" -> 2.3;
            case "C" -> 2.0;
            case "D" -> 1.0;
            case "F" -> 0.0;
            default -> null;
        };
    }

    private String toLetterGrade(int percentage) {
        if (percentage >= 95) return "A+";
        if (percentage >= 90) return "A";
        if (percentage >= 85) return "A-";
        if (percentage >= 80) return "B+";
        if (percentage >= 75) return "B";
        if (percentage >= 70) return "B-";
        if (percentage >= 65) return "C+";
        if (percentage >= 60) return "C";
        if (percentage >= 50) return "D";
        return "F";
    }

    private void validatePercentage(Integer percentage) {
        if (percentage != null && (percentage < 0 || percentage > 100)) {
            throw new BadRequestException("Grade percentage must be between 0 and 100");
        }
    }

    private void notifyGradePublished(Grade saved) {
        if (notificationService == null) {
            return;
        }
        try {
            notificationService.createNotification(
                    saved.getStudentId(),
                    "student",
                    "reminder",
                    "ClipboardList",
                    "Grade Published: " + saved.getCourse(),
                    "You received grade " + saved.getGrade()
                            + (saved.getPercentage() != null ? " (" + saved.getPercentage() + "%)" : "")
                            + " in " + saved.getCourse() + "."
            );
        } catch (Exception ignored) {
        }
    }

    @Nullable
    private Set<String> resolveScopedStudentIds(@Nullable String requestedStudentId) {
        if (accessResolver == null) {
            return null;
        }
        if (AuthContextUtils.isStudent()) {
            accessResolver.resolveEffectiveStudentId(requestedStudentId);
            return accessResolver.resolveAccessibleStudentIds();
        }
        if (AuthContextUtils.isTrainer()) {
            if (requestedStudentId != null && !requestedStudentId.isBlank()) {
                String validId = accessResolver.resolveEffectiveStudentId(requestedStudentId);
                return validId != null ? Set.of(validId) : Set.of();
            }
            return accessResolver.resolveAccessibleStudentIds();
        }
        return null;
    }

    @NonNull
    private Specification<Grade> buildSpec(
            @Nullable Set<String> scopedIds,
            @Nullable String requestedStudentId,
            @Nullable String semester,
            @Nullable String academicYear,
            @Nullable String query) {
        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (scopedIds != null) {
                if (scopedIds.isEmpty()) {
                    predicates.add(cb.disjunction());
                } else {
                    predicates.add(root.get("studentId").in(scopedIds));
                }
            } else if (requestedStudentId != null && !requestedStudentId.trim().isEmpty()) {
                predicates.add(cb.equal(root.get("studentId"), requestedStudentId.trim()));
            }

            if (semester != null && !semester.trim().isEmpty() && !"all".equalsIgnoreCase(semester)) {
                predicates.add(cb.equal(root.get("semester"), semester));
            }

            if (academicYear != null && !academicYear.trim().isEmpty() && !"all".equalsIgnoreCase(academicYear)) {
                predicates.add(cb.equal(root.get("academicYear"), academicYear));
            }

            if (query != null && !query.trim().isEmpty()) {
                String searchPattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("course")), searchPattern),
                        cb.like(cb.lower(root.get("instructor")), searchPattern)
                ));
            }

            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(Predicate[]::new));
        };
    }
}
