package com.lms.backend.submission;

import com.lms.backend.assignment.Assignment;
import com.lms.backend.assignment.AssignmentRepository;
import com.lms.backend.assignment.AssignmentService;
import com.lms.backend.batch.Batch;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.notification.NotificationService;
import com.lms.backend.security.AppUser;
import com.lms.backend.security.AppUserRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentAccessResolver;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.trainer.Trainer;
import com.lms.backend.trainer.TrainerAssignment;
import com.lms.backend.trainer.TrainerAssignmentRepository;
import com.lms.backend.trainer.TrainerRepository;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.hibernate.Hibernate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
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
public class SubmissionService {

    private static final Logger log = LoggerFactory.getLogger(SubmissionService.class);
    private static final DateTimeFormatter DISPLAY_DATE_FORMATTER = DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.US);
    private static final DateTimeFormatter DISPLAY_DATE_TIME_FORMATTER =
            DateTimeFormatter.ofPattern("MMM d, yyyy, h:mm a", Locale.US);

    @Autowired
    private SubmissionRepository submissionRepository;

    @Autowired
    private AssignmentRepository assignmentRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired(required = false)
    private StudentAccessResolver studentAccessResolver;

    @Autowired(required = false)
    private AssignmentService assignmentService;

    @Autowired(required = false)
    private BatchRepository batchRepository;

    @Autowired(required = false)
    private AppUserRepository appUserRepository;

    @Autowired(required = false)
    private NotificationService notificationService;

    @Autowired(required = false)
    private TrainerAssignmentRepository trainerAssignmentRepository;

    @Autowired(required = false)
    private TrainerRepository trainerRepository;

    public List<Submission> getAllSubmissions() {
        return getSubmissions(null, null, null, null, null);
    }

    @NonNull
    public List<Submission> getSubmissions(
            @Nullable String assignmentId,
            @Nullable String batchId,
            @Nullable String courseId,
            @Nullable String status,
            @Nullable String query) {
        Specification<Submission> spec = buildScopedSpecification(assignmentId, batchId, courseId, null, query);
        if (spec == null) {
            return new ArrayList<>(0);
        }
        List<Submission> allScoped = submissionRepository.findAll(
                spec,
                Sort.by(Sort.Direction.DESC, "submittedDateRaw", "id"));
        List<Submission> latest = filterByNormalizedStatus(deduplicateLatestPerAssignmentAndStudent(allScoped), status);
        hydrateSubmissionBatches(latest);
        return latest;
    }

    @NonNull
    public Page<Submission> getSubmissionsPaginated(
            @Nullable String assignmentId,
            @Nullable String batchId,
            @Nullable String courseId,
            @Nullable String status,
            @Nullable String query,
            @NonNull Pageable pageable) {
        Specification<Submission> spec = buildScopedSpecification(assignmentId, batchId, courseId, null, query);
        if (spec == null) {
            return new PageImpl<>(Objects.requireNonNull(List.of()), pageable, 0);
        }
        List<Submission> allScoped = submissionRepository.findAll(
                spec,
                Sort.by(Sort.Direction.DESC, "submittedDateRaw", "id"));
        List<Submission> filteredLatest = filterByNormalizedStatus(deduplicateLatestPerAssignmentAndStudent(allScoped), status);
        int start = (int) pageable.getOffset();
        int end = Math.min(start + pageable.getPageSize(), filteredLatest.size());
        List<Submission> pageContent = (start < filteredLatest.size() && start <= end)
                ? new ArrayList<>(filteredLatest.subList(start, end))
                : new ArrayList<>(0);
        hydrateSubmissionBatches(pageContent);
        return new PageImpl<>(pageContent, pageable, filteredLatest.size());
    }

    public Optional<Submission> getSubmissionById(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        Submission sub = submissionRepository.findById(id).orElse(null);
        if (sub == null) {
            return Optional.empty();
        }
        verifyCanViewSubmission(sub);
        hydrateSingleSubmissionBatch(sub);
        hydrateAttemptHistory(sub);
        return Optional.of(sub);
    }

    public List<Submission> getStudentSubmissions(String requestedStudentId) {
        String effectiveId = studentAccessResolver != null
                ? studentAccessResolver.resolveEffectiveStudentId(requestedStudentId)
                : requestedStudentId;
        if (effectiveId == null || effectiveId.isBlank()) {
            return List.of();
        }
        Set<String> studentIds = new LinkedHashSet<>();
        studentIds.add(effectiveId);
        LmsUserDetails currentUser = AuthContextUtils.getCurrentUser().orElse(null);
        if (currentUser != null && AuthContextUtils.isStudent() && studentAccessResolver != null) {
            studentIds.addAll(studentAccessResolver.resolveOwnStudentIds(currentUser));
        }
        List<Submission> submissions = submissionRepository
                .findByStudentIdInOrderByAttemptDescSubmittedDateRawDescIdDesc(studentIds);
        hydrateSubmissionBatches(submissions);
        return submissions;
    }

    @Transactional
    public Optional<Submission> gradeSubmission(@NonNull String id, @Nullable Submission gradeData) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        if (gradeData == null) {
            throw new BadRequestException("Grade payload is required");
        }
        String requestedStatus = gradeData.getStatus() != null ? gradeData.getStatus().trim() : "";
        if ("Rejected".equalsIgnoreCase(requestedStatus)) {
            return rejectSubmission(id, gradeData);
        }

        Submission submission = submissionRepository.findById(id).orElse(null);
        if (submission == null) {
            return Optional.empty();
        }
        verifyTrainerCanEvaluateSubmission(submission);

        String defaultEvaluator = AuthContextUtils.getCurrentUserName().orElse("Instructor");
        String evaluatorName = gradeData.getEvaluator() != null && !gradeData.getEvaluator().trim().isEmpty()
                ? gradeData.getEvaluator().trim()
                : defaultEvaluator;
        String evaluatorId = AuthContextUtils.getCurrentUserId().orElse(null);
        LocalDateTime now = LocalDateTime.now();

        if ("Under Review".equalsIgnoreCase(requestedStatus)) {
            submission.setStatus("Under Review");
            submission.setScore(null);
            submission.setRejectionReason(null);
            submission.setFeedback(gradeData.getFeedback() != null ? gradeData.getFeedback().trim() : "");
            submission.setPrivateNotes(gradeData.getPrivateNotes() != null ? gradeData.getPrivateNotes() : "");
            submission.setEvaluator(evaluatorName);
            submission.setEvaluatorId(evaluatorId);
            submission.setEvaluatedDate(now.format(DISPLAY_DATE_FORMATTER));
            submission.setEvaluatedAt(now.format(DISPLAY_DATE_TIME_FORMATTER));
            return Optional.of(submissionRepository.save(submission));
        }

        if ("Revision Needed".equalsIgnoreCase(requestedStatus) || "Needs Revision".equalsIgnoreCase(requestedStatus)) {
            String revisionFeedback = gradeData.getFeedback() != null ? gradeData.getFeedback().trim() : "";
            if (revisionFeedback.isEmpty()) {
                throw new BadRequestException("Feedback explaining the requested revisions is required");
            }
            submission.setStatus("Revision Needed");
            submission.setScore(null);
            submission.setRejectionReason(revisionFeedback);
            submission.setFeedback(revisionFeedback);
            submission.setPrivateNotes(gradeData.getPrivateNotes() != null ? gradeData.getPrivateNotes() : "");
            submission.setEvaluator(evaluatorName);
            submission.setEvaluatorId(evaluatorId);
            submission.setEvaluatedDate(now.format(DISPLAY_DATE_FORMATTER));
            submission.setEvaluatedAt(now.format(DISPLAY_DATE_TIME_FORMATTER));
            Submission saved = submissionRepository.save(submission);
            hydrateSingleSubmissionBatch(saved);
            notifyStudentOfEvaluation(saved, submission.getAssignment(), "Revision Needed", revisionFeedback);
            return Optional.of(saved);
        }

        Integer score = gradeData.getScore();
        if (score != null && score < 0) {
            throw new BadRequestException("Score cannot be negative");
        }
        Assignment assignment = resolveAssignmentForSubmission(submission);
        if (score != null && assignment != null && assignment.getMaxMarks() != null && assignment.getMaxMarks() > 0
                && score > assignment.getMaxMarks()) {
            throw new BadRequestException("Score cannot exceed maximum marks (" + assignment.getMaxMarks() + ")");
        }

        submission.setStatus("Graded");
        submission.setScore(score);
        submission.setRejectionReason(null);
        submission.setFeedback(gradeData.getFeedback() != null ? gradeData.getFeedback().trim() : "");
        submission.setPrivateNotes(gradeData.getPrivateNotes() != null ? gradeData.getPrivateNotes() : "");
        submission.setEvaluator(evaluatorName);
        submission.setEvaluatorId(evaluatorId);
        submission.setEvaluatedDate(now.format(DISPLAY_DATE_FORMATTER));
        submission.setEvaluatedAt(now.format(DISPLAY_DATE_TIME_FORMATTER));

        Submission saved = submissionRepository.save(submission);
        hydrateSingleSubmissionBatch(saved);
        notifyStudentOfEvaluation(saved, assignment, "Graded", saved.getFeedback());
        return Optional.of(saved);
    }

    @Transactional
    public Optional<Submission> rejectSubmission(@NonNull String id, @Nullable Submission gradeData) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        if (gradeData == null) {
            throw new BadRequestException("Rejection payload is required");
        }
        String rawReason = gradeData.getRejectionReason() != null && !gradeData.getRejectionReason().trim().isEmpty()
                ? gradeData.getRejectionReason().trim()
                : (gradeData.getFeedback() != null ? gradeData.getFeedback().trim() : "");
        if (rawReason.isEmpty()) {
            throw new BadRequestException("A meaningful rejection reason is required");
        }

        Submission submission = submissionRepository.findById(id).orElse(null);
        if (submission == null) {
            return Optional.empty();
        }
        verifyTrainerCanEvaluateSubmission(submission);

        String defaultEvaluator = AuthContextUtils.getCurrentUserName().orElse("Instructor");
        LocalDateTime now = LocalDateTime.now();
        submission.setStatus("Rejected");
        submission.setScore(null);
        submission.setRejectionReason(rawReason);
        submission.setFeedback(rawReason);
        submission.setPrivateNotes(gradeData.getPrivateNotes() != null ? gradeData.getPrivateNotes() : "");
        submission.setEvaluator(gradeData.getEvaluator() != null && !gradeData.getEvaluator().trim().isEmpty()
                ? gradeData.getEvaluator().trim()
                : defaultEvaluator);
        submission.setEvaluatorId(AuthContextUtils.getCurrentUserId().orElse(null));
        submission.setEvaluatedDate(now.format(DISPLAY_DATE_FORMATTER));
        submission.setEvaluatedAt(now.format(DISPLAY_DATE_TIME_FORMATTER));

        Submission saved = submissionRepository.save(submission);
        hydrateSingleSubmissionBatch(saved);
        Assignment assignment = resolveAssignmentForSubmission(saved);
        notifyStudentOfEvaluation(saved, assignment, "Rejected", rawReason);

        return Optional.of(saved);
    }

    @Transactional
    public Submission submitAssignment(@NonNull String requestedStudentId, @Nullable Submission submissionData) {
        if (requestedStudentId == null || requestedStudentId.isBlank()) {
            throw new BadRequestException("Student ID is required");
        }
        String effectiveStudentId = studentAccessResolver != null
                ? studentAccessResolver.resolveEffectiveStudentId(requestedStudentId)
                : requestedStudentId;
        if (effectiveStudentId == null || effectiveStudentId.isBlank()) {
            throw new BadRequestException("Unable to resolve learner account");
        }
        if (submissionData == null) {
            throw new BadRequestException("Submission payload is required");
        }
        String assignmentId = submissionData.getAssignmentId();

        if (assignmentId == null || assignmentId.isBlank()) {
            throw new BadRequestException("Assignment ID is required");
        }
        Assignment assignment = assignmentRepository.findById(assignmentId).orElse(null);
        if (assignment != null && assignmentService != null && AuthContextUtils.isStudent()) {
            assignmentService.getAssignmentById(Objects.requireNonNull(assignment.getId()));
        }

        Set<String> studentIdsForLookup = new LinkedHashSet<>();
        studentIdsForLookup.add(effectiveStudentId);
        LmsUserDetails currentStudentUser = AuthContextUtils.getCurrentUser().orElse(null);
        if (currentStudentUser != null && AuthContextUtils.isStudent() && studentAccessResolver != null) {
            studentIdsForLookup.addAll(studentAccessResolver.resolveOwnStudentIds(currentStudentUser));
        }

        List<Submission> priorAttempts = submissionRepository
                .findByStudentIdInAndAssignmentIdOrderByAttemptDescSubmittedDateRawDescIdDesc(
                        studentIdsForLookup, assignmentId);
        Submission latestAttempt = priorAttempts.isEmpty() ? null : priorAttempts.get(0);

        LocalDateTime now = LocalDateTime.now();
        AssignmentService.ResubmissionPolicy policy =
                AssignmentService.evaluateSubmissionPolicy(assignment, latestAttempt, priorAttempts.size(), now);
        if (!policy.canSubmit()) {
            throw new BadRequestException(policy.blockedReason() != null
                    ? policy.blockedReason()
                    : "Submission is not permitted for this assignment");
        }

        String studentName = AuthContextUtils.getCurrentUserName().orElse("");
        String batchLabel = "";
        Optional<Student> studentOpt = studentRepository.findById(effectiveStudentId);
        if (studentOpt.isPresent()) {
            Student st = studentOpt.get();
            if (st.getName() != null && !st.getName().isBlank()) {
                studentName = st.getName();
            }
            if (st.getBatch() != null && !st.getBatch().isBlank() && !"Unassigned".equalsIgnoreCase(st.getBatch())) {
                batchLabel = st.getBatch();
            }
        } else if (appUserRepository != null) {
            Optional<AppUser> appUserOpt = appUserRepository.findById(effectiveStudentId);
            if (appUserOpt.isPresent() && appUserOpt.get().getName() != null) {
                studentName = appUserOpt.get().getName();
            }
        }

        if (batchLabel.isBlank() && batchRepository != null) {
            List<String> singleStudent = new ArrayList<>(1);
            singleStudent.add(effectiveStudentId);
            List<Object[]> summaries = batchRepository.findBatchSummariesByStudentIdIn(singleStudent);
            if (!summaries.isEmpty() && summaries.get(0)[2] != null) {
                batchLabel = summaries.get(0)[2].toString();
            }
        }

        boolean pastDue = assignment != null && AssignmentService.isPastDue(assignment.getDueDate(), now);
        int nextAttempt = priorAttempts.isEmpty()
                ? (submissionData.getAttempt() != null && submissionData.getAttempt() > 0 ? submissionData.getAttempt() : 1)
                : ((latestAttempt != null && latestAttempt.getAttempt() != null
                        ? Math.max(latestAttempt.getAttempt(), priorAttempts.size())
                        : priorAttempts.size()) + 1);

        Submission submission = new Submission();
        submission.setId("sub_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14));
        submission.setAssignmentId(assignmentId);
        submission.setAssignmentTitle(assignment != null ? assignment.getTitle() : submissionData.getAssignmentTitle());
        submission.setStudentId(effectiveStudentId);
        submission.setStudentName(studentName.isBlank() ? effectiveStudentId : studentName);
        submission.setStudentAvatar("");
        submission.setBatch(batchLabel);
        String formattedTime = now.format(DISPLAY_DATE_TIME_FORMATTER);
        submission.setSubmittedAt(pastDue ? formattedTime + " (Late)" : formattedTime);
        submission.setSubmittedDateRaw(Instant.now().toString());

        String resolvedStatus;
        if (policy.isResubmission()) {
            resolvedStatus = "Resubmitted";
        } else {
            resolvedStatus = pastDue ? "Late Submitted" : "Submitted";
        }
        if (assignment != null) {
            submission.setAssignment(assignment);
        }

        submission.setStatus(resolvedStatus);
        submission.setAttempt(nextAttempt);

        List<SubmissionFile> files = submissionData.getFiles();
        if (files != null) {
            List<SubmissionFile> attachedFiles = new ArrayList<>(files.size());
            for (SubmissionFile file : files) {
                if (file != null) {
                    SubmissionFile copy = new SubmissionFile();
                    copy.setName(file.getName());
                    copy.setSize(file.getSize());
                    copy.setType(file.getType());
                    copy.setSubmission(submission);
                    attachedFiles.add(copy);
                }
            }
            submission.setFiles(attachedFiles);
        }

        submission.setStudentNote(submissionData.getStudentNote() != null ? submissionData.getStudentNote() : "");
        submission.setScore(null);
        submission.setFeedback("");
        submission.setRejectionReason(null);
        submission.setPrivateNotes("");
        submission.setEvaluator("");
        submission.setEvaluatorId(null);
        submission.setEvaluatedDate("");
        submission.setEvaluatedAt(null);

        Submission saved = submissionRepository.save(submission);
        hydrateSingleSubmissionBatch(saved);
        if (policy.isResubmission()) {
            notifyResponsibleTrainersOfResubmission(saved, assignment, studentIdsForLookup);
        }
        return saved;
    }

    public Map<String, Object> getGradebookStats() {
        return getGradebookStats(null, null, null, null, null);
    }

    @NonNull
    public Map<String, Object> getGradebookStats(
            @Nullable String assignmentId,
            @Nullable String batchId,
            @Nullable String courseId,
            @Nullable String status,
            @Nullable String query) {
        return getGradebookStats(assignmentId, batchId, courseId, status, query, false);
    }

    @NonNull
    public Map<String, Object> getGradebookStats(
            @Nullable String assignmentId,
            @Nullable String batchId,
            @Nullable String courseId,
            @Nullable String status,
            @Nullable String query,
            boolean includeSubmittedKeys) {
        Specification<Submission> baseSpec = buildScopedSpecification(assignmentId, batchId, courseId, null, query);
        List<Submission> allScoped = baseSpec != null
                ? submissionRepository.findAll(baseSpec, Sort.by(Sort.Direction.DESC, "submittedDateRaw", "id"))
                : new ArrayList<>(0);
        List<Submission> latestScoped = filterByNormalizedStatus(deduplicateLatestPerAssignmentAndStudent(allScoped), status);
        long total = latestScoped.size();
        long pending = 0;
        long gradedCount = 0;
        long needsRevision = 0;
        long rejected = 0;
        long underReview = 0;
        long resubmitted = 0;
        long scoreSum = 0;
        Set<String> submittedAssignmentKeys = includeSubmittedKeys ? new LinkedHashSet<>() : null;

        for (Submission sub : latestScoped) {
            if (submittedAssignmentKeys != null && sub.getAssignmentId() != null && sub.getStudentId() != null) {
                submittedAssignmentKeys.add(sub.getAssignmentId() + "::" + sub.getStudentId());
            }
            String subStatus = sub.getStatus();
            if ("Submitted".equalsIgnoreCase(subStatus)
                    || "Pending".equalsIgnoreCase(subStatus)
                    || "Late Submitted".equalsIgnoreCase(subStatus)) {
                pending++;
            } else if ("Resubmitted".equalsIgnoreCase(subStatus)) {
                pending++;
                resubmitted++;
            } else if ("Under Review".equalsIgnoreCase(subStatus)) {
                pending++;
                underReview++;
            } else if ("Revision Needed".equalsIgnoreCase(subStatus) || "Needs Revision".equalsIgnoreCase(subStatus)) {
                needsRevision++;
            } else if ("Rejected".equalsIgnoreCase(subStatus)) {
                rejected++;
            } else if ("Graded".equalsIgnoreCase(subStatus) && sub.getScore() != null) {
                gradedCount++;
                scoreSum += sub.getScore();
            }
        }

        if (submittedAssignmentKeys != null
                && (normalizeBlankToNull(status) != null || normalizeBlankToNull(query) != null)) {
            Specification<Submission> unscopedStatusQuerySpec =
                    buildScopedSpecification(assignmentId, batchId, courseId, null, null);
            if (unscopedStatusQuerySpec != null) {
                for (Submission baseSub : submissionRepository.findAll(unscopedStatusQuerySpec)) {
                    if (baseSub.getAssignmentId() != null && baseSub.getStudentId() != null) {
                        submittedAssignmentKeys.add(baseSub.getAssignmentId() + "::" + baseSub.getStudentId());
                    }
                }
            }
        }

        String average = gradedCount > 0 ? Math.round((double) scoreSum / gradedCount) + "%" : "N/A";
        Map<String, Object> stats = new HashMap<>();
        stats.put("total", total);
        stats.put("pending", pending);
        stats.put("graded", gradedCount);
        stats.put("needsRevision", needsRevision);
        stats.put("rejected", rejected);
        stats.put("underReview", underReview);
        stats.put("resubmitted", resubmitted);
        stats.put("average", average);
        if (submittedAssignmentKeys != null) {
            stats.put("submittedKeys", new ArrayList<>(submittedAssignmentKeys));
        }
        return stats;
    }

    @Nullable
    private Specification<Submission> buildScopedSpecification(
            @Nullable String rawAssignmentId,
            @Nullable String rawBatchId,
            @Nullable String rawCourseId,
            @Nullable String rawStatus,
            @Nullable String rawQuery) {
        String assignmentId = normalizeBlankToNull(rawAssignmentId);
        String batchId = normalizeBlankToNull(rawBatchId);
        String courseId = normalizeBlankToNull(rawCourseId);
        String status = normalizeBlankToNull(rawStatus);
        String query = normalizeBlankToNull(rawQuery);

        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        LmsUserDetails currentUser = currentUserOpt.orElse(null);

        boolean isStudent = currentUser != null && AuthContextUtils.isStudent();
        boolean isTrainer = currentUser != null && AuthContextUtils.isTrainer();

        Set<String> studentOwnIds = Set.of();
        StudentAccessResolver.TrainerCourseStudentAccess trainerAccess = null;
        Set<String> trainerAccessibleAssignmentIds = null;

        if (currentUser != null && isStudent && studentAccessResolver != null) {
            studentOwnIds = studentAccessResolver.resolveOwnStudentIds(currentUser);
            if (studentOwnIds.isEmpty()) {
                return null;
            }
        } else if (currentUser != null && isTrainer && studentAccessResolver != null) {
            trainerAccess = studentAccessResolver.resolveTrainerCourseStudentAccess(currentUser);
            StudentAccessResolver.TrainerTeachingScope scope = trainerAccess.teachingScope();

            Long requestedCourseId = null;
            if (courseId != null) {
                requestedCourseId = StudentAccessResolver.parseLongSafe(courseId);
                if (requestedCourseId == null || !scope.teachesCourse(requestedCourseId, null)) {
                    throw new AccessDeniedException("Trainers can only access submissions for their assigned courses");
                }
            }

            if (batchId != null) {
                if (!scope.teachesBatch(batchId)) {
                    throw new AccessDeniedException("Trainers can only access submissions for their assigned batches");
                }
                if (requestedCourseId != null && !scope.teachesBatchAndCourse(batchId, requestedCourseId, null)) {
                    throw new AccessDeniedException("Trainers are not assigned to teach this course in the selected batch");
                }
            }

            if (assignmentId != null) {
                Assignment targetAssignment = assignmentRepository.findById(assignmentId).orElse(null);
                if (targetAssignment == null) {
                    return null;
                }
                AssignmentService.StudentLookup lookup = assignmentService != null
                        ? assignmentService.buildStudentLookupForAssignment(targetAssignment)
                        : AssignmentService.StudentLookup.empty();
                boolean allowed = assignmentService != null
                        ? assignmentService.isAssignmentAccessibleToTrainer(targetAssignment, trainerAccess, lookup, false)
                        : scope.teachesCourse(StudentAccessResolver.parseLongSafe(targetAssignment.getCourseId()), targetAssignment.getCourse());
                if (!allowed) {
                    throw new AccessDeniedException("Trainers can only access submissions for their assigned batch courses");
                }
                if (batchId != null) {
                    Long targetCid = StudentAccessResolver.parseLongSafe(targetAssignment.getCourseId());
                    if (!scope.teachesBatchAndCourse(batchId, targetCid, targetAssignment.getCourse())) {
                        throw new AccessDeniedException("Trainers are not assigned to teach this assignment's course in the selected batch");
                    }
                }
                trainerAccessibleAssignmentIds = Set.of(assignmentId);
            } else {
                List<Assignment> allAssignments = assignmentRepository.findAll();
                AssignmentService.StudentLookup lookup = assignmentService != null
                        ? assignmentService.buildStudentLookupIfNeeded(allAssignments)
                        : AssignmentService.StudentLookup.empty();
                Set<String> allowedIds = new LinkedHashSet<>();
                for (Assignment a : allAssignments) {
                    if (a == null || a.getId() == null) {
                        continue;
                    }
                    boolean allowed = assignmentService != null
                            ? assignmentService.isAssignmentAccessibleToTrainer(a, trainerAccess, lookup, false)
                            : scope.teachesCourse(StudentAccessResolver.parseLongSafe(a.getCourseId()), a.getCourse());
                    if (allowed) {
                        allowedIds.add(a.getId());
                    }
                }
                if (allowedIds.isEmpty()) {
                    return null;
                }
                trainerAccessibleAssignmentIds = allowedIds;
            }
        } else if (assignmentId != null && !assignmentRepository.existsById(assignmentId)) {
            return null;
        }

        BatchFilterScope batchFilterScope = batchId != null ? resolveBatchFilterScope(batchId) : null;
        if (batchFilterScope != null && batchFilterScope.isEmpty()) {
            return null;
        }

        final Set<String> finalStudentOwnIds = studentOwnIds;
        final StudentAccessResolver.TrainerCourseStudentAccess finalTrainerAccess = trainerAccess;
        final Set<String> finalTrainerAssignmentIds = trainerAccessibleAssignmentIds;
        final BatchFilterScope finalBatchScope = batchFilterScope;

        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            Join<Submission, Assignment> assignmentJoin = root.join("assignment", JoinType.LEFT);

            if (assignmentId != null) {
                predicates.add(cb.equal(root.get("assignmentId"), assignmentId));
            }

            if (courseId != null) {
                predicates.add(cb.equal(cb.trim(cb.coalesce(assignmentJoin.get("courseId"), "")), courseId));
            }

            if (finalBatchScope != null) {
                List<Predicate> batchPredicates = new ArrayList<>(2);
                if (!finalBatchScope.studentIds().isEmpty()) {
                    batchPredicates.add(root.get("studentId").in(finalBatchScope.studentIds()));
                }
                if (!finalBatchScope.batchKeysLower().isEmpty()) {
                    batchPredicates.add(cb.lower(cb.trim(cb.coalesce(root.get("batch"), "")))
                            .in(finalBatchScope.batchKeysLower()));
                }
                if (batchPredicates.isEmpty()) {
                    predicates.add(cb.disjunction());
                } else {
                    predicates.add(cb.or(batchPredicates.toArray(Predicate[]::new)));
                }
            }

            if (status != null && !"All".equalsIgnoreCase(status) && !"All Statuses".equalsIgnoreCase(status)) {
                if ("Needs Grading".equalsIgnoreCase(status) || "Pending Review".equalsIgnoreCase(status)) {
                    predicates.add(cb.lower(cb.coalesce(root.get("status"), ""))
                            .in(List.of("submitted", "pending", "late submitted", "resubmitted", "under review")));
                } else if ("Needs Revision".equalsIgnoreCase(status)) {
                    predicates.add(cb.lower(cb.coalesce(root.get("status"), ""))
                            .in(List.of("revision needed", "needs revision")));
                } else {
                    predicates.add(cb.equal(
                            cb.lower(cb.coalesce(root.get("status"), "")),
                            status.toLowerCase(Locale.ROOT)));
                }
            }

            if (query != null) {
                String pattern = "%" + query.toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(cb.coalesce(root.get("studentName"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("studentId"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("assignmentTitle"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("batch"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(assignmentJoin.get("title"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(assignmentJoin.get("course"), "")), pattern)
                ));
            }

            if (isStudent) {
                predicates.add(root.get("studentId").in(finalStudentOwnIds));
            } else if (isTrainer && finalTrainerAccess != null) {
                if (finalTrainerAssignmentIds == null || finalTrainerAssignmentIds.isEmpty()) {
                    predicates.add(cb.disjunction());
                } else {
                    predicates.add(root.get("assignmentId").in(finalTrainerAssignmentIds));
                }

                List<Predicate> courseStudentPredicates = new ArrayList<>();
                for (Map.Entry<Long, Set<String>> entry : finalTrainerAccess.studentIdsByCourseId().entrySet()) {
                    Long cid = entry.getKey();
                    Set<String> sids = entry.getValue();
                    if (cid == null || sids == null || sids.isEmpty()) {
                        continue;
                    }
                    courseStudentPredicates.add(cb.and(
                            cb.equal(cb.trim(cb.coalesce(assignmentJoin.get("courseId"), "")), String.valueOf(cid)),
                            root.get("studentId").in(sids)));
                }
                for (Map.Entry<String, Set<String>> entry : finalTrainerAccess.studentIdsByCourseTitleLower().entrySet()) {
                    String titleLower = entry.getKey();
                    Set<String> sids = entry.getValue();
                    if (titleLower == null || titleLower.isBlank() || sids == null || sids.isEmpty()) {
                        continue;
                    }
                    courseStudentPredicates.add(cb.and(
                            cb.or(
                                    cb.isNull(assignmentJoin.get("courseId")),
                                    cb.equal(cb.trim(assignmentJoin.get("courseId")), "")),
                            cb.equal(cb.lower(cb.trim(cb.coalesce(assignmentJoin.get("course"), ""))), titleLower),
                            root.get("studentId").in(sids)));
                }
                if (courseStudentPredicates.isEmpty()) {
                    predicates.add(cb.disjunction());
                } else {
                    predicates.add(cb.or(courseStudentPredicates.toArray(Predicate[]::new)));
                }
            }

            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    @NonNull
    private BatchFilterScope resolveBatchFilterScope(@NonNull String rawBatchFilter) {
        String normalized = rawBatchFilter.trim().toLowerCase(Locale.ROOT);
        Set<String> batchKeysLower = new LinkedHashSet<>();
        Set<String> studentIds = new LinkedHashSet<>();

        if (batchRepository != null) {
            String trimmedFilter = trimNonNull(rawBatchFilter);
            Batch matched = batchRepository.findById(trimmedFilter).orElse(null);
            if (matched == null) {
                for (Batch candidate : batchRepository.findAll()) {
                    if (candidate == null) {
                        continue;
                    }
                    String cId = candidate.getId() != null ? candidate.getId().trim().toLowerCase(Locale.ROOT) : "";
                    String cName = candidate.getName() != null ? candidate.getName().trim().toLowerCase(Locale.ROOT) : "";
                    String cTitle = candidate.getTitle() != null ? candidate.getTitle().trim().toLowerCase(Locale.ROOT) : "";
                    if (normalized.equals(cId) || normalized.equals(cName) || normalized.equals(cTitle)) {
                        matched = candidate;
                        break;
                    }
                }
            }
            if (matched != null) {
                if (matched.getId() != null && !matched.getId().isBlank()) {
                    batchKeysLower.add(matched.getId().trim().toLowerCase(Locale.ROOT));
                }
                if (matched.getName() != null && !matched.getName().isBlank()) {
                    batchKeysLower.add(matched.getName().trim().toLowerCase(Locale.ROOT));
                }
                if (matched.getTitle() != null && !matched.getTitle().isBlank()) {
                    batchKeysLower.add(matched.getTitle().trim().toLowerCase(Locale.ROOT));
                }
                if (matched.getStudentIds() != null) {
                    for (String sid : matched.getStudentIds()) {
                        if (sid != null && !sid.isBlank()) {
                            studentIds.add(sid);
                        }
                    }
                }
            } else {
                batchKeysLower.add(normalized);
            }
        } else {
            batchKeysLower.add(normalized);
        }

        return new BatchFilterScope(batchKeysLower, studentIds);
    }

    private void hydrateSingleSubmissionBatch(@Nullable Submission submission) {
        if (submission == null) {
            return;
        }
        List<Submission> single = new ArrayList<>(1);
        single.add(submission);
        hydrateSubmissionBatches(single);
    }

    private void hydrateSubmissionBatches(@NonNull Collection<Submission> submissions) {
        if (submissions.isEmpty()) {
            return;
        }
        Set<String> lookupStudentIds = new LinkedHashSet<>();
        for (Submission s : submissions) {
            if (s == null) {
                continue;
            }
            if (s.getFiles() != null) {
                Hibernate.initialize(s.getFiles());
            }
            if (s.getStudentId() == null || s.getStudentId().isBlank()) {
                continue;
            }
            String batch = s.getBatch();
            if (batch == null || batch.isBlank() || batch.equalsIgnoreCase(s.getStudentId())
                    || batch.toUpperCase(Locale.ROOT).startsWith("STU-")) {
                lookupStudentIds.add(s.getStudentId());
            }
        }
        if (lookupStudentIds.isEmpty() || batchRepository == null) {
            return;
        }
        Map<String, String> batchNameByStudentId = new HashMap<>();
        for (Object[] row : batchRepository.findBatchSummariesByStudentIdIn(lookupStudentIds)) {
            if (row != null && row.length >= 3 && row[0] != null && row[2] != null) {
                String sid = row[0].toString();
                String bName = row[2].toString();
                if (!bName.isBlank()) {
                    batchNameByStudentId.putIfAbsent(sid, bName);
                }
            }
        }
        for (Submission s : submissions) {
            if (s == null || s.getStudentId() == null) {
                continue;
            }
            String batch = s.getBatch();
            if (batch == null || batch.isBlank() || batch.equalsIgnoreCase(s.getStudentId())
                    || batch.toUpperCase(Locale.ROOT).startsWith("STU-")) {
                String resolved = batchNameByStudentId.get(s.getStudentId());
                if (resolved != null && !resolved.isBlank()) {
                    s.setBatch(resolved);
                }
            }
        }
    }

    @Nullable
    private static String normalizeBlankToNull(@Nullable String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private record BatchFilterScope(
            @NonNull Set<String> batchKeysLower,
            @NonNull Set<String> studentIds
    ) {
        boolean isEmpty() {
            return batchKeysLower.isEmpty() && studentIds.isEmpty();
        }
    }

    private void verifyCanViewSubmission(@NonNull Submission submission) {
        LmsUserDetails user = AuthContextUtils.getCurrentUser().orElse(null);
        if (user == null || AuthContextUtils.isAdmin()) {
            return;
        }
        if (AuthContextUtils.isStudent() && studentAccessResolver != null) {
            Set<String> ownIds = studentAccessResolver.resolveOwnStudentIds(user);
            if (!ownIds.contains(submission.getStudentId())) {
                throw new AccessDeniedException("Students can only view their own submissions");
            }
            return;
        }
        if (AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerCourseStudentAccess access =
                    studentAccessResolver.resolveTrainerCourseStudentAccess(user);
            if (!canTrainerAccessSubmission(submission, user, access)) {
                throw new AccessDeniedException("Trainers can only access submissions for their assigned batches");
            }
        }
    }

    private void verifyTrainerCanEvaluateSubmission(@NonNull Submission submission) {
        if (!AuthContextUtils.isTrainer() || studentAccessResolver == null) {
            return;
        }
        LmsUserDetails user = AuthContextUtils.getCurrentUser().orElse(null);
        if (user == null) {
            return;
        }
        StudentAccessResolver.TrainerCourseStudentAccess access =
                studentAccessResolver.resolveTrainerCourseStudentAccess(user);
        if (!canTrainerAccessSubmission(submission, user, access)) {
            throw new AccessDeniedException("Trainers can only grade or reject submissions for their assigned batches");
        }
    }

    private boolean canTrainerAccessSubmission(
            @NonNull Submission submission,
            @NonNull LmsUserDetails trainerUser,
            @NonNull StudentAccessResolver.TrainerCourseStudentAccess access) {
        String sid = submission.getStudentId();
        if (sid == null || sid.isBlank() || !access.allAllowedStudentIds().contains(sid)) {
            return false;
        }
        Assignment assignment = submission.getAssignment();
        String assignmentId = submission.getAssignmentId();
        if (assignment == null && assignmentId != null && !assignmentId.isBlank()) {
            assignment = assignmentRepository.findById(assignmentId).orElse(null);
        }
        if (assignment != null && assignmentService != null) {
            AssignmentService.StudentLookup lookup = assignmentService.buildStudentLookupForAssignment(assignment);
            if (!assignmentService.isAssignmentAccessibleToTrainer(assignment, access, lookup, false)) {
                return false;
            }
            Long cid = StudentAccessResolver.parseLongSafe(assignment.getCourseId());
            return access.canAccessStudentForCourse(sid, cid, assignment.getCourse());
        }
        return access.allAllowedStudentIds().contains(sid);
    }

    // JDK String.trim() lacks @NonNull return annotation under Eclipse JDT.
    @SuppressWarnings("null")
    @NonNull
    private static String trimNonNull(@NonNull String value) {
        return value.trim();
    }

    @Nullable
    private Assignment resolveAssignmentForSubmission(@NonNull Submission submission) {
        Assignment existing = submission.getAssignment();
        if (existing != null) {
            return existing;
        }
        String assignmentId = submission.getAssignmentId();
        return (assignmentId != null && !assignmentId.isBlank())
                ? assignmentRepository.findById(assignmentId).orElse(null)
                : null;
    }

    private void hydrateAttemptHistory(@NonNull Submission submission) {
        String assignmentId = submission.getAssignmentId();
        String studentId = submission.getStudentId();
        if (assignmentId == null || assignmentId.isBlank() || studentId == null || studentId.isBlank()) {
            submission.setAttemptHistory(List.of());
            return;
        }
        List<Submission> attempts = submissionRepository
                .findByStudentIdAndAssignmentIdOrderByAttemptDescSubmittedDateRawDescIdDesc(studentId, assignmentId);
        List<Submission.AttemptHistoryItem> history = new ArrayList<>(attempts.size());
        for (Submission item : attempts) {
            List<Submission.AttemptFileItem> fileItems = new ArrayList<>();
            if (item.getFiles() != null) {
                for (SubmissionFile sf : item.getFiles()) {
                    if (sf != null) {
                        fileItems.add(new Submission.AttemptFileItem(sf.getId(), sf.getName(), sf.getSize(), sf.getType()));
                    }
                }
            }
            history.add(new Submission.AttemptHistoryItem(
                    item.getId(),
                    item.getAttempt(),
                    item.getStatus(),
                    item.getSubmittedAt(),
                    item.getSubmittedDateRaw(),
                    item.getScore(),
                    item.getFeedback(),
                    item.getRejectionReason(),
                    item.getEvaluator(),
                    item.getEvaluatedDate(),
                    item.getEvaluatedAt(),
                    item.getStudentNote(),
                    fileItems
            ));
        }
        submission.setAttemptHistory(history);
    }

    @NonNull
    private static List<Submission> deduplicateLatestPerAssignmentAndStudent(@NonNull List<Submission> rawSubmissions) {
        if (rawSubmissions.isEmpty()) {
            return new ArrayList<>(0);
        }
        Map<String, Submission> latestByKey = new LinkedHashMap<>();
        for (Submission sub : rawSubmissions) {
            if (sub == null) {
                continue;
            }
            String key = (sub.getAssignmentId() != null ? sub.getAssignmentId() : "")
                    + "::"
                    + (sub.getStudentId() != null ? sub.getStudentId() : sub.getId());
            Submission current = latestByKey.get(key);
            if (current == null || isNewerAttempt(sub, current)) {
                latestByKey.put(key, sub);
            }
        }
        List<Submission> result = new ArrayList<>(latestByKey.values());
        result.sort(Comparator.comparing(
                        (Submission s) -> s.getSubmittedDateRaw() != null ? s.getSubmittedDateRaw() : "",
                        Comparator.reverseOrder())
                .thenComparing(s -> s.getAttempt() != null ? s.getAttempt() : 0, Comparator.reverseOrder())
                .thenComparing(s -> s.getId() != null ? s.getId() : "", Comparator.reverseOrder()));
        return result;
    }

    private static boolean isNewerAttempt(@NonNull Submission candidate, @NonNull Submission current) {
        int candAttempt = candidate.getAttempt() != null ? candidate.getAttempt() : 1;
        int currAttempt = current.getAttempt() != null ? current.getAttempt() : 1;
        if (candAttempt != currAttempt) {
            return candAttempt > currAttempt;
        }
        String candDate = candidate.getSubmittedDateRaw() != null ? candidate.getSubmittedDateRaw() : "";
        String currDate = current.getSubmittedDateRaw() != null ? current.getSubmittedDateRaw() : "";
        int dateCmp = candDate.compareTo(currDate);
        if (dateCmp != 0) {
            return dateCmp > 0;
        }
        String candId = candidate.getId() != null ? candidate.getId() : "";
        String currId = current.getId() != null ? current.getId() : "";
        return candId.compareTo(currId) > 0;
    }

    @NonNull
    private static List<Submission> filterByNormalizedStatus(
            @NonNull List<Submission> submissions,
            @Nullable String rawStatus) {
        String status = normalizeBlankToNull(rawStatus);
        if (status == null || "All".equalsIgnoreCase(status) || "All Statuses".equalsIgnoreCase(status)) {
            return submissions;
        }
        List<Submission> filtered = new ArrayList<>(submissions.size());
        for (Submission s : submissions) {
            if (s != null && matchesNormalizedStatus(s, status)) {
                filtered.add(s);
            }
        }
        return filtered;
    }

    private static boolean matchesNormalizedStatus(@NonNull Submission submission, @NonNull String status) {
        String subStatus = submission.getStatus() != null ? submission.getStatus().trim() : "";
        if ("Needs Grading".equalsIgnoreCase(status) || "Pending Review".equalsIgnoreCase(status)) {
            return "Submitted".equalsIgnoreCase(subStatus)
                    || "Pending".equalsIgnoreCase(subStatus)
                    || "Late Submitted".equalsIgnoreCase(subStatus)
                    || "Resubmitted".equalsIgnoreCase(subStatus)
                    || "Under Review".equalsIgnoreCase(subStatus);
        }
        if ("Needs Revision".equalsIgnoreCase(status)) {
            return "Revision Needed".equalsIgnoreCase(subStatus) || "Needs Revision".equalsIgnoreCase(subStatus);
        }
        if ("Reviewed".equalsIgnoreCase(status) || "Accepted".equalsIgnoreCase(status) || "Evaluated".equalsIgnoreCase(status)) {
            return "Graded".equalsIgnoreCase(subStatus);
        }
        return subStatus.equalsIgnoreCase(status);
    }

    private void notifyStudentOfEvaluation(
            @NonNull Submission submission,
            @Nullable Assignment assignment,
            @NonNull String outcomeStatus,
            @Nullable String reasonOrFeedback) {
        if (notificationService == null || submission.getStudentId() == null || submission.getStudentId().isBlank()) {
            return;
        }
        String assignmentTitle = (assignment != null && assignment.getTitle() != null && !assignment.getTitle().isBlank())
                ? assignment.getTitle().trim()
                : (submission.getAssignmentTitle() != null && !submission.getAssignmentTitle().isBlank()
                        ? submission.getAssignmentTitle().trim()
                        : "Assignment");
        String targetAssignmentId = submission.getAssignmentId();
        String title;
        String description;

        if ("Rejected".equalsIgnoreCase(outcomeStatus)) {
            title = "Assignment Rejected";
            description = "Your submission for " + assignmentTitle
                    + " has been rejected. Review your trainer's feedback for further instructions.";
        } else if ("Revision Needed".equalsIgnoreCase(outcomeStatus) || "Needs Revision".equalsIgnoreCase(outcomeStatus)) {
            title = "Assignment Revision Requested";
            description = "Revisions were requested for your submission on '" + assignmentTitle + "'."
                    + (reasonOrFeedback != null && !reasonOrFeedback.isBlank() ? " Feedback: " + reasonOrFeedback.trim() : "");
        } else {
            title = "Assignment Evaluated";
            String scoreSuffix = "";
            if (submission.getScore() != null) {
                Integer maxMarks = assignment != null ? assignment.getMaxMarks() : null;
                scoreSuffix = (maxMarks != null && maxMarks > 0)
                        ? " (Score: " + submission.getScore() + "/" + maxMarks + ")"
                        : " (Score: " + submission.getScore() + ")";
            }
            description = "Your submission for '" + assignmentTitle + "' has been evaluated" + scoreSuffix + ".";
        }

        try {
            notificationService.createNotification(
                    submission.getStudentId(),
                    "student",
                    "reminder",
                    "ClipboardList",
                    title,
                    description,
                    "assignment",
                    targetAssignmentId);
        } catch (RuntimeException e) {
            log.warn("Unable to dispatch student evaluation notification for submission {}: {}", submission.getId(), e.getMessage());
        }
    }

    private void notifyResponsibleTrainersOfResubmission(
            @NonNull Submission saved,
            @Nullable Assignment assignment,
            @NonNull Set<String> studentIdsForLookup) {
        if (notificationService == null || trainerAssignmentRepository == null || assignment == null) {
            return;
        }
        Long courseId = StudentAccessResolver.parseLongSafe(assignment.getCourseId());
        if (courseId == null) {
            return;
        }
        try {
            List<TrainerAssignment> courseAssignments = trainerAssignmentRepository.findByCourseIdAndActiveTrue(courseId);
            if (courseAssignments.isEmpty()) {
                return;
            }
            Set<String> candidateBatchIds = new LinkedHashSet<>();
            for (TrainerAssignment ta : courseAssignments) {
                if (ta != null && ta.getBatchId() != null && !ta.getBatchId().isBlank()) {
                    candidateBatchIds.add(ta.getBatchId());
                }
            }
            if (candidateBatchIds.isEmpty() || batchRepository == null) {
                return;
            }

            Map<String, Batch> batchesById = new HashMap<>();
            for (Batch batch : batchRepository.findAllById(candidateBatchIds)) {
                if (batch != null && batch.getId() != null) {
                    batchesById.put(batch.getId(), batch);
                }
            }

            boolean specificBatchesScope = "Specific Batches".equalsIgnoreCase(
                    assignment.getScope() != null ? assignment.getScope().trim() : "");
            Set<String> assignmentBatchTokens = new LinkedHashSet<>();
            if (specificBatchesScope) {
                if (assignment.getBatchId() != null && !assignment.getBatchId().isBlank()) {
                    assignmentBatchTokens.add(assignment.getBatchId().trim().toLowerCase(Locale.ROOT));
                }
                if (assignment.getBatch() != null && !assignment.getBatch().isBlank()) {
                    for (String tok : assignment.getBatch().split(",")) {
                        if (!tok.trim().isEmpty()) {
                            assignmentBatchTokens.add(tok.trim().toLowerCase(Locale.ROOT));
                        }
                    }
                }
            }

            Set<String> targetTrainerIds = new LinkedHashSet<>();
            for (TrainerAssignment ta : courseAssignments) {
                if (ta == null || ta.getTrainerId() == null || ta.getBatchId() == null) {
                    continue;
                }
                Batch batch = batchesById.get(ta.getBatchId());
                if (batch == null || batch.getStudentIds() == null) {
                    continue;
                }
                boolean studentInBatch = false;
                for (String sid : studentIdsForLookup) {
                    if (batch.getStudentIds().contains(sid)) {
                        studentInBatch = true;
                        break;
                    }
                }
                if (!studentInBatch) {
                    continue;
                }
                if (specificBatchesScope && !assignmentBatchTokens.isEmpty()) {
                    String bidLower = batch.getId() != null ? batch.getId().trim().toLowerCase(Locale.ROOT) : "";
                    String bNameLower = batch.getName() != null ? batch.getName().trim().toLowerCase(Locale.ROOT) : "";
                    String bTitleLower = batch.getTitle() != null ? batch.getTitle().trim().toLowerCase(Locale.ROOT) : "";
                    if (!assignmentBatchTokens.contains(bidLower)
                            && !assignmentBatchTokens.contains(bNameLower)
                            && !assignmentBatchTokens.contains(bTitleLower)) {
                        continue;
                    }
                }
                targetTrainerIds.add(ta.getTrainerId());
            }

            if (targetTrainerIds.isEmpty()) {
                return;
            }

            Set<String> activeTrainerIds = targetTrainerIds;
            if (trainerRepository != null) {
                Set<String> verifiedActive = new LinkedHashSet<>();
                for (Trainer t : trainerRepository.findAllById(targetTrainerIds)) {
                    if (t != null && t.getId() != null && !"Inactive".equalsIgnoreCase(t.getStatus())) {
                        verifiedActive.add(t.getId());
                    }
                }
                activeTrainerIds = verifiedActive;
            }

            if (activeTrainerIds.isEmpty()) {
                return;
            }

            String assignmentTitle = assignment.getTitle() != null && !assignment.getTitle().isBlank()
                    ? assignment.getTitle().trim()
                    : "Assignment";
            String studentName = saved.getStudentName() != null && !saved.getStudentName().isBlank()
                    ? saved.getStudentName().trim()
                    : "A learner";
            int attemptNum = saved.getAttempt() != null ? saved.getAttempt() : 2;
            notificationService.createNotificationsBatch(
                    activeTrainerIds,
                    "trainer",
                    "reminder",
                    "ClipboardList",
                    "Assignment Resubmitted",
                    studentName + " submitted Attempt #" + attemptNum + " for '" + assignmentTitle + "'.",
                    "submission",
                    saved.getId());
        } catch (RuntimeException e) {
            log.warn("Unable to notify trainers of resubmission for {}: {}", saved.getId(), e.getMessage());
        }
    }
}
