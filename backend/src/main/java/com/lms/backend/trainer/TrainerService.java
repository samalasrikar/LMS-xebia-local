package com.lms.backend.trainer;

import com.lms.backend.exception.BadRequestException;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import jakarta.persistence.criteria.Predicate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class TrainerService {

    @Autowired
    private TrainerRepository trainerRepository;

    @NonNull
    private Specification<Trainer> getSpec(@Nullable String query, @Nullable String status) {
        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
            if (currentUser.isPresent()) {
                LmsUserDetails user = currentUser.get();
                if (AuthContextUtils.isTrainer()) {
                    List<Predicate> selfPredicates = new ArrayList<>();
                    String userId = user.getId();
                    if (userId != null) {
                        selfPredicates.add(cb.equal(root.get("id"), userId));
                    }
                    String userEmail = user.getEmail();
                    if (userEmail != null) {
                        selfPredicates.add(cb.equal(cb.lower(root.get("email")), userEmail.trim().toLowerCase(Locale.ROOT)));
                    }
                    String userName = user.getName();
                    if (userName != null) {
                        selfPredicates.add(cb.equal(cb.lower(root.get("name")), userName.trim().toLowerCase(Locale.ROOT)));
                    }
                    predicates.add(selfPredicates.isEmpty() ? cb.disjunction() : cb.or(selfPredicates.toArray(Predicate[]::new)));
                } else if (AuthContextUtils.isStudent()) {
                    predicates.add(cb.equal(cb.lower(root.get("status")), "active"));
                }
            }

            if (query != null && !query.trim().isEmpty()) {
                String searchPattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("name")), searchPattern),
                        cb.like(cb.lower(root.get("dept")), searchPattern)
                ));
            }

            if (status != null && !status.trim().isEmpty() && !"All".equalsIgnoreCase(status)) {
                predicates.add(cb.equal(cb.lower(root.get("status")), status.trim().toLowerCase(Locale.ROOT)));
            }

            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    @Transactional(readOnly = true)
    public Page<Trainer> getTrainersPaginated(@Nullable String query, @Nullable String status, @NonNull Pageable pageable) {
        return trainerRepository.findAll(getSpec(query, status), pageable);
    }

    @Transactional(readOnly = true)
    public List<Trainer> getTrainers(@Nullable String query, @Nullable String status, @NonNull Sort sort) {
        return trainerRepository.findAll(getSpec(query, status), sort);
    }

    @Transactional(readOnly = true)
    public List<Trainer> getAllTrainers() {
        return trainerRepository.findAll(getSpec(null, null));
    }

    @Transactional(readOnly = true)
    public Optional<Trainer> getTrainerById(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        return trainerRepository.findById(id).map(trainer -> {
            verifyCanView(trainer);
            return trainer;
        });
    }

    @Transactional
    public Trainer createTrainer(@Nullable Trainer trainer) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "MANAGER");
        if (trainer == null) {
            throw new BadRequestException("Trainer payload is required");
        }
        if (trainer.getName() == null || trainer.getName().isBlank()) {
            throw new BadRequestException("Trainer name is required");
        }
        if (trainer.getId() == null || trainer.getId().trim().isEmpty()) {
            trainer.setId("t_" + System.currentTimeMillis());
        }
        if (trainer.getStatus() == null || trainer.getStatus().trim().isEmpty()) {
            trainer.setStatus("Active");
        }
        if (trainer.getRating() == null) {
            trainer.setRating(5.0);
        }
        if (trainer.getCourses() == null) {
            trainer.setCourses(0);
        }
        if (trainer.getLearners() == null) {
            trainer.setLearners(0);
        }
        if (trainer.getImg() == null || trainer.getImg().trim().isEmpty()) {
            trainer.setImg("https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150");
        }
        return trainerRepository.save(trainer);
    }

    @Transactional
    public Optional<Trainer> updateTrainer(@NonNull String id, @Nullable Trainer updated) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "MANAGER", "TRAINER");
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        if (updated == null) {
            throw new BadRequestException("Trainer update payload is required");
        }
        Trainer existing = trainerRepository.findById(id).orElse(null);
        if (existing == null) {
            return Optional.empty();
        }
        if (AuthContextUtils.isTrainer() && !isSelfTrainer(existing)) {
            throw new AccessDeniedException("Trainers can only update their own profile");
        }
        if (updated.getName() != null) existing.setName(updated.getName());
        if (updated.getEmail() != null) existing.setEmail(updated.getEmail());
        if (updated.getRole() != null) existing.setRole(updated.getRole());
        if (updated.getDept() != null) existing.setDept(updated.getDept());
        if (updated.getImg() != null) existing.setImg(updated.getImg());
        if (AuthContextUtils.isAdminOrManager() || !AuthContextUtils.isAuthenticated()) {
            if (updated.getCourses() != null) existing.setCourses(updated.getCourses());
            if (updated.getLearners() != null) existing.setLearners(updated.getLearners());
            if (updated.getRating() != null) existing.setRating(updated.getRating());
            if (updated.getStatus() != null) existing.setStatus(updated.getStatus());
        }
        return Optional.of(trainerRepository.save(existing));
    }

    @Transactional
    public boolean deleteTrainer(@NonNull String id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "MANAGER");
        if (id == null || id.isBlank()) {
            return false;
        }
        if (trainerRepository.existsById(id)) {
            trainerRepository.deleteById(id);
            return true;
        }
        return false;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getTrainerStats() {
        List<Trainer> visible = trainerRepository.findAll(getSpec(null, null));
        long total = visible.size();
        long active = 0;
        long totalCoursesAssigned = 0;
        double ratingSum = 0.0;
        int ratingCount = 0;
        for (Trainer t : visible) {
            if ("Active".equalsIgnoreCase(t.getStatus())) {
                active++;
            }
            if (t.getCourses() != null) {
                totalCoursesAssigned += t.getCourses();
            }
            if (t.getRating() != null) {
                ratingSum += t.getRating();
                ratingCount++;
            }
        }
        double avgRating = ratingCount > 0 ? ratingSum / ratingCount : 0.0;

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalTrainers", total);
        stats.put("activeTrainers", active);
        stats.put("totalCoursesAssigned", totalCoursesAssigned);
        stats.put("averageRating", Math.round(avgRating * 10.0) / 10.0);
        return stats;
    }

    private void verifyCanView(Trainer trainer) {
        if (!AuthContextUtils.isAuthenticated() || AuthContextUtils.isAdminOrManager()) {
            return;
        }
        if (AuthContextUtils.isTrainer() && !isSelfTrainer(trainer)) {
            throw new AccessDeniedException("Trainers can only view their own trainer record");
        }
        if (AuthContextUtils.isStudent() && !"Active".equalsIgnoreCase(trainer.getStatus())) {
            throw new AccessDeniedException("Students can only view active trainers");
        }
    }

    private boolean isSelfTrainer(Trainer trainer) {
        Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
        if (currentUser.isEmpty()) {
            return false;
        }
        LmsUserDetails user = currentUser.get();
        return equalsIgnoreCase(trainer.getId(), user.getId())
                || equalsIgnoreCase(trainer.getEmail(), user.getEmail())
                || equalsIgnoreCase(trainer.getName(), user.getName());
    }

    private static boolean equalsIgnoreCase(@Nullable String a, @Nullable String b) {
        return a != null && b != null && a.trim().equalsIgnoreCase(b.trim());
    }
}
