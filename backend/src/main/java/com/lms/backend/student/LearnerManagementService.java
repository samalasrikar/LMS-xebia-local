package com.lms.backend.student;

import com.lms.backend.batch.Batch;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.enrolment.CourseEnrolment;
import com.lms.backend.enrolment.CourseEnrolmentRepository;
import com.lms.backend.enrolment.EnrolmentService;
import com.lms.backend.event.EventRegistration;
import com.lms.backend.event.EventRegistrationRepository;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.exception.ResourceAlreadyExistsException;
import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.learning.course.Course;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.notification.NotificationRepository;
import com.lms.backend.progress.LessonProgress;
import com.lms.backend.progress.LessonProgressRepository;
import com.lms.backend.quiz.QuizAttempt;
import com.lms.backend.quiz.QuizAttemptRepository;
import com.lms.backend.security.AccountProvisioningService;
import com.lms.backend.security.AppUser;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.security.PasswordResetAudit;
import com.lms.backend.security.PasswordResetAuditRepository;
import com.lms.backend.student.certificate.Certificate;
import com.lms.backend.student.certificate.CertificateRepository;
import com.lms.backend.student.grade.Grade;
import com.lms.backend.student.grade.GradeRepository;
import com.lms.backend.submission.Submission;
import com.lms.backend.submission.SubmissionRepository;
import com.lms.backend.trainer.TrainerAssignment;
import com.lms.backend.student.dto.LearnerRequest;
import com.lms.backend.student.dto.LearnerResponse;
import com.lms.backend.student.dto.PasswordResetResponse;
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
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Admin-controlled learner onboarding, profile editing, status lifecycle, and credential management.
 */
@Service
@Transactional(readOnly = true)
public class LearnerManagementService {

    private static final Logger log = LoggerFactory.getLogger(LearnerManagementService.class);
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "name", "email", "department", "batch", "status", "progress", "createdAt", "id"
    );

    private final StudentRepository studentRepository;
    private final BatchRepository batchRepository;
    private final CourseRepository courseRepository;
    private final CourseEnrolmentRepository courseEnrolmentRepository;
    private final EnrolmentService enrolmentService;
    private final StudentAccessResolver studentAccessResolver;
    private final AccountProvisioningService accountProvisioningService;
    private final LessonProgressRepository lessonProgressRepository;
    private final EventRegistrationRepository eventRegistrationRepository;
    private final SubmissionRepository submissionRepository;
    private final QuizAttemptRepository quizAttemptRepository;
    private final CertificateRepository certificateRepository;
    private final GradeRepository gradeRepository;
    private final PasswordResetAuditRepository passwordResetAuditRepository;
    private final NotificationRepository notificationRepository;

    public LearnerManagementService(
            StudentRepository studentRepository,
            BatchRepository batchRepository,
            CourseRepository courseRepository,
            CourseEnrolmentRepository courseEnrolmentRepository,
            EnrolmentService enrolmentService,
            StudentAccessResolver studentAccessResolver,
            AccountProvisioningService accountProvisioningService,
            LessonProgressRepository lessonProgressRepository,
            EventRegistrationRepository eventRegistrationRepository,
            SubmissionRepository submissionRepository,
            QuizAttemptRepository quizAttemptRepository,
            CertificateRepository certificateRepository,
            GradeRepository gradeRepository,
            PasswordResetAuditRepository passwordResetAuditRepository,
            NotificationRepository notificationRepository) {
        this.studentRepository = studentRepository;
        this.batchRepository = batchRepository;
        this.courseRepository = courseRepository;
        this.courseEnrolmentRepository = courseEnrolmentRepository;
        this.enrolmentService = enrolmentService;
        this.studentAccessResolver = studentAccessResolver;
        this.accountProvisioningService = accountProvisioningService;
        this.lessonProgressRepository = lessonProgressRepository;
        this.eventRegistrationRepository = eventRegistrationRepository;
        this.submissionRepository = submissionRepository;
        this.quizAttemptRepository = quizAttemptRepository;
        this.certificateRepository = certificateRepository;
        this.gradeRepository = gradeRepository;
        this.passwordResetAuditRepository = passwordResetAuditRepository;
        this.notificationRepository = notificationRepository;
    }

    public Page<LearnerResponse> getLearnersPaginated(
            @Nullable String query,
            @Nullable String dept,
            @Nullable String batch,
            @Nullable String status,
            @NonNull Pageable pageable) {
        Sort sanitizedSort = sanitizeSort(pageable.getSort());
        Pageable sanitizedPageable = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), sanitizedSort);
        Specification<Student> spec = buildSpecification(query, dept, batch, status);
        Page<Student> page = studentRepository.findAll(spec, sanitizedPageable);
        List<LearnerResponse> responses = mapLearnersBatch(page.getContent());
        return new PageImpl<>(responses, sanitizedPageable, page.getTotalElements());
    }

    public List<LearnerResponse> getLearners(
            @Nullable String query,
            @Nullable String dept,
            @Nullable String batch,
            @Nullable String status,
            @NonNull Sort sort) {
        Sort sanitizedSort = sanitizeSort(sort);
        Specification<Student> spec = buildSpecification(query, dept, batch, status);
        List<Student> students = studentRepository.findAll(spec, sanitizedSort);
        return mapLearnersBatch(students);
    }

    public LearnerResponse getLearnerById(@NonNull String id) {
        Set<String> accessible = studentAccessResolver.resolveAccessibleStudentIds();
        if (accessible != null && !accessible.contains(id)) {
            throw new AccessDeniedException("Access denied");
        }
        Student student = studentRepository.findById(id).orElse(null);
        if (student == null) {
            throw new ResourceNotFoundException("Learner not found with id: " + id);
        }
        List<Student> single = new ArrayList<>(1);
        single.add(student);
        return mapLearnersBatch(single).get(0);
    }

    @Transactional
    public LearnerResponse createLearner(@NonNull LearnerRequest request) {
        String name = accountProvisioningService.normalizeRequiredText(
                request.getName(), "Learner full name is required");
        String email = accountProvisioningService.normalizeAndValidateEmail(request.getEmail());
        String normalizedPhone = accountProvisioningService.normalizePhoneNumber(request.getPhoneNumber());
        String department = normalizeOptionalDepartment(request);

        ensureEmailAvailable(email, null);
        accountProvisioningService.ensurePhoneAvailableInUsers(normalizedPhone, null, null);

        String learnerId = "STU-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10).toUpperCase(Locale.ROOT);
        AppUser provisionedUser = accountProvisioningService.provisionAccount(
                learnerId, name, email, normalizedPhone, "STUDENT", department);

        Student student = Student.builder()
                .id(learnerId)
                .name(name)
                .email(email)
                .phoneNumber(normalizedPhone)
                .department(department)
                .status("Active")
                .batch("Unassigned")
                .course("Unassigned")
                .progress(0)
                .gpa(0.0)
                .studyStreak(0)
                .hours("0h")
                .createdAt(provisionedUser.getCreatedAt())
                .build();
        studentRepository.saveAndFlush(Objects.requireNonNull(student));

        if (request.getBatchIds() != null && !request.getBatchIds().isEmpty()) {
            enrolmentService.assignBatchesToLearner(learnerId, request.getBatchIds());
        }
        if (request.getCourseIds() != null && !request.getCourseIds().isEmpty()) {
            enrolmentService.setDirectCoursesForLearner(learnerId, request.getCourseIds());
        }

        log.info("Onboarded learner {} ({}) with mandatory password setup on first login", learnerId, email);
        return getLearnerById(learnerId);
    }

    @Transactional
    public LearnerResponse updateLearner(@NonNull String id, @NonNull LearnerRequest request) {
        Student student = studentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Learner not found with id: " + id));
        AppUser appUser = accountProvisioningService
                .findLinkedAppUser(student.getId(), student.getEmail()).orElse(null);

        String name = accountProvisioningService.normalizeRequiredText(
                request.getName(), "Learner full name is required");
        String email = accountProvisioningService.normalizeAndValidateEmail(request.getEmail());
        String normalizedPhone = accountProvisioningService.resolvePhoneForUpdate(
                request.getPhoneNumber(), student.getPhoneNumber());

        ensureEmailAvailable(email, student);
        accountProvisioningService.ensurePhoneAvailableInUsers(
                normalizedPhone, student.getId(), student.getEmail());

        String department = normalizeOptionalDepartment(request);
        if (department.isBlank() && student.getDepartment() != null) {
            department = student.getDepartment();
        }

        boolean nextActive = request.getStatus() == null
                ? !"Inactive".equalsIgnoreCase(student.getStatus())
                : !"Inactive".equalsIgnoreCase(request.getStatus().trim());

        student.setName(name);
        student.setEmail(email);
        student.setPhoneNumber(normalizedPhone);
        student.setDepartment(department);
        student.setStatus(nextActive ? "Active" : "Inactive");
        studentRepository.save(student);

        accountProvisioningService.updateLinkedAccount(
                appUser, name, email, normalizedPhone, department, nextActive);

        if (request.getBatchIds() != null) {
            enrolmentService.assignBatchesToLearner(id, request.getBatchIds());
        }
        if (request.getCourseIds() != null) {
            enrolmentService.setDirectCoursesForLearner(id, request.getCourseIds());
        }

        log.info("Updated learner profile {}", id);
        return getLearnerById(id);
    }

    @Transactional
    public LearnerResponse updateLearnerStatus(@NonNull String id, boolean active) {
        Student student = studentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Learner not found with id: " + id));
        AppUser appUser = accountProvisioningService
                .findLinkedAppUser(student.getId(), student.getEmail()).orElse(null);

        student.setStatus(active ? "Active" : "Inactive");
        studentRepository.save(student);
        accountProvisioningService.updateAccountActiveStatus(appUser, active);

        log.info("Updated learner {} status to {}", id, active ? "Active" : "Inactive");
        return getLearnerById(id);
    }

    @Transactional
    public PasswordResetResponse resetLearnerPassword(@NonNull String id) {
        Student student = studentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Learner not found with id: " + id));
        AppUser appUser = accountProvisioningService
                .findLinkedAppUser(student.getId(), student.getEmail()).orElse(null);

        boolean active = !"Inactive".equalsIgnoreCase(student.getStatus());
        PasswordResetResponse response = accountProvisioningService.provisionOrResetTemporaryPassword(
                appUser,
                id,
                student.getName(),
                student.getEmail(),
                student.getPhoneNumber(),
                "STUDENT",
                student.getDepartment(),
                active,
                "learner");

        if (student.getCreatedAt() == null) {
            student.setCreatedAt(LocalDateTime.now());
            studentRepository.save(student);
        }
        return response;
    }

    @Transactional
    public LearnerResponse assignBatches(@NonNull String id, @Nullable Collection<String> batchIds) {
        studentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Learner not found with id: " + id));
        enrolmentService.assignBatchesToLearner(id, batchIds);
        return getLearnerById(id);
    }

    @Transactional
    public LearnerResponse assignDirectCourses(@NonNull String id, @Nullable Collection<Long> courseIds) {
        studentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Learner not found with id: " + id));
        enrolmentService.setDirectCoursesForLearner(id, courseIds);
        return getLearnerById(id);
    }

    public List<PasswordResetAudit> getPasswordResetAudits(@NonNull String id) {
        Student student = studentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Learner not found with id: " + id));
        AppUser appUser = accountProvisioningService
                .findLinkedAppUser(student.getId(), student.getEmail()).orElse(null);
        return accountProvisioningService.getPasswordResetAudits(appUser, id);
    }

    /**
     * Permanently deletes a learner profile, detaches all batch memberships (updating cohort
     * counts), cleans up associated enrolments/progress/submissions/quiz attempts/grades/certificates
     * to prevent orphaned records, and deletes their linked STUDENT authentication account.
     */
    @Transactional
    public boolean deleteLearner(@NonNull String id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        if (id == null || id.isBlank()) {
            return false;
        }
        Student student = studentRepository.findById(id).orElse(null);
        if (student == null) {
            return false;
        }

        Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
        if (currentUser.isPresent()) {
            LmsUserDetails actor = currentUser.get();
            if (equalsIgnoreCase(actor.getId(), student.getId())
                    || equalsIgnoreCase(actor.getEmail(), student.getEmail())) {
                throw new BadRequestException("Administrators cannot delete their own signed-in account");
            }
        }

        AppUser linkedAppUser = accountProvisioningService
                .findLinkedAppUser(student.getId(), student.getEmail())
                .orElse(null);

        Set<String> allLearnerIds = new LinkedHashSet<>();
        allLearnerIds.add(id);
        if (linkedAppUser != null && linkedAppUser.getId() != null && !linkedAppUser.getId().isBlank()) {
            allLearnerIds.add(linkedAppUser.getId());
        }

        // 1. Detach from all batches and recalculate enrolled counts
        List<Batch> memberBatches = batchRepository.findBatchesContainingAnyStudent(allLearnerIds);
        if (!memberBatches.isEmpty()) {
            for (Batch batch : memberBatches) {
                List<String> currentIds = batch.getStudentIds();
                if (currentIds != null && !currentIds.isEmpty()) {
                    List<String> nextIds = new ArrayList<>(currentIds.size());
                    for (String sid : currentIds) {
                        if (sid != null && !allLearnerIds.contains(sid)) {
                            nextIds.add(sid);
                        }
                    }
                    batch.setStudentIds(nextIds);
                    batch.setEnrolled(nextIds.size());
                }
            }
            batchRepository.saveAll(memberBatches);
            batchRepository.flush();
        }

        // 2. Remove course enrolments and lesson progress
        List<CourseEnrolment> enrolments = courseEnrolmentRepository.findByLearnerIdIn(allLearnerIds);
        if (!enrolments.isEmpty()) {
            courseEnrolmentRepository.deleteAll(enrolments);
        }

        List<LessonProgress> progresses = lessonProgressRepository.findByLearnerIdIn(allLearnerIds);
        if (!progresses.isEmpty()) {
            lessonProgressRepository.deleteAll(progresses);
        }

        // 3. Remove event registrations, submissions (+ files), quiz attempts (+ answers), certificates, grades
        List<EventRegistration> registrations = eventRegistrationRepository.findByStudentIdIn(allLearnerIds);
        if (!registrations.isEmpty()) {
            eventRegistrationRepository.deleteAll(registrations);
        }

        List<Submission> submissions = submissionRepository.findByStudentIdIn(allLearnerIds);
        if (!submissions.isEmpty()) {
            submissionRepository.deleteAll(submissions);
        }

        List<QuizAttempt> attempts = quizAttemptRepository.findByStudentIdIn(allLearnerIds);
        if (!attempts.isEmpty()) {
            quizAttemptRepository.deleteAll(attempts);
        }

        List<Certificate> certificates = certificateRepository.findByStudentIdIn(allLearnerIds);
        if (!certificates.isEmpty()) {
            certificateRepository.deleteAll(certificates);
        }

        List<Grade> grades = gradeRepository.findByStudentIdIn(allLearnerIds);
        if (!grades.isEmpty()) {
            gradeRepository.deleteAll(grades);
        }

        // 4. Clean audit logs, notifications, student profile, and linked STUDENT auth account
        passwordResetAuditRepository.deleteByTargetUserIdIn(allLearnerIds);
        notificationRepository.deleteByRecipientRoleIgnoreCaseAndRecipientIdIn("STUDENT", allLearnerIds);

        studentRepository.deleteById(id);
        studentRepository.flush();

        accountProvisioningService.deleteLinkedAccountIfRoleMatches(
                student.getId(), student.getEmail(), "STUDENT");

        log.info("Deleted learner profile {} and associated records cleanly", id);
        return true;
    }

    private static boolean equalsIgnoreCase(@Nullable String a, @Nullable String b) {
        return a != null && b != null && a.trim().equalsIgnoreCase(b.trim());
    }

    private Specification<Student> buildSpecification(
            @Nullable String query,
            @Nullable String dept,
            @Nullable String batch,
            @Nullable String status) {
        Set<String> accessibleStudentIds = studentAccessResolver.resolveAccessibleStudentIds();
        Set<String> batchMemberIds = resolveBatchFilterMemberIds(batch);

        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (accessibleStudentIds != null) {
                if (accessibleStudentIds.isEmpty()) {
                    return cb.disjunction();
                }
                predicates.add(root.get("id").in(accessibleStudentIds));
            }

            if (batch != null && !batch.isBlank() && !"all".equalsIgnoreCase(batch.trim())) {
                String trimmedBatch = batch.trim().toLowerCase(Locale.ROOT);
                Predicate byLegacyColumn = cb.equal(cb.lower(cb.coalesce(root.get("batch"), "")), trimmedBatch);
                if (batchMemberIds.isEmpty()) {
                    predicates.add(byLegacyColumn);
                } else {
                    predicates.add(cb.or(byLegacyColumn, root.get("id").in(batchMemberIds)));
                }
            }

            if (dept != null && !dept.isBlank() && !"all".equalsIgnoreCase(dept.trim())) {
                predicates.add(cb.equal(cb.lower(cb.coalesce(root.get("department"), "")), dept.trim().toLowerCase(Locale.ROOT)));
            }

            if (status != null && !status.isBlank() && !"all".equalsIgnoreCase(status.trim())) {
                predicates.add(cb.equal(cb.lower(cb.coalesce(root.get("status"), "")), status.trim().toLowerCase(Locale.ROOT)));
            }

            if (query != null && !query.isBlank()) {
                String pattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(cb.coalesce(root.get("name"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("email"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("phoneNumber"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("id"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("department"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("batch"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("course"), "")), pattern)
                ));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    private Set<String> resolveBatchFilterMemberIds(@Nullable String batchFilter) {
        if (batchFilter == null || batchFilter.isBlank() || "all".equalsIgnoreCase(batchFilter.trim())) {
            return Set.of();
        }
        List<String> matched = batchRepository.findStudentIdsByBatchIdentifier(batchFilter.trim().toLowerCase(Locale.ROOT));
        return new LinkedHashSet<>(matched);
    }

    @NonNull
    private List<LearnerResponse> mapLearnersBatch(@NonNull List<Student> students) {
        if (students.isEmpty()) {
            return new ArrayList<>(0);
        }

        List<String> studentIds = new ArrayList<>(students.size());
        Set<String> emails = new LinkedHashSet<>(students.size());
        for (Student s : students) {
            if (s.getId() != null) {
                studentIds.add(s.getId());
            }
            if (s.getEmail() != null && !s.getEmail().isBlank()) {
                emails.add(s.getEmail().trim().toLowerCase(Locale.ROOT));
            }
        }

        AccountProvisioningService.LinkedAccountLookup accountLookup =
                accountProvisioningService.findLinkedAppUsersBatch(studentIds, emails);

        Map<String, List<LearnerResponse.BatchRef>> batchesByLearner = new HashMap<>();
        for (Object[] row : batchRepository.findBatchSummariesByStudentIdIn(studentIds)) {
            if (row == null || row.length < 3 || row[0] == null || row[1] == null) {
                continue;
            }
            String sid = row[0].toString();
            String bid = row[1].toString();
            String bname = row[2] != null ? row[2].toString() : bid;
            batchesByLearner.computeIfAbsent(sid, k -> new ArrayList<>())
                    .add(new LearnerResponse.BatchRef(bid, bname));
        }

        Map<String, Set<Long>> batchCourseIdsByLearner = new HashMap<>();
        for (Object[] row : batchRepository.findBatchLearnerCoursePairsByStudentIdIn(studentIds)) {
            if (row == null || row.length < 2 || row[0] == null || row[1] == null) {
                continue;
            }
            String sid = row[0].toString();
            Long cid = ((Number) row[1]).longValue();
            batchCourseIdsByLearner.computeIfAbsent(sid, k -> new LinkedHashSet<>()).add(cid);
        }

        boolean trainerScoped = AuthContextUtils.isTrainer();
        Map<String, Set<Long>> trainerCoursesByBatch = Map.of();
        Set<Long> trainerCourseIds = Set.of();
        if (trainerScoped) {
            Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
            if (currentUserOpt.isPresent()) {
                List<TrainerAssignment> activeAssignments =
                        studentAccessResolver.resolveTrainerActiveAssignments(Objects.requireNonNull(currentUserOpt.get()));
                Map<String, Set<Long>> byBatch = new HashMap<>();
                Set<Long> cIds = new LinkedHashSet<>();
                for (TrainerAssignment ta : activeAssignments) {
                    if (ta.getBatchId() != null && ta.getCourseId() != null) {
                        byBatch.computeIfAbsent(ta.getBatchId(), k -> new LinkedHashSet<>()).add(ta.getCourseId());
                        cIds.add(ta.getCourseId());
                    }
                }
                trainerCoursesByBatch = byBatch;
                trainerCourseIds = cIds;
            }
        }

        List<CourseEnrolment> activeEnrolments = courseEnrolmentRepository.findByLearnerIdInAndActiveTrue(studentIds);
        Set<Long> courseIds = new LinkedHashSet<>();
        Map<String, List<CourseEnrolment>> enrolmentsByLearner = new HashMap<>();
        for (CourseEnrolment ce : activeEnrolments) {
            if (ce.getCourseId() != null) {
                courseIds.add(ce.getCourseId());
            }
            if (ce.getLearnerId() != null) {
                enrolmentsByLearner.computeIfAbsent(ce.getLearnerId(), k -> new ArrayList<>()).add(ce);
            }
        }

        Map<Long, String> courseTitles = new HashMap<>();
        if (!courseIds.isEmpty()) {
            for (Course course : courseRepository.findByIdIn(courseIds)) {
                if (course.getId() != null && course.getTitle() != null) {
                    courseTitles.put(course.getId(), course.getTitle());
                }
            }
        }

        LocalDateTime now = LocalDateTime.now();
        List<LearnerResponse> responses = new ArrayList<>(students.size());

        for (Student student : students) {
            String sid = student.getId();
            AppUser appUser = accountLookup.resolve(sid, student.getEmail());

            boolean active = appUser != null
                    ? appUser.isActive()
                    : !"Inactive".equalsIgnoreCase(student.getStatus());

            boolean mustChangePassword = appUser != null && appUser.isMustChangePassword();
            String setupStatus = accountProvisioningService.resolvePasswordSetupStatus(appUser, now);

            List<LearnerResponse.BatchRef> rawBatches = batchesByLearner.getOrDefault(sid, List.of());
            List<CourseEnrolment> rawEnrolments = enrolmentsByLearner.getOrDefault(sid, List.of());
            Set<Long> batchCourseSet = batchCourseIdsByLearner.getOrDefault(sid, Set.of());

            List<LearnerResponse.BatchRef> batches = rawBatches;
            List<CourseEnrolment> learnerEnrolments = rawEnrolments;
            if (trainerScoped) {
                Set<Long> activeEnrolledCourseIdsForStudent = new LinkedHashSet<>(rawEnrolments.size());
                for (CourseEnrolment ce : rawEnrolments) {
                    if (ce.getCourseId() != null) {
                        activeEnrolledCourseIdsForStudent.add(ce.getCourseId());
                    }
                }
                List<LearnerResponse.BatchRef> scopedBatches = new ArrayList<>();
                Set<Long> visibleCourseIdsInScopedBatches = new LinkedHashSet<>();
                for (LearnerResponse.BatchRef bRef : rawBatches) {
                    Set<Long> taughtInBatch = trainerCoursesByBatch.get(bRef.getId());
                    if (taughtInBatch == null || taughtInBatch.isEmpty()) {
                        continue;
                    }
                    boolean hasIntersectingCourse = false;
                    for (Long cid : taughtInBatch) {
                        if (activeEnrolledCourseIdsForStudent.contains(cid)) {
                            visibleCourseIdsInScopedBatches.add(cid);
                            hasIntersectingCourse = true;
                        }
                    }
                    if (hasIntersectingCourse) {
                        scopedBatches.add(bRef);
                    }
                }
                batches = scopedBatches;
                List<CourseEnrolment> scopedEnrolments = new ArrayList<>();
                for (CourseEnrolment ce : rawEnrolments) {
                    Long cid = ce.getCourseId();
                    if (cid != null && visibleCourseIdsInScopedBatches.contains(cid) && trainerCourseIds.contains(cid)) {
                        scopedEnrolments.add(ce);
                    }
                }
                learnerEnrolments = scopedEnrolments;
            }

            List<LearnerResponse.CourseRef> assignedCourses = new ArrayList<>(learnerEnrolments.size());
            List<String> courseNames = new ArrayList<>(learnerEnrolments.size());
            int progressSum = 0;

            for (CourseEnrolment ce : learnerEnrolments) {
                Long cid = ce.getCourseId();
                String title = courseTitles.getOrDefault(cid, "Course #" + cid);
                boolean direct = ce.isDirectAssigned();
                boolean viaBatch = batchCourseSet.contains(cid);
                String source = direct && viaBatch ? "BOTH" : (direct ? "DIRECT" : "BATCH");

                assignedCourses.add(new LearnerResponse.CourseRef(
                        cid,
                        title,
                        direct,
                        source,
                        ce.getProgressPercent(),
                        ce.getStatus()
                ));
                courseNames.add(title);
                progressSum += ce.getProgressPercent();
            }

            List<String> batchNames = new ArrayList<>(batches.size());
            for (LearnerResponse.BatchRef b : batches) {
                batchNames.add(b.getName());
            }

            String batchLabel = !batchNames.isEmpty()
                    ? String.join(", ", batchNames)
                    : (student.getBatch() != null && !student.getBatch().isBlank() ? student.getBatch() : "Unassigned");
            String courseLabel = !courseNames.isEmpty()
                    ? String.join(", ", courseNames)
                    : (student.getCourse() != null && !student.getCourse().isBlank() ? student.getCourse() : "Unassigned");

            Integer progressValue = !learnerEnrolments.isEmpty()
                    ? Math.round((float) progressSum / learnerEnrolments.size())
                    : (student.getProgress() != null ? student.getProgress() : 0);

            String phoneNumber = student.getPhoneNumber();
            if ((phoneNumber == null || phoneNumber.isBlank()) && appUser != null) {
                phoneNumber = appUser.getPhoneNumber();
            }

            LocalDateTime registrationDate = student.getCreatedAt() != null
                    ? student.getCreatedAt()
                    : (appUser != null ? appUser.getCreatedAt() : null);

            responses.add(LearnerResponse.builder()
                    .id(sid)
                    .name(student.getName())
                    .email(student.getEmail())
                    .phoneNumber(phoneNumber)
                    .department(student.getDepartment())
                    .status(active ? "Active" : "Inactive")
                    .active(active)
                    .mustChangePassword(mustChangePassword)
                    .passwordSetupStatus(setupStatus)
                    .tempPasswordExpiresAt(appUser != null ? appUser.getTempPasswordExpiresAt() : null)
                    .registrationDate(registrationDate)
                    .batch(batchLabel)
                    .course(courseLabel)
                    .batches(batches)
                    .assignedCourses(assignedCourses)
                    .courses(courseNames)
                    .progress(progressValue)
                    .gpa(student.getGpa())
                    .studyStreak(student.getStudyStreak())
                    .hours(student.getHours())
                    .avatar(student.getAvatar())
                    .build());
        }

        return responses;
    }

    private void ensureEmailAvailable(@NonNull String normalizedEmail, @Nullable Student currentStudent) {
        accountProvisioningService.ensureEmailAvailableInUsers(
                normalizedEmail,
                currentStudent != null ? currentStudent.getId() : null,
                currentStudent != null ? currentStudent.getEmail() : null);

        Optional<Student> existingStudent = studentRepository.findByEmailIgnoreCase(normalizedEmail);
        if (existingStudent.isPresent()) {
            boolean sameStudent = currentStudent != null && existingStudent.get().getId().equals(currentStudent.getId());
            if (!sameStudent) {
                throw new ResourceAlreadyExistsException("A learner with this email already exists");
            }
        }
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

    private static String normalizeOptionalDepartment(@NonNull LearnerRequest request) {
        String raw = request.getDepartment() != null ? request.getDepartment() : request.getDept();
        return raw != null ? raw.trim() : "";
    }
}
