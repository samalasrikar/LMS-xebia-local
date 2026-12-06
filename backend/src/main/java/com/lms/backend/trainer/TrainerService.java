package com.lms.backend.trainer;

import com.lms.backend.batch.Batch;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.exception.ResourceAlreadyExistsException;
import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.security.AccountProvisioningService;
import com.lms.backend.security.AppUser;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.security.PasswordResetAudit;
import com.lms.backend.student.dto.PasswordResetResponse;
import com.lms.backend.trainer.dto.TrainerRequest;
import com.lms.backend.trainer.dto.TrainerResponse;
import jakarta.persistence.criteria.Predicate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class TrainerService {

    private static final Logger log = LoggerFactory.getLogger(TrainerService.class);
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "name", "email", "dept", "specialization", "status", "courses", "learners", "rating", "createdAt", "id"
    );

    private final TrainerRepository trainerRepository;
    private final BatchRepository batchRepository;
    private final CourseRepository courseRepository;
    private final TrainerAssignmentRepository trainerAssignmentRepository;
    private final TrainerAssignmentService trainerAssignmentService;
    private final AccountProvisioningService accountProvisioningService;

    public TrainerService(
            TrainerRepository trainerRepository,
            BatchRepository batchRepository,
            CourseRepository courseRepository,
            TrainerAssignmentRepository trainerAssignmentRepository,
            TrainerAssignmentService trainerAssignmentService,
            AccountProvisioningService accountProvisioningService) {
        this.trainerRepository = trainerRepository;
        this.batchRepository = batchRepository;
        this.courseRepository = courseRepository;
        this.trainerAssignmentRepository = trainerAssignmentRepository;
        this.trainerAssignmentService = trainerAssignmentService;
        this.accountProvisioningService = accountProvisioningService;
    }

    private Specification<Trainer> getSpec(@Nullable String query, @Nullable String status) {
        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
            if (currentUser.isPresent()) {
                LmsUserDetails user = currentUser.get();
                if (AuthContextUtils.isTrainer()) {
                    List<Predicate> selfPredicates = new ArrayList<>();
                    String userId = user.getId();
                    if (userId != null && !userId.isBlank()) {
                        selfPredicates.add(cb.equal(root.get("id"), userId.trim()));
                    }
                    String userEmail = user.getEmail();
                    if (userEmail != null && !userEmail.isBlank()) {
                        selfPredicates.add(cb.equal(cb.lower(cb.coalesce(root.get("email"), "")), userEmail.trim().toLowerCase(Locale.ROOT)));
                    }
                    predicates.add(selfPredicates.isEmpty() ? cb.disjunction() : cb.or(selfPredicates.toArray(Predicate[]::new)));
                } else if (AuthContextUtils.isStudent()) {
                    predicates.add(cb.equal(cb.lower(root.get("status")), "active"));
                }
            }

            if (query != null && !query.trim().isEmpty()) {
                String searchPattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(cb.coalesce(root.get("name"), "")), searchPattern),
                        cb.like(cb.lower(cb.coalesce(root.get("email"), "")), searchPattern),
                        cb.like(cb.lower(cb.coalesce(root.get("phoneNumber"), "")), searchPattern),
                        cb.like(cb.lower(cb.coalesce(root.get("specialization"), "")), searchPattern),
                        cb.like(cb.lower(cb.coalesce(root.get("dept"), "")), searchPattern),
                        cb.like(cb.lower(cb.coalesce(root.get("id"), "")), searchPattern)
                ));
            }

            if (status != null && !status.trim().isEmpty() && !"All".equalsIgnoreCase(status)) {
                predicates.add(cb.equal(cb.lower(cb.coalesce(root.get("status"), "")), status.trim().toLowerCase(Locale.ROOT)));
            }

            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    public Page<TrainerResponse> getTrainersPaginated(@Nullable String query, @Nullable String status, @NonNull Pageable pageable) {
        int safePage = Math.max(pageable.getPageNumber(), 0);
        int safeSize = Math.min(Math.max(pageable.getPageSize(), 1), 100);
        Pageable sanitizedPageable = PageRequest.of(safePage, safeSize, sanitizeSort(pageable.getSort()));
        Page<Trainer> page = trainerRepository.findAll(getSpec(query, status), sanitizedPageable);
        List<TrainerResponse> mapped = mapTrainersBatch(page.getContent());
        return new PageImpl<>(mapped, sanitizedPageable, page.getTotalElements());
    }

    public List<TrainerResponse> getTrainers(@Nullable String query, @Nullable String status, @NonNull Sort sort) {
        List<Trainer> trainers = trainerRepository.findAll(getSpec(query, status), sanitizeSort(sort));
        return mapTrainersBatch(trainers);
    }

    public List<TrainerResponse> getAllTrainers() {
        return mapTrainersBatch(trainerRepository.findAll(getSpec(null, null)));
    }

    public Optional<TrainerResponse> getTrainerById(@NonNull String id) {
        Trainer trainer = trainerRepository.findById(id).orElse(null);
        if (trainer == null) {
            return Optional.empty();
        }
        verifyCanView(trainer);
        return Optional.of(mapSingleTrainer(trainer));
    }

    @Transactional
    public TrainerResponse createTrainer(@NonNull TrainerRequest request) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");

        String name = accountProvisioningService.normalizeRequiredText(
                request.getName(), "Trainer full name is required");
        String email = accountProvisioningService.normalizeAndValidateEmail(request.getEmail());
        String normalizedPhone = accountProvisioningService.normalizePhoneNumber(request.getPhoneNumber());
        String specialization = accountProvisioningService.normalizeOptionalText(request.getSpecialization());
        String dept = resolveOptionalDept(request);
        String designation = resolveOptionalDesignation(request.getRole());
        boolean canEditContent = Boolean.TRUE.equals(request.getCanEditCourseContent());

        ensureEmailAvailable(email, null);
        accountProvisioningService.ensurePhoneAvailableInUsers(normalizedPhone, null, null);

        String trainerId = "TRN-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10).toUpperCase(Locale.ROOT);
        String accountDept = !dept.isBlank() ? dept : specialization;
        AppUser provisionedUser = accountProvisioningService.provisionAccount(
                trainerId, name, email, normalizedPhone, "TRAINER", accountDept);
        accountProvisioningService.updateCourseContentEditPermission(provisionedUser, canEditContent);

        Trainer trainer = new Trainer();
        trainer.setId(trainerId);
        trainer.setName(name);
        trainer.setEmail(email);
        trainer.setPhoneNumber(normalizedPhone);
        trainer.setSpecialization(specialization);
        trainer.setRole(designation);
        trainer.setDept(dept);
        trainer.setStatus("Active");
        trainer.setCourses(0);
        trainer.setLearners(0);
        trainer.setRating(request.getRating() != null ? request.getRating() : 0.0);
        trainer.setCanEditCourseContent(canEditContent);
        trainer.setImg(accountProvisioningService.normalizeOptionalText(request.getImg()));
        trainer.setCreatedAt(provisionedUser.getCreatedAt());

        Trainer saved = trainerRepository.saveAndFlush(trainer);

        // Newly created trainers always start with zero batch and zero course assignments.
        log.info("Onboarded trainer {} ({}) with zero teaching assignments and mandatory first-login password change",
                trainerId, email);
        return mapSingleTrainer(saved);
    }

    @Transactional
    public Optional<TrainerResponse> updateTrainer(@NonNull String id, @NonNull TrainerRequest request) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        Trainer existing = trainerRepository.findById(id).orElse(null);
        if (existing == null) {
            return Optional.empty();
        }

        boolean isAdmin = !AuthContextUtils.isAuthenticated() || AuthContextUtils.isAdmin();
        if (!isAdmin && !isSelfTrainer(existing)) {
            throw new AccessDeniedException("Trainers can only update their own trainer record");
        }

        if (!isAdmin) {
            if (request.getStatus() != null && !equalsIgnoreCase(request.getStatus(), existing.getStatus())) {
                throw new AccessDeniedException("Only admins can change trainer account status");
            }
            if (request.getCanEditCourseContent() != null
                    && !Objects.equals(request.getCanEditCourseContent(), existing.isCanEditCourseContent())) {
                throw new AccessDeniedException("Only admins can change course content editing permissions");
            }
        }

        String existingId = existing.getId();
        String existingEmail = existing.getEmail();
        AppUser appUser = accountProvisioningService
                .findLinkedAppUser(existingId, existingEmail).orElse(null);

        String name = accountProvisioningService.normalizeRequiredText(
                request.getName(), "Trainer full name is required");
        String email = accountProvisioningService.normalizeAndValidateEmail(request.getEmail());
        String existingPhone = (appUser != null && appUser.getPhoneNumber() != null && !appUser.getPhoneNumber().isBlank())
                ? appUser.getPhoneNumber()
                : existing.getPhoneNumber();
        String normalizedPhone = accountProvisioningService.resolvePhoneForUpdate(request.getPhoneNumber(), existingPhone);
        String specialization = request.getSpecialization() != null
                ? request.getSpecialization().trim()
                : accountProvisioningService.normalizeOptionalText(existing.getSpecialization());
        String dept = (request.getDept() != null || request.getDepartment() != null)
                ? resolveOptionalDept(request)
                : accountProvisioningService.normalizeOptionalText(existing.getDept());

        ensureEmailAvailable(email, existing);
        accountProvisioningService.ensurePhoneAvailableInUsers(normalizedPhone, existingId, existingEmail);

        boolean nextActive = !"Inactive".equalsIgnoreCase(existing.getStatus());
        if (isAdmin && request.getStatus() != null && !request.getStatus().isBlank()) {
            nextActive = !"Inactive".equalsIgnoreCase(request.getStatus().trim());
        }

        existing.setName(name);
        existing.setEmail(email);
        existing.setPhoneNumber(normalizedPhone);
        existing.setSpecialization(specialization);
        existing.setDept(dept);
        if (request.getRole() != null && !request.getRole().isBlank()) {
            existing.setRole(request.getRole().trim());
        } else if (existing.getRole() == null || existing.getRole().isBlank()) {
            existing.setRole("Trainer");
        }
        if (request.getImg() != null) {
            existing.setImg(request.getImg().trim());
        }
        if (isAdmin) {
            existing.setStatus(nextActive ? "Active" : "Inactive");
            if (request.getRating() != null) {
                existing.setRating(request.getRating());
            }
            if (request.getCanEditCourseContent() != null) {
                existing.setCanEditCourseContent(request.getCanEditCourseContent());
            }
        }

        Trainer saved = trainerRepository.save(existing);

        String accountDept = !dept.isBlank() ? dept : specialization;
        accountProvisioningService.updateLinkedAccount(
                appUser, name, email, normalizedPhone, accountDept, nextActive);
        if (isAdmin && request.getCanEditCourseContent() != null) {
            accountProvisioningService.updateCourseContentEditPermission(
                    appUser, Boolean.TRUE.equals(request.getCanEditCourseContent()));
        }

        log.info("Updated trainer profile {}", id);
        return Optional.of(mapSingleTrainer(saved));
    }

    @Transactional
    public TrainerResponse updateCourseContentEditPermission(@NonNull String id, boolean canEditCourseContent) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        Trainer trainer = trainerRepository.findById(id).orElse(null);
        if (trainer == null) {
            throw new ResourceNotFoundException("Trainer not found with id: " + id);
        }
        AppUser appUser = accountProvisioningService
                .findLinkedAppUser(trainer.getId(), trainer.getEmail()).orElse(null);

        trainer.setCanEditCourseContent(canEditCourseContent);
        trainerRepository.save(trainer);
        accountProvisioningService.updateCourseContentEditPermission(appUser, canEditCourseContent);

        log.info("Updated course content editing permission for trainer {} -> {}", id, canEditCourseContent);
        return mapSingleTrainer(trainer);
    }

    @Transactional
    public TrainerResponse updateTrainerStatus(@NonNull String id, boolean active) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        Trainer trainer = trainerRepository.findById(id).orElse(null);
        if (trainer == null) {
            throw new ResourceNotFoundException("Trainer not found with id: " + id);
        }
        AppUser appUser = accountProvisioningService
                .findLinkedAppUser(trainer.getId(), trainer.getEmail()).orElse(null);

        trainer.setStatus(active ? "Active" : "Inactive");
        trainerRepository.save(trainer);
        accountProvisioningService.updateAccountActiveStatus(appUser, active);

        log.info("Updated trainer {} status to {}", id, active ? "Active" : "Inactive");
        return mapSingleTrainer(trainer);
    }

    @Transactional
    public PasswordResetResponse resetTrainerPassword(@NonNull String id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        Trainer trainer = trainerRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Trainer not found with id: " + id));
        AppUser appUser = accountProvisioningService
                .findLinkedAppUser(trainer.getId(), trainer.getEmail()).orElse(null);

        String accountDept = (trainer.getDept() != null && !trainer.getDept().isBlank())
                ? trainer.getDept()
                : trainer.getSpecialization();
        boolean active = !"Inactive".equalsIgnoreCase(trainer.getStatus());

        PasswordResetResponse response = accountProvisioningService.provisionOrResetTemporaryPassword(
                appUser,
                id,
                trainer.getName(),
                trainer.getEmail(),
                trainer.getPhoneNumber(),
                "TRAINER",
                accountDept,
                active,
                "trainer");

        if (trainer.getCreatedAt() == null) {
            trainer.setCreatedAt(LocalDateTime.now());
            trainerRepository.save(trainer);
        }
        return response;
    }

    @Transactional
    public TrainerResponse assignBatches(@NonNull String id, @Nullable Collection<String> batchIds) {
        throw new BadRequestException(
                "Batch-level trainer assignment is disabled because assigning a batch must not auto-assign all its courses. "
                        + "Use Manage Assignments (/api/trainers/" + id + "/assignments/batch/{batchId}) to assign explicit batch courses.");
    }

    public List<PasswordResetAudit> getPasswordResetAudits(@NonNull String id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        Trainer trainer = trainerRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Trainer not found with id: " + id));
        AppUser appUser = accountProvisioningService
                .findLinkedAppUser(trainer.getId(), trainer.getEmail()).orElse(null);
        return accountProvisioningService.getPasswordResetAudits(appUser, id);
    }

    @Transactional
    public boolean deleteTrainer(@NonNull String id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        Trainer trainer = trainerRepository.findById(id).orElse(null);
        if (trainer == null) {
            return false;
        }
        Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
        if (currentUser.isPresent()) {
            LmsUserDetails actor = currentUser.get();
            if (equalsIgnoreCase(actor.getId(), trainer.getId())
                    || equalsIgnoreCase(actor.getEmail(), trainer.getEmail())) {
                throw new BadRequestException("Administrators cannot delete their own signed-in account");
            }
        }
        trainerAssignmentService.deleteAllForTrainer(id);
        trainerRepository.deleteById(id);
        accountProvisioningService.deleteLinkedAccountIfRoleMatches(
                trainer.getId(), trainer.getEmail(), "TRAINER");
        log.info("Deleted trainer profile {}", id);
        return true;
    }

    public Map<String, Object> getTrainerStats() {
        List<Trainer> trainers = (!AuthContextUtils.isAuthenticated() || AuthContextUtils.isAdmin())
                ? trainerRepository.findAll()
                : trainerRepository.findAll(getSpec(null, null));

        long total = trainers.size();
        long active = 0;
        long inactive = 0;
        long pendingSetup = 0;
        long noLoginAccounts = 0;
        long totalTeachingAssignments = 0;
        Set<Long> distinctCourseIds = new LinkedHashSet<>();
        double ratingSum = 0.0;
        long ratedCount = 0;

        if (!trainers.isEmpty()) {
            List<String> trainerIds = new ArrayList<>(trainers.size());
            Set<String> emails = new LinkedHashSet<>(trainers.size());
            for (Trainer t : trainers) {
                if (t.getId() != null) {
                    trainerIds.add(t.getId());
                }
                if (t.getEmail() != null && !t.getEmail().isBlank()) {
                    emails.add(t.getEmail().trim().toLowerCase(Locale.ROOT));
                }
            }

            AccountProvisioningService.LinkedAccountLookup accountLookup =
                    accountProvisioningService.findLinkedAppUsersBatch(trainerIds, emails);

            List<TrainerAssignment> activeAssignments = trainerIds.isEmpty()
                    ? List.of()
                    : trainerAssignmentRepository.findByTrainerIdInAndActiveTrue(trainerIds);
            totalTeachingAssignments = activeAssignments.size();
            for (TrainerAssignment ta : activeAssignments) {
                if (ta.getCourseId() != null) {
                    distinctCourseIds.add(ta.getCourseId());
                }
            }

            LocalDateTime now = LocalDateTime.now();
            for (Trainer t : trainers) {
                AppUser appUser = accountLookup.resolve(t.getId(), t.getEmail());
                boolean isActive = appUser != null
                        ? appUser.isActive()
                        : !"Inactive".equalsIgnoreCase(t.getStatus());
                if (isActive) {
                    active++;
                } else {
                    inactive++;
                }
                String setupStatus = accountProvisioningService.resolvePasswordSetupStatus(appUser, now);
                if ("NO_LOGIN".equals(setupStatus)) {
                    noLoginAccounts++;
                } else if ("PENDING_FIRST_LOGIN".equals(setupStatus) || "EXPIRED".equals(setupStatus)) {
                    pendingSetup++;
                }
                if (t.getRating() != null && t.getRating() > 0.0) {
                    ratingSum += t.getRating();
                    ratedCount++;
                }
            }
        }

        double avgRating = ratedCount > 0 ? Math.round((ratingSum / ratedCount) * 10.0) / 10.0 : 0.0;

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalTrainers", total);
        stats.put("activeTrainers", active);
        stats.put("inactiveTrainers", inactive);
        stats.put("pendingPasswordSetup", pendingSetup);
        stats.put("noLoginAccounts", noLoginAccounts);
        stats.put("totalCoursesAssigned", distinctCourseIds.size());
        stats.put("totalTeachingAssignments", totalTeachingAssignments);
        stats.put("averageRating", avgRating);
        return stats;
    }

    private TrainerResponse mapSingleTrainer(@NonNull Trainer trainer) {
        List<Trainer> single = new ArrayList<>(1);
        single.add(trainer);
        return mapTrainersBatch(single).get(0);
    }

    @NonNull
    private List<TrainerResponse> mapTrainersBatch(@NonNull List<Trainer> trainers) {
        if (trainers.isEmpty()) {
            return new ArrayList<>(0);
        }

        List<String> trainerIds = new ArrayList<>(trainers.size());
        Set<String> emails = new LinkedHashSet<>(trainers.size());
        for (Trainer t : trainers) {
            if (t.getId() != null) {
                trainerIds.add(t.getId());
            }
            if (t.getEmail() != null && !t.getEmail().isBlank()) {
                emails.add(t.getEmail().trim().toLowerCase(Locale.ROOT));
            }
        }

        AccountProvisioningService.LinkedAccountLookup accountLookup =
                accountProvisioningService.findLinkedAppUsersBatch(trainerIds, emails);

        List<TrainerAssignment> allActiveAssignments = trainerIds.isEmpty()
                ? List.of()
                : trainerAssignmentRepository.findByTrainerIdInAndActiveTrue(trainerIds);

        Map<String, List<TrainerAssignment>> assignmentsByTrainerId = new HashMap<>(trainers.size() * 2);
        Set<String> allBatchIds = new LinkedHashSet<>();
        Set<Long> allCourseIds = new LinkedHashSet<>();
        for (TrainerAssignment ta : allActiveAssignments) {
            if (ta.getTrainerId() == null || ta.getBatchId() == null || ta.getCourseId() == null) {
                continue;
            }
            assignmentsByTrainerId.computeIfAbsent(ta.getTrainerId(), k -> new ArrayList<>()).add(ta);
            allBatchIds.add(ta.getBatchId());
            allCourseIds.add(ta.getCourseId());
        }

        Map<String, Batch> batchById = new HashMap<>();
        if (!allBatchIds.isEmpty()) {
            for (Batch batch : batchRepository.findAllById(allBatchIds)) {
                if (batch != null && batch.getId() != null) {
                    batchById.put(batch.getId(), batch);
                }
            }
        }

        Map<Long, String> courseTitleById = new HashMap<>();
        if (!allCourseIds.isEmpty()) {
            for (Object[] row : courseRepository.findIdAndTitleByIdIn(allCourseIds)) {
                if (row != null && row.length >= 2 && row[0] instanceof Number num && row[1] != null) {
                    courseTitleById.put(num.longValue(), row[1].toString());
                }
            }
        }

        Map<Long, Set<String>> enrolledByCourse = allCourseIds.isEmpty()
                ? new HashMap<>(0)
                : trainerAssignmentService.loadEnrolledLearnersByCourse(allCourseIds);

        LocalDateTime now = LocalDateTime.now();
        List<TrainerResponse> responses = new ArrayList<>(trainers.size());

        for (Trainer trainer : trainers) {
            String tid = trainer.getId();
            AppUser appUser = accountLookup.resolve(tid, trainer.getEmail());

            boolean active = appUser != null
                    ? appUser.isActive()
                    : !"Inactive".equalsIgnoreCase(trainer.getStatus());
            boolean mustChangePassword = appUser != null && appUser.isMustChangePassword();
            boolean canEditContent = trainer.isCanEditCourseContent()
                    || (appUser != null && appUser.isCanEditCourseContent());
            String setupStatus = accountProvisioningService.resolvePasswordSetupStatus(appUser, now);

            String phone = (appUser != null && appUser.getPhoneNumber() != null && !appUser.getPhoneNumber().isBlank())
                    ? appUser.getPhoneNumber()
                    : trainer.getPhoneNumber();
            LocalDateTime registrationDate = trainer.getCreatedAt() != null
                    ? trainer.getCreatedAt()
                    : (appUser != null ? appUser.getCreatedAt() : null);

            List<TrainerAssignment> trainerAssignments = tid != null ? assignmentsByTrainerId.get(tid) : null;
            if (trainerAssignments == null) {
                trainerAssignments = new ArrayList<>(0);
            }
            Map<String, TrainerResponse.BatchRef> uniqueBatches = new LinkedHashMap<>();
            Map<Long, TrainerResponse.CourseRef> uniqueCoursesById = new LinkedHashMap<>();
            Map<String, List<TrainerResponse.AssignedCourseDetail>> detailsByBatchId = new LinkedHashMap<>();

            for (TrainerAssignment ta : trainerAssignments) {
                Batch batch = batchById.get(ta.getBatchId());
                String batchName = batch != null && batch.getName() != null ? batch.getName() : ta.getBatchId();
                String batchStatus = batch != null ? batch.getStatus() : "Active";
                uniqueBatches.putIfAbsent(
                        ta.getBatchId(),
                        new TrainerResponse.BatchRef(ta.getBatchId(), batchName, batchStatus));

                String courseTitle = courseTitleById.getOrDefault(ta.getCourseId(), "Course #" + ta.getCourseId());
                uniqueCoursesById.putIfAbsent(
                        ta.getCourseId(),
                        new TrainerResponse.CourseRef(ta.getCourseId(), courseTitle));

                detailsByBatchId.computeIfAbsent(ta.getBatchId(), k -> new ArrayList<>())
                        .add(new TrainerResponse.AssignedCourseDetail(
                                ta.getId(),
                                ta.getCourseId(),
                                courseTitle,
                                ta.getAssignedBy(),
                                ta.getAssignedAt(),
                                ta.getUpdatedAt()
                        ));
            }

            List<TrainerResponse.BatchAssignmentGroup> assignmentGroups = new ArrayList<>(detailsByBatchId.size());
            for (Map.Entry<String, List<TrainerResponse.AssignedCourseDetail>> entry : detailsByBatchId.entrySet()) {
                TrainerResponse.BatchRef bRef = uniqueBatches.get(entry.getKey());
                List<TrainerResponse.AssignedCourseDetail> coursesInBatch = entry.getValue();
                coursesInBatch.sort(Comparator.comparing(
                        c -> c.getCourseTitle() != null ? c.getCourseTitle() : "",
                        String.CASE_INSENSITIVE_ORDER));
                assignmentGroups.add(new TrainerResponse.BatchAssignmentGroup(
                        entry.getKey(),
                        bRef != null ? bRef.getName() : entry.getKey(),
                        bRef != null ? bRef.getStatus() : "Active",
                        coursesInBatch
                ));
            }
            assignmentGroups.sort(Comparator.comparing(
                    g -> g.getBatchName() != null ? g.getBatchName() : "",
                    String.CASE_INSENSITIVE_ORDER));

            List<TrainerResponse.CourseRef> assignedCourses = new ArrayList<>(uniqueCoursesById.values());
            assignedCourses.sort(Comparator.comparing(
                    c -> c.getTitle() != null ? c.getTitle() : "",
                    String.CASE_INSENSITIVE_ORDER));

            int scopedLearnersCount = TrainerAssignmentService.computeScopedLearnerIds(
                    trainerAssignments, batchById, enrolledByCourse).size();

            responses.add(TrainerResponse.builder()
                    .id(tid)
                    .name(trainer.getName())
                    .email(trainer.getEmail())
                    .phoneNumber(phone)
                    .specialization(trainer.getSpecialization())
                    .role(trainer.getRole() != null && !trainer.getRole().isBlank() ? trainer.getRole() : "Trainer")
                    .systemRole("TRAINER")
                    .dept(trainer.getDept())
                    .status(active ? "Active" : "Inactive")
                    .active(active)
                    .mustChangePassword(mustChangePassword)
                    .canEditCourseContent(canEditContent)
                    .passwordSetupStatus(setupStatus)
                    .tempPasswordExpiresAt(appUser != null ? appUser.getTempPasswordExpiresAt() : null)
                    .registrationDate(registrationDate)
                    .courses(assignedCourses.size())
                    .batchesCount(uniqueBatches.size())
                    .assignmentsCount(trainerAssignments.size())
                    .learners(scopedLearnersCount)
                    .rating(trainer.getRating() != null ? trainer.getRating() : 0.0)
                    .img(trainer.getImg())
                    .batches(new ArrayList<>(uniqueBatches.values()))
                    .assignedCourses(assignedCourses)
                    .assignmentGroups(assignmentGroups)
                    .build());
        }

        return responses;
    }

    private void ensureEmailAvailable(@NonNull String normalizedEmail, @Nullable Trainer currentTrainer) {
        accountProvisioningService.ensureEmailAvailableInUsers(
                normalizedEmail,
                currentTrainer != null ? currentTrainer.getId() : null,
                currentTrainer != null ? currentTrainer.getEmail() : null);

        Optional<Trainer> existingTrainer = trainerRepository.findByEmailIgnoreCase(normalizedEmail);
        if (existingTrainer.isPresent()) {
            boolean sameTrainer = currentTrainer != null
                    && existingTrainer.get().getId().equals(currentTrainer.getId());
            if (!sameTrainer) {
                throw new ResourceAlreadyExistsException("A trainer with this email already exists");
            }
        }
    }

    private void verifyCanView(Trainer trainer) {
        if (!AuthContextUtils.isAuthenticated() || AuthContextUtils.isAdmin()) {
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
        return equalsIgnoreCase(user.getId(), trainer.getId())
                || equalsIgnoreCase(user.getEmail(), trainer.getEmail());
    }

    private static boolean equalsIgnoreCase(@Nullable String a, @Nullable String b) {
        return a != null && b != null && a.trim().equalsIgnoreCase(b.trim());
    }

    @NonNull
    private static Sort sanitizeSort(@Nullable Sort sort) {
        if (sort == null || sort.isUnsorted()) {
            return Sort.by(Sort.Direction.ASC, "name");
        }
        List<Sort.Order> safeOrders = new ArrayList<>();
        for (Sort.Order order : sort) {
            if (ALLOWED_SORT_FIELDS.contains(order.getProperty())) {
                safeOrders.add(order);
            }
        }
        return safeOrders.isEmpty() ? Sort.by(Sort.Direction.ASC, "name") : Sort.by(safeOrders);
    }

    private static String resolveOptionalDept(@NonNull TrainerRequest request) {
        String raw = request.getDept() != null ? request.getDept() : request.getDepartment();
        return raw == null ? "" : raw.trim();
    }

    private static String resolveOptionalDesignation(@Nullable String roleTitle) {
        if (roleTitle == null || roleTitle.trim().isEmpty()) {
            return "Trainer";
        }
        return roleTitle.trim();
    }
}
