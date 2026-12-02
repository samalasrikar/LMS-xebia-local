package com.lms.backend.batch;

import com.lms.backend.exception.BadRequestException;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.trainer.Trainer;
import com.lms.backend.trainer.TrainerRepository;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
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

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class BatchService {

    @Autowired
    private BatchRepository batchRepository;

    @Autowired(required = false)
    private TrainerRepository trainerRepository;

    @Autowired(required = false)
    private StudentRepository studentRepository;

    @NonNull
    private Specification<Batch> getSpec(@Nullable String query, @Nullable String status) {
        LmsUserDetails user = AuthContextUtils.getCurrentUser().orElse(null);
        boolean restrictToTrainer = user != null && AuthContextUtils.isTrainer();
        boolean restrictToStudent = user != null && AuthContextUtils.isStudent();
        Set<String> trainerIdentifiers = restrictToTrainer
                ? resolveTrainerIdentifiers(Objects.requireNonNull(user))
                : Set.of();
        Set<String> studentKeys = restrictToStudent
                ? resolveStudentIdentifiers(Objects.requireNonNull(user))
                : Set.of();

        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (restrictToTrainer) {
                if (trainerIdentifiers.isEmpty()) {
                    predicates.add(cb.disjunction());
                } else {
                    predicates.add(cb.lower(root.<String>get("instructor")).in(trainerIdentifiers));
                }
            } else if (restrictToStudent) {
                if (studentKeys.isEmpty()) {
                    predicates.add(cb.disjunction());
                } else if (criteriaQuery != null) {
                    Subquery<String> subquery = criteriaQuery.subquery(String.class);
                    Root<Batch> subRoot = subquery.correlate(root);
                    Join<Batch, String> studentJoin = subRoot.join("studentIds");
                    subquery.select(studentJoin).where(studentJoin.in(studentKeys));
                    predicates.add(cb.exists(subquery));
                } else {
                    Join<Batch, String> studentJoin = root.join("studentIds");
                    predicates.add(studentJoin.in(studentKeys));
                }
            }

            if (query != null && !query.trim().isEmpty()) {
                String searchPattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.<String>get("name")), searchPattern),
                        cb.like(cb.lower(root.<String>get("course")), searchPattern),
                        cb.like(cb.lower(root.<String>get("instructor")), searchPattern)
                ));
            }

            if (status != null && !status.trim().isEmpty() && !"All".equalsIgnoreCase(status)) {
                predicates.add(cb.equal(cb.lower(root.<String>get("status")), status.trim().toLowerCase(Locale.ROOT)));
            }

            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    @NonNull
    private static Specification<Batch> hasStatusIgnoreCase(@NonNull String status) {
        String lowerStatus = status.toLowerCase(Locale.ROOT);
        return (root, criteriaQuery, cb) -> cb.equal(cb.lower(root.<String>get("status")), lowerStatus);
    }

    @Transactional(readOnly = true)
    public Page<Batch> getBatchesPaginated(@Nullable String query, @Nullable String status, @NonNull Pageable pageable) {
        return batchRepository.findAll(getSpec(query, status), pageable);
    }

    @Transactional(readOnly = true)
    public List<Batch> getBatches(@Nullable String query, @Nullable String status, @NonNull Sort sort) {
        return batchRepository.findAll(getSpec(query, status), sort);
    }

    @Transactional(readOnly = true)
    public List<Batch> getAllBatches() {
        return batchRepository.findAll(getSpec(null, null));
    }

    @Transactional(readOnly = true)
    public Optional<Batch> getBatchById(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        return batchRepository.findById(id).map(batch -> {
            verifyCanView(batch);
            return batch;
        });
    }

    private static void validateDateRange(@Nullable String startDate, @Nullable String endDate) {
        if (startDate != null && endDate != null && !startDate.isBlank() && !endDate.isBlank()) {
            if (endDate.compareTo(startDate) < 0) {
                throw new IllegalArgumentException("End date cannot be before start date");
            }
        }
    }

    @Transactional
    public Batch createBatch(@Nullable Batch batch) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "MANAGER", "TRAINER");
        if (batch == null) {
            throw new BadRequestException("Batch payload is required");
        }
        validateDateRange(batch.getStartDate(), batch.getEndDate());
        if (batch.getCapacity() != null && batch.getCapacity() < 0) {
            throw new IllegalArgumentException("Batch capacity cannot be negative");
        }
        if (batch.getId() == null || batch.getId().trim().isEmpty()) {
            batch.setId(generateUniqueBatchId());
        }
        if (batch.getStatus() == null || batch.getStatus().trim().isEmpty()) {
            batch.setStatus("Active");
        }
        if (AuthContextUtils.isTrainer() && (batch.getInstructor() == null || batch.getInstructor().isBlank())) {
            AuthContextUtils.getCurrentUserName().ifPresent(batch::setInstructor);
        }
        batch.setEnrolled(batch.getStudentIds() != null ? batch.getStudentIds().size() : 0);
        return batchRepository.save(batch);
    }

    @Transactional
    public Optional<Batch> updateBatch(@NonNull String id, @Nullable Batch updatedBatch) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "MANAGER", "TRAINER");
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        if (updatedBatch == null) {
            throw new BadRequestException("Batch update payload is required");
        }
        Batch existing = batchRepository.findById(id).orElse(null);
        if (existing == null) {
            return Optional.empty();
        }
        verifyTrainerOwnsBatch(existing, "Trainers can only modify batches they instruct");
        String resolvedStart = updatedBatch.getStartDate() != null ? updatedBatch.getStartDate() : existing.getStartDate();
        String resolvedEnd = updatedBatch.getEndDate() != null ? updatedBatch.getEndDate() : existing.getEndDate();
        validateDateRange(resolvedStart, resolvedEnd);
        if (updatedBatch.getCapacity() != null && updatedBatch.getCapacity() < 0) {
            throw new IllegalArgumentException("Batch capacity cannot be negative");
        }

        if (updatedBatch.getTitle() != null) existing.setTitle(updatedBatch.getTitle());
        if (updatedBatch.getName() != null) existing.setName(updatedBatch.getName());
        if (updatedBatch.getCourse() != null) existing.setCourse(updatedBatch.getCourse());
        if (updatedBatch.getCapacity() != null) existing.setCapacity(updatedBatch.getCapacity());
        if (updatedBatch.getStartDate() != null) existing.setStartDate(updatedBatch.getStartDate());
        if (updatedBatch.getEndDate() != null) existing.setEndDate(updatedBatch.getEndDate());
        if (updatedBatch.getStatus() != null) existing.setStatus(updatedBatch.getStatus());
        if (updatedBatch.getInstructor() != null) existing.setInstructor(updatedBatch.getInstructor());
        if (updatedBatch.getStudentIds() != null) {
            existing.setStudentIds(updatedBatch.getStudentIds());
        }
        return Optional.of(batchRepository.save(existing));
    }

    @Transactional
    public boolean deleteBatch(@NonNull String id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "MANAGER", "TRAINER");
        if (id == null || id.isBlank()) {
            return false;
        }
        Batch existing = batchRepository.findById(id).orElse(null);
        if (existing == null) {
            return false;
        }
        verifyTrainerOwnsBatch(existing, "Trainers can only modify batches they instruct");
        batchRepository.deleteById(id);
        return true;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getBatchStats() {
        Specification<Batch> baseSpec = getSpec(null, null);
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalBatches", batchRepository.count(baseSpec));
        stats.put("activeBatches", batchRepository.count(baseSpec.and(hasStatusIgnoreCase("active"))));
        stats.put("upcomingBatches", batchRepository.count(baseSpec.and(hasStatusIgnoreCase("upcoming"))));
        stats.put("completedBatches", batchRepository.count(baseSpec.and(hasStatusIgnoreCase("completed"))));
        return stats;
    }

    private String generateUniqueBatchId() {
        String candidate;
        do {
            candidate = "BT-" + ThreadLocalRandom.current().nextInt(1000, 10000);
        } while (batchRepository.existsById(candidate));
        return candidate;
    }

    private void verifyCanView(Batch batch) {
        Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
        if (currentUser.isEmpty() || AuthContextUtils.isAdminOrManager()) {
            return;
        }
        if (AuthContextUtils.isTrainer()) {
            verifyTrainerOwnsBatch(batch, "Trainers can only access batches they instruct");
        } else if (AuthContextUtils.isStudent()) {
            Set<String> studentKeys = resolveStudentIdentifiers(Objects.requireNonNull(currentUser.get()));
            List<String> enrolledIds = batch.getStudentIds() != null ? batch.getStudentIds() : List.of();
            boolean enrolled = enrolledIds.stream().anyMatch(studentKeys::contains);
            if (!enrolled) {
                throw new AccessDeniedException("Students can only view batches they are enrolled in");
            }
        }
    }

    private void verifyTrainerOwnsBatch(Batch batch, String deniedMessage) {
        if (!AuthContextUtils.isTrainer()) {
            return;
        }
        Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
        if (currentUser.isPresent()) {
            Set<String> identifiers = resolveTrainerIdentifiers(Objects.requireNonNull(currentUser.get()));
            String instructor = batch.getInstructor() != null ? batch.getInstructor().trim().toLowerCase(Locale.ROOT) : "";
            if (!identifiers.contains(instructor)) {
                throw new AccessDeniedException(deniedMessage);
            }
        }
    }

    public Set<String> resolveTrainerIdentifiers(@NonNull LmsUserDetails user) {
        Set<String> identifiers = new HashSet<>();
        addNormalized(identifiers, user.getId());
        addNormalized(identifiers, user.getEmail());
        addNormalized(identifiers, user.getName());
        if (trainerRepository != null) {
            List<Trainer> matching = trainerRepository.findMatchingTrainers(
                    user.getId(), user.getEmail(), user.getName());
            for (Trainer t : matching) {
                addNormalized(identifiers, t.getId());
                addNormalized(identifiers, t.getEmail());
                addNormalized(identifiers, t.getName());
            }
        }
        return identifiers;
    }

    private Set<String> resolveStudentIdentifiers(@NonNull LmsUserDetails user) {
        Set<String> ids = new HashSet<>();
        String userId = user.getId();
        if (userId != null && !userId.isBlank()) {
            ids.add(userId);
        }
        String email = user.getEmail();
        if (studentRepository != null && email != null) {
            studentRepository.findByEmail(email).ifPresent(s -> {
                if (s.getId() != null) {
                    ids.add(s.getId());
                }
            });
        }
        return ids;
    }

    private static void addNormalized(Set<String> set, @Nullable String value) {
        if (value != null && !value.isBlank()) {
            set.add(value.trim().toLowerCase(Locale.ROOT));
        }
    }
}
