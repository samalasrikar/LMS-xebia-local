package com.lms.backend.assessment;

import com.lms.backend.exception.BadRequestException;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.student.StudentAccessResolver;
import jakarta.persistence.criteria.Predicate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class AssessmentService {

    @Autowired
    private AssessmentRepository repository;

    @Autowired(required = false)
    private StudentAccessResolver studentAccessResolver;

    @Transactional(readOnly = true)
    public Page<Assessment> getAssessmentsPaginated(@Nullable String query, @NonNull Pageable pageable) {
        return repository.findAll(buildVisibilitySpec(query), pageable);
    }

    @Transactional(readOnly = true)
    public Optional<Assessment> getAssessmentById(@NonNull Long id) {
        return repository.findById(id).map(assessment -> {
            verifyCanView(assessment);
            return assessment;
        });
    }

    @Transactional
    public Assessment createAssessment(@Nullable Assessment assessment) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (assessment == null) {
            throw new BadRequestException("Assessment payload is required");
        }
        if (assessment.getName() == null || assessment.getName().isBlank()) {
            throw new BadRequestException("Assessment name is required");
        }
        verifyTrainerCanManageCourse(assessment.getCourse());
        if (assessment.getStatus() == null || assessment.getStatus().isBlank()) {
            assessment.setStatus("Active");
        }
        if (assessment.getCreatedBy() == null || assessment.getCreatedBy().isBlank()) {
            AuthContextUtils.getCurrentUserId().ifPresent(assessment::setCreatedBy);
        }
        return repository.save(assessment);
    }

    @Transactional
    public Optional<Assessment> updateAssessment(@NonNull Long id, @Nullable Assessment updated) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (updated == null) {
            throw new BadRequestException("Assessment update payload is required");
        }
        Assessment existing = repository.findById(id).orElse(null);
        if (existing == null) {
            return Optional.empty();
        }
        verifyCanModify(existing);
        if (existing.getCourse() != null && !existing.getCourse().isBlank()) {
            verifyTrainerCanManageCourse(existing.getCourse());
        }
        if (updated.getCourse() != null && !updated.getCourse().isBlank()) {
            verifyTrainerCanManageCourse(updated.getCourse());
        }
        if (updated.getName() != null && !updated.getName().isBlank()) {
            existing.setName(updated.getName().trim());
        }
        if (updated.getCourse() != null) existing.setCourse(updated.getCourse());
        if (updated.getQuestions() != null) existing.setQuestions(updated.getQuestions());
        if (updated.getDuration() != null) existing.setDuration(updated.getDuration());
        if (updated.getPassScore() != null) existing.setPassScore(updated.getPassScore());
        if (updated.getStatus() != null && !updated.getStatus().isBlank()) {
            existing.setStatus(updated.getStatus());
        }
        return Optional.of(repository.save(existing));
    }

    @Transactional
    public boolean deleteAssessment(@NonNull Long id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        Assessment existing = repository.findById(id).orElse(null);
        if (existing == null) {
            return false;
        }
        verifyCanModify(existing);
        if (existing.getCourse() != null && !existing.getCourse().isBlank()) {
            verifyTrainerCanManageCourse(existing.getCourse());
        }
        repository.deleteById(id);
        return true;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getAssessmentStats() {
        List<Assessment> visible = repository.findAll(buildVisibilitySpec(null));
        long total = visible.size();
        long activeCount = 0;
        long draftCount = 0;
        double passSum = 0.0;
        int passCount = 0;
        for (Assessment a : visible) {
            if ("Active".equalsIgnoreCase(a.getStatus())) {
                activeCount++;
            } else if ("Draft".equalsIgnoreCase(a.getStatus())) {
                draftCount++;
            }
            OptionalDouble parsed = parseNumericScore(a.getPassScore());
            if (parsed.isPresent()) {
                passSum += parsed.getAsDouble();
                passCount++;
            }
        }
        double avgPassScore = passCount > 0 ? passSum / passCount : 0.0;

        Map<String, Object> stats = new HashMap<>();
        stats.put("totalAssessments", total);
        stats.put("activeCount", activeCount);
        stats.put("draftCount", draftCount);
        stats.put("avgPassScore", Math.round(avgPassScore * 10.0) / 10.0);
        return stats;
    }

    @NonNull
    private Specification<Assessment> buildVisibilitySpec(@Nullable String query) {
        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
            if (currentUser.isPresent()) {
                LmsUserDetails user = currentUser.get();
                if ("STUDENT".equalsIgnoreCase(user.getRole())) {
                    predicates.add(cb.or(
                            cb.equal(cb.lower(root.get("status")), "active"),
                            cb.equal(cb.lower(root.get("status")), "published")
                    ));
                } else if ("TRAINER".equalsIgnoreCase(user.getRole())) {
                    predicates.add(cb.or(
                            cb.notEqual(cb.lower(root.get("status")), "draft"),
                            cb.isNull(root.get("createdBy")),
                            cb.equal(root.get("createdBy"), user.getId())
                    ));
                    if (studentAccessResolver != null) {
                        Set<String> taughtCourses = studentAccessResolver.resolveTrainerCourseTitlesLower(user);
                        if (taughtCourses.isEmpty()) {
                            predicates.add(cb.disjunction());
                        } else {
                            predicates.add(cb.lower(cb.trim(root.get("course"))).in(taughtCourses));
                        }
                    }
                }
            }

            if (query != null && !query.trim().isEmpty()) {
                String searchPattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("name")), searchPattern),
                        cb.like(cb.lower(root.get("course")), searchPattern)
                ));
            }

            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static void verifyCanView(Assessment assessment) {
        if (AuthContextUtils.isStudent()) {
            String status = assessment.getStatus();
            if (!"Active".equalsIgnoreCase(status) && !"Published".equalsIgnoreCase(status)) {
                throw new AccessDeniedException("Students cannot access unpublished assessments");
            }
        } else if (AuthContextUtils.isTrainer()) {
            String currentUserId = AuthContextUtils.getCurrentUserId().orElse("");
            if ("Draft".equalsIgnoreCase(assessment.getStatus())
                    && assessment.getCreatedBy() != null
                    && !assessment.getCreatedBy().equals(currentUserId)) {
                throw new AccessDeniedException("Trainers cannot access another trainer's draft assessment");
            }
        }
    }

    private void verifyTrainerCanManageCourse(@Nullable String courseTitle) {
        if (!AuthContextUtils.isTrainer() || studentAccessResolver == null) {
            return;
        }
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isEmpty()) {
            return;
        }
        Set<String> taughtTitles = studentAccessResolver.resolveTrainerCourseTitlesLower(
                Objects.requireNonNull(currentUserOpt.get()));
        String normalized = courseTitle != null ? courseTitle.trim().toLowerCase(Locale.ROOT) : "";
        if (normalized.isEmpty() || !taughtTitles.contains(normalized)) {
            throw new AccessDeniedException("Trainers can only manage assessments for courses they actively teach");
        }
    }

    private static void verifyCanModify(Assessment existing) {
        if (AuthContextUtils.isTrainer()) {
            String currentUserId = AuthContextUtils.getCurrentUserId().orElse("");
            if (existing.getCreatedBy() != null && !existing.getCreatedBy().equals(currentUserId)) {
                throw new AccessDeniedException("Trainers can only modify assessments they created");
            }
        }
    }

    private static OptionalDouble parseNumericScore(@Nullable String raw) {
        if (raw == null || raw.isBlank()) {
            return OptionalDouble.empty();
        }
        String cleaned = raw.replace("%", "").trim();
        try {
            double val = Double.parseDouble(cleaned);
            return (val >= 0 && val <= 100) ? OptionalDouble.of(val) : OptionalDouble.empty();
        } catch (NumberFormatException e) {
            return OptionalDouble.empty();
        }
    }
}
