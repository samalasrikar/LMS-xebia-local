package com.lms.backend.progress;

import com.lms.backend.assignment.Assignment;
import com.lms.backend.assignment.AssignmentService;
import com.lms.backend.batch.Batch;
import com.lms.backend.batch.BatchCourse;
import com.lms.backend.batch.BatchCourseRepository;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.enrolment.CourseEnrolment;
import com.lms.backend.enrolment.CourseEnrolmentRepository;
import com.lms.backend.enrolment.EnrolmentService;
import com.lms.backend.event.Event;
import com.lms.backend.event.EventRepository;
import com.lms.backend.event.EventService;
import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.learning.CurriculumVisibilityUtils;
import com.lms.backend.learning.content.Content;
import com.lms.backend.learning.content.ContentMapper;
import com.lms.backend.learning.content.ContentRepository;
import com.lms.backend.learning.content.dto.ContentResponse;
import com.lms.backend.learning.course.Course;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.learning.module.Module;
import com.lms.backend.learning.module.ModuleRepository;
import com.lms.backend.learning.submodule.SubModule;
import com.lms.backend.learning.submodule.SubModuleRepository;
import com.lms.backend.progress.dto.LessonCompletionDto;
import com.lms.backend.progress.dto.StudentCourseProgressDto;
import com.lms.backend.progress.dto.StudentDashboardDto;
import com.lms.backend.progress.dto.StudentWorkspaceDto;
import com.lms.backend.quiz.Quiz;
import com.lms.backend.quiz.QuizService;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentAccessResolver;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.trainer.Trainer;
import com.lms.backend.trainer.TrainerAssignment;
import com.lms.backend.trainer.TrainerAssignmentRepository;
import com.lms.backend.trainer.TrainerRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/**
 * Owns persisted student lesson progress, course completion calculation,
 * course learning workspace assembly, and student dashboard aggregation.
 */
@Service
@Transactional(readOnly = true)
public class LessonProgressService {

    private final CourseEnrolmentRepository courseEnrolmentRepository;
    private final LessonProgressRepository lessonProgressRepository;
    private final CourseRepository courseRepository;
    private final ModuleRepository moduleRepository;
    private final SubModuleRepository subModuleRepository;
    private final ContentRepository contentRepository;
    private final ContentMapper contentMapper;
    private final BatchRepository batchRepository;
    private final BatchCourseRepository batchCourseRepository;
    private final StudentRepository studentRepository;
    private final TrainerAssignmentRepository trainerAssignmentRepository;
    private final TrainerRepository trainerRepository;
    private final StudentAccessResolver studentAccessResolver;
    private final EnrolmentService enrolmentService;
    private final ObjectProvider<AssignmentService> assignmentServiceProvider;
    private final ObjectProvider<QuizService> quizServiceProvider;
    private final ObjectProvider<EventService> eventServiceProvider;
    private final ObjectProvider<EventRepository> eventRepositoryProvider;

    public LessonProgressService(
            CourseEnrolmentRepository courseEnrolmentRepository,
            LessonProgressRepository lessonProgressRepository,
            CourseRepository courseRepository,
            ModuleRepository moduleRepository,
            SubModuleRepository subModuleRepository,
            ContentRepository contentRepository,
            ContentMapper contentMapper,
            BatchRepository batchRepository,
            BatchCourseRepository batchCourseRepository,
            StudentRepository studentRepository,
            TrainerAssignmentRepository trainerAssignmentRepository,
            TrainerRepository trainerRepository,
            StudentAccessResolver studentAccessResolver,
            EnrolmentService enrolmentService,
            ObjectProvider<AssignmentService> assignmentServiceProvider,
            ObjectProvider<QuizService> quizServiceProvider,
            ObjectProvider<EventService> eventServiceProvider,
            ObjectProvider<EventRepository> eventRepositoryProvider) {
        this.courseEnrolmentRepository = courseEnrolmentRepository;
        this.lessonProgressRepository = lessonProgressRepository;
        this.courseRepository = courseRepository;
        this.moduleRepository = moduleRepository;
        this.subModuleRepository = subModuleRepository;
        this.contentRepository = contentRepository;
        this.contentMapper = contentMapper;
        this.batchRepository = batchRepository;
        this.batchCourseRepository = batchCourseRepository;
        this.studentRepository = studentRepository;
        this.trainerAssignmentRepository = trainerAssignmentRepository;
        this.trainerRepository = trainerRepository;
        this.studentAccessResolver = studentAccessResolver;
        this.enrolmentService = enrolmentService;
        this.assignmentServiceProvider = assignmentServiceProvider;
        this.quizServiceProvider = quizServiceProvider;
        this.eventServiceProvider = eventServiceProvider;
        this.eventRepositoryProvider = eventRepositoryProvider;
    }

    public StudentDashboardDto getStudentDashboard() {
        LmsUserDetails user = requireAuthenticatedStudent();
        String primaryStudentId = studentAccessResolver.resolvePrimaryStudentId(user);
        Set<String> ownIds = studentAccessResolver.resolveOwnStudentIds(user);
        Student studentProfile = studentRepository.findById(primaryStudentId).orElse(null);

        List<Batch> batches = ownIds.isEmpty()
                ? List.of()
                : batchRepository.findBatchesContainingAnyStudent(ownIds);
        CohortSnapshot cohortSnapshot = loadCohortSnapshot(batches);
        Map<String, String> batchInstructorLabelById = resolveBatchInstructorLabels(cohortSnapshot);
        List<StudentDashboardDto.BatchSummary> batchSummaries = new ArrayList<>(batches.size());
        List<String> batchNames = new ArrayList<>(batches.size());
        for (Batch batch : batches) {
            String displayName = batch.getName() != null && !batch.getName().isBlank()
                    ? batch.getName()
                    : batch.getTitle();
            String instructorLabel = batch.getId() != null
                    ? batchInstructorLabelById.getOrDefault(batch.getId(), "Unassigned")
                    : "Unassigned";
            batchSummaries.add(new StudentDashboardDto.BatchSummary(
                    batch.getId(),
                    displayName,
                    batch.getStatus(),
                    instructorLabel
            ));
            if (displayName != null && !displayName.isBlank()) {
                batchNames.add(displayName);
            }
        }

        String batchSummaryText = !batchNames.isEmpty()
                ? String.join(", ", batchNames)
                : (studentProfile != null && studentProfile.getBatch() != null ? studentProfile.getBatch() : "Unassigned");

        StudentDashboardDto.StudentProfileSummary profileSummary = new StudentDashboardDto.StudentProfileSummary(
                primaryStudentId,
                studentProfile != null && studentProfile.getName() != null ? studentProfile.getName() : user.getName(),
                studentProfile != null && studentProfile.getEmail() != null ? studentProfile.getEmail() : user.getEmail(),
                studentProfile != null && studentProfile.getDepartment() != null ? studentProfile.getDepartment() : "",
                batchSummaryText
        );

        List<StudentCourseProgressDto> courses = buildEnrolledCourses(ownIds, cohortSnapshot);

        int inProgressCount = 0;
        int completedCount = 0;
        int progressSum = 0;
        StudentCourseProgressDto mostRecentActive = null;
        StudentCourseProgressDto firstIncomplete = null;

        for (StudentCourseProgressDto course : courses) {
            progressSum += course.progressPercent();
            if (CourseEnrolment.STATUS_COMPLETED.equalsIgnoreCase(course.status())) {
                completedCount++;
            } else {
                if (firstIncomplete == null) {
                    firstIncomplete = course;
                }
                if (CourseEnrolment.STATUS_IN_PROGRESS.equalsIgnoreCase(course.status())) {
                    inProgressCount++;
                }
            }
            if (course.lastAccessedAt() != null && !CourseEnrolment.STATUS_COMPLETED.equalsIgnoreCase(course.status())) {
                if (mostRecentActive == null
                        || (mostRecentActive.lastAccessedAt() != null
                        && course.lastAccessedAt().isAfter(mostRecentActive.lastAccessedAt()))) {
                    mostRecentActive = course;
                }
            }
        }

        StudentCourseProgressDto continueLearning = mostRecentActive != null
                ? mostRecentActive
                : (firstIncomplete != null ? firstIncomplete : (courses.isEmpty() ? null : courses.get(0)));

        int overallProgress = courses.isEmpty() ? 0 : Math.round((float) progressSum / courses.size());

        int pendingAssignments = countPendingAssignments(primaryStudentId);
        int availableQuizzes = countAvailableQuizzes(primaryStudentId);
        int upcomingEvents = countUpcomingEvents();

        StudentDashboardDto.SummaryMetrics metrics = new StudentDashboardDto.SummaryMetrics(
                courses.size(),
                inProgressCount,
                completedCount,
                pendingAssignments,
                availableQuizzes,
                upcomingEvents,
                overallProgress
        );

        return new StudentDashboardDto(
                profileSummary,
                batchSummaries,
                metrics,
                courses,
                continueLearning
        );
    }

    public List<StudentCourseProgressDto> getEnrolledCourses() {
        LmsUserDetails user = requireAuthenticatedStudent();
        Set<String> ownIds = studentAccessResolver.resolveOwnStudentIds(user);
        return buildEnrolledCourses(ownIds);
    }

    public StudentWorkspaceDto getCourseWorkspace(@NonNull Long courseId) {
        LmsUserDetails user = requireAuthenticatedStudent();
        Set<String> ownIds = studentAccessResolver.resolveOwnStudentIds(user);

        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new ResourceNotFoundException("Course not found"));
        if (!CurriculumVisibilityUtils.isCourseVisibleToCurrentUser(course)
                || !enrolmentService.canCurrentUserAccessCourse(courseId)) {
            throw new AccessDeniedException("You are not enrolled in this course");
        }

        CourseEnrolment enrolment = resolveCourseEnrolment(ownIds, courseId)
                .orElseThrow(() -> new AccessDeniedException("You are not enrolled in this course"));

        List<Module> modules = moduleRepository.findByCourse_IdOrderBySortOrderAsc(courseId);
        List<Long> moduleIds = new ArrayList<>(modules.size());
        for (Module module : modules) {
            if (module.getId() != null) {
                moduleIds.add(module.getId());
            }
        }

        Map<Long, List<SubModule>> subModulesByModule = new HashMap<>();
        List<Long> allSubModuleIds = new ArrayList<>();
        if (!moduleIds.isEmpty()) {
            for (SubModule sm : subModuleRepository.findByModule_IdInOrderBySortOrderAsc(moduleIds)) {
                if (sm.getModule() != null && sm.getModule().getId() != null) {
                    subModulesByModule.computeIfAbsent(sm.getModule().getId(), k -> new ArrayList<>()).add(sm);
                }
                if (sm.getId() != null) {
                    allSubModuleIds.add(sm.getId());
                }
            }
        }

        Map<Long, List<ContentResponse>> contentsBySubModule = new HashMap<>();
        if (!allSubModuleIds.isEmpty()) {
            for (Content content : contentRepository.findBySubModule_IdInOrderBySortOrderAscIdAsc(allSubModuleIds)) {
                if (content.getSubModule() != null && content.getSubModule().getId() != null) {
                    contentsBySubModule
                            .computeIfAbsent(content.getSubModule().getId(), k -> new ArrayList<>())
                            .add(contentMapper.toResponse(content));
                }
            }
        }

        Map<Long, LessonProgress> progressBySubModule = new HashMap<>();
        if (!ownIds.isEmpty()) {
            for (LessonProgress lp : lessonProgressRepository.findByLearnerIdInAndCourseId(ownIds, courseId)) {
                if (lp.getSubModuleId() != null) {
                    LessonProgress current = progressBySubModule.get(lp.getSubModuleId());
                    if (current == null || (lp.isCompleted() && !current.isCompleted())) {
                        progressBySubModule.put(lp.getSubModuleId(), lp);
                    }
                }
            }
        }

        Set<Long> validSubIdSet = new LinkedHashSet<>(allSubModuleIds);
        int completedCount = 0;
        Long firstSubId = null;
        Long firstIncompleteSubId = null;
        Long lastAccessedModuleId = null;
        Long lastSubId = enrolment.getLastSubModuleId();

        List<StudentWorkspaceDto.WorkspaceModuleDto> workspaceModules = new ArrayList<>(modules.size());
        for (Module module : modules) {
            List<SubModule> modSubModules = subModulesByModule.getOrDefault(module.getId(), List.of());
            List<StudentWorkspaceDto.WorkspaceSubModuleDto> subDtos = new ArrayList<>(modSubModules.size());
            for (SubModule sm : modSubModules) {
                Long smId = sm.getId();
                if (firstSubId == null) {
                    firstSubId = smId;
                }
                LessonProgress lp = progressBySubModule.get(smId);
                boolean isCompleted = lp != null && lp.isCompleted();
                if (isCompleted) {
                    completedCount++;
                } else if (firstIncompleteSubId == null) {
                    firstIncompleteSubId = smId;
                }
                if (lastSubId != null && lastSubId.equals(smId)) {
                    lastAccessedModuleId = module.getId();
                }

                subDtos.add(new StudentWorkspaceDto.WorkspaceSubModuleDto(
                        smId,
                        sm.getTitle(),
                        sm.getDescription(),
                        sm.getSortOrder(),
                        isCompleted,
                        lp != null ? lp.getCompletedAt() : null,
                        lp != null ? lp.getLastAccessedAt() : null,
                        contentsBySubModule.getOrDefault(smId, List.of())
                ));
            }
            workspaceModules.add(new StudentWorkspaceDto.WorkspaceModuleDto(
                    module.getId(),
                    module.getTitle(),
                    module.getDescription(),
                    module.getSortOrder(),
                    subDtos
            ));
        }

        int totalLessons = validSubIdSet.size();
        int calculatedProgress = computeProgressPercent(completedCount, totalLessons);
        Long recommendedSubId = (lastSubId != null && validSubIdSet.contains(lastSubId))
                ? lastSubId
                : (firstIncompleteSubId != null ? firstIncompleteSubId : firstSubId);

        Long resolvedResumeModuleId = lastAccessedModuleId;
        if (resolvedResumeModuleId == null && recommendedSubId != null) {
            for (StudentWorkspaceDto.WorkspaceModuleDto wm : workspaceModules) {
                for (StudentWorkspaceDto.WorkspaceSubModuleDto wsm : wm.subModules()) {
                    if (Objects.equals(wsm.id(), recommendedSubId)) {
                        resolvedResumeModuleId = wm.id();
                        break;
                    }
                }
                if (resolvedResumeModuleId != null) {
                    break;
                }
            }
        }

        Set<Long> batchCourseSet = loadBatchCourseSet(ownIds);
        CourseTrainerResolution trainerResolution = resolveCourseTrainersForStudent(ownIds).get(courseId);
        StudentCourseProgressDto courseDto = toCourseProgressDto(
                course,
                enrolment,
                totalLessons,
                completedCount,
                calculatedProgress,
                resolvedResumeModuleId,
                recommendedSubId,
                batchCourseSet.contains(courseId),
                trainerResolution
        );

        return new StudentWorkspaceDto(courseDto, workspaceModules, recommendedSubId);
    }

    @Transactional
    public LessonCompletionDto recordLessonAccess(@NonNull Long subModuleId) {
        LmsUserDetails user = requireAuthenticatedStudent();
        String primaryLearnerId = studentAccessResolver.resolvePrimaryStudentId(user);
        Set<String> ownIds = studentAccessResolver.resolveOwnStudentIds(user);

        SubModule subModule = subModuleRepository.findById(subModuleId)
                .orElseThrow(() -> new ResourceNotFoundException("Lesson not found"));
        Course course = extractVisibleEnrolledCourse(subModule);
        Long courseId = Objects.requireNonNull(course.getId());

        CourseEnrolment enrolment = resolveCourseEnrolment(ownIds, courseId).orElse(null);
        if (enrolment == null) {
            throw new AccessDeniedException("You are not enrolled in this course");
        }

        LocalDateTime now = LocalDateTime.now();
        LessonProgress progress = findOrCreateLessonProgress(primaryLearnerId, ownIds, courseId, subModuleId);
        progress.setLastAccessedAt(now);
        lessonProgressRepository.save(progress);

        enrolment.setLastAccessedAt(now);
        enrolment.setLastSubModuleId(subModuleId);
        if (CourseEnrolment.STATUS_NOT_STARTED.equalsIgnoreCase(enrolment.getStatus())) {
            enrolment.setStatus(CourseEnrolment.STATUS_IN_PROGRESS);
        }
        courseEnrolmentRepository.save(enrolment);

        return buildCompletionResult(enrolment, progress, ownIds, courseId);
    }

    @Transactional
    public LessonCompletionDto markLessonCompleted(@NonNull Long subModuleId, boolean completed) {
        LmsUserDetails user = requireAuthenticatedStudent();
        String primaryLearnerId = studentAccessResolver.resolvePrimaryStudentId(user);
        Set<String> ownIds = studentAccessResolver.resolveOwnStudentIds(user);

        SubModule subModule = subModuleRepository.findById(subModuleId)
                .orElseThrow(() -> new ResourceNotFoundException("Lesson not found"));
        Course course = extractVisibleEnrolledCourse(subModule);
        Long courseId = Objects.requireNonNull(course.getId());

        CourseEnrolment enrolment = resolveCourseEnrolment(ownIds, courseId).orElse(null);
        if (enrolment == null) {
            throw new AccessDeniedException("You are not enrolled in this course");
        }

        LocalDateTime now = LocalDateTime.now();
        LessonProgress progress = findOrCreateLessonProgress(primaryLearnerId, ownIds, courseId, subModuleId);
        progress.setLastAccessedAt(now);
        if (completed) {
            if (!progress.isCompleted() || progress.getCompletedAt() == null) {
                progress.setCompleted(true);
                progress.setCompletedAt(now);
            }
        } else {
            progress.setCompleted(false);
            progress.setCompletedAt(null);
        }
        lessonProgressRepository.saveAndFlush(progress);

        return recalculateAndPersistCourseProgress(enrolment, progress, ownIds, courseId, subModuleId, now);
    }

    private LessonCompletionDto recalculateAndPersistCourseProgress(
            @NonNull CourseEnrolment enrolment,
            @NonNull LessonProgress lessonProgress,
            @NonNull Set<String> ownIds,
            @NonNull Long courseId,
            @NonNull Long subModuleId,
            @Nullable LocalDateTime now) {
        LocalDateTime effectiveNow = now != null ? now : LocalDateTime.now();
        List<Long> singleCourse = new ArrayList<>(1);
        singleCourse.add(courseId);
        List<Object[]> courseLessons = subModuleRepository.findOrderedLessonTuplesByCourseIdIn(singleCourse);
        Set<Long> validSubModuleIds = new LinkedHashSet<>(courseLessons.size());
        for (Object[] tuple : courseLessons) {
            if (tuple != null && tuple.length >= 3 && tuple[2] != null) {
                validSubModuleIds.add(((Number) tuple[2]).longValue());
            }
        }

        Set<Long> completedSubModuleIds = new LinkedHashSet<>();
        for (LessonProgress lp : lessonProgressRepository.findByLearnerIdInAndCourseId(ownIds, courseId)) {
            if (lp.isCompleted() && lp.getSubModuleId() != null && validSubModuleIds.contains(lp.getSubModuleId())) {
                completedSubModuleIds.add(lp.getSubModuleId());
            }
        }

        int totalLessons = validSubModuleIds.size();
        int completedCount = completedSubModuleIds.size();
        int progressPercent = computeProgressPercent(completedCount, totalLessons);

        enrolment.setProgressPercent(progressPercent);
        enrolment.setLastAccessedAt(effectiveNow);
        enrolment.setLastSubModuleId(subModuleId);

        if (totalLessons > 0 && completedCount >= totalLessons) {
            enrolment.setStatus(CourseEnrolment.STATUS_COMPLETED);
            if (enrolment.getCompletedAt() == null) {
                enrolment.setCompletedAt(effectiveNow);
            }
        } else if (completedCount > 0) {
            enrolment.setStatus(CourseEnrolment.STATUS_IN_PROGRESS);
            enrolment.setCompletedAt(null);
        } else {
            enrolment.setStatus(CourseEnrolment.STATUS_NOT_STARTED);
            enrolment.setCompletedAt(null);
        }

        courseEnrolmentRepository.saveAndFlush(enrolment);
        updateStudentAggregateProgress(ownIds);

        return new LessonCompletionDto(
                courseId,
                subModuleId,
                lessonProgress.isCompleted(),
                lessonProgress.getCompletedAt(),
                lessonProgress.getLastAccessedAt(),
                totalLessons,
                completedCount,
                enrolment.getProgressPercent(),
                enrolment.getStatus(),
                enrolment.getCompletedAt()
        );
    }

    @NonNull
    private LessonCompletionDto buildCompletionResult(
            @NonNull CourseEnrolment enrolment,
            @NonNull LessonProgress progress,
            @NonNull Set<String> ownIds,
            @NonNull Long courseId) {
        List<Long> singleCourse = new ArrayList<>(1);
        singleCourse.add(courseId);
        List<Object[]> courseLessons = subModuleRepository.findOrderedLessonTuplesByCourseIdIn(singleCourse);
        Set<Long> validSubIds = new LinkedHashSet<>(courseLessons.size());
        for (Object[] tuple : courseLessons) {
            if (tuple != null && tuple.length >= 3 && tuple[2] != null) {
                validSubIds.add(((Number) tuple[2]).longValue());
            }
        }
        Set<Long> completedSubIds = new LinkedHashSet<>();
        for (LessonProgress lp : lessonProgressRepository.findByLearnerIdInAndCourseId(ownIds, courseId)) {
            if (lp.isCompleted() && lp.getSubModuleId() != null && validSubIds.contains(lp.getSubModuleId())) {
                completedSubIds.add(lp.getSubModuleId());
            }
        }
        int totalLessons = validSubIds.size();
        int completedCount = completedSubIds.size();
        int pct = computeProgressPercent(completedCount, totalLessons);
        return new LessonCompletionDto(
                courseId,
                progress.getSubModuleId(),
                progress.isCompleted(),
                progress.getCompletedAt(),
                progress.getLastAccessedAt(),
                totalLessons,
                completedCount,
                pct > 0 ? pct : enrolment.getProgressPercent(),
                enrolment.getStatus(),
                enrolment.getCompletedAt()
        );
    }

    @NonNull
    private List<StudentCourseProgressDto> buildEnrolledCourses(@NonNull Set<String> ownIds) {
        return buildEnrolledCourses(ownIds, null);
    }

    @NonNull
    private List<StudentCourseProgressDto> buildEnrolledCourses(
            @NonNull Set<String> ownIds,
            @Nullable CohortSnapshot cohortSnapshot) {
        if (ownIds.isEmpty()) {
            return new ArrayList<>(0);
        }
        List<CourseEnrolment> activeEnrolments = courseEnrolmentRepository.findByLearnerIdInAndActiveTrue(ownIds);
        if (activeEnrolments.isEmpty()) {
            return new ArrayList<>(0);
        }

        Map<Long, CourseEnrolment> enrolmentByCourse = new LinkedHashMap<>();
        for (CourseEnrolment ce : activeEnrolments) {
            if (ce.getCourseId() == null) {
                continue;
            }
            CourseEnrolment prev = enrolmentByCourse.get(ce.getCourseId());
            if (prev == null || ce.getProgressPercent() > prev.getProgressPercent()) {
                enrolmentByCourse.put(ce.getCourseId(), ce);
            }
        }

        Set<Long> courseIds = new LinkedHashSet<>(enrolmentByCourse.keySet());
        List<Course> courses = courseRepository.findAllWithCategoryByIdIn(courseIds);
        List<Course> visibleCourses = new ArrayList<>(courses.size());
        Set<Long> visibleCourseIds = new LinkedHashSet<>(courses.size());
        for (Course c : courses) {
            if (CurriculumVisibilityUtils.isCourseVisibleToCurrentUser(c) && c.getId() != null) {
                visibleCourses.add(c);
                visibleCourseIds.add(c.getId());
            }
        }
        if (visibleCourses.isEmpty()) {
            return new ArrayList<>(0);
        }

        Map<Long, List<LessonTuple>> lessonTuplesByCourse = new HashMap<>();
        Map<Long, Long> moduleBySubModule = new HashMap<>();
        for (Object[] row : subModuleRepository.findOrderedLessonTuplesByCourseIdIn(visibleCourseIds)) {
            if (row == null || row.length < 3 || row[0] == null || row[1] == null || row[2] == null) {
                continue;
            }
            Long cid = ((Number) row[0]).longValue();
            Long mid = ((Number) row[1]).longValue();
            Long smid = ((Number) row[2]).longValue();
            lessonTuplesByCourse.computeIfAbsent(cid, k -> new ArrayList<>()).add(new LessonTuple(mid, smid));
            moduleBySubModule.put(smid, mid);
        }

        Map<Long, Set<Long>> completedSubModulesByCourse = new HashMap<>();
        for (LessonProgress lp : lessonProgressRepository.findByLearnerIdIn(ownIds)) {
            if (lp.isCompleted() && lp.getCourseId() != null && lp.getSubModuleId() != null) {
                completedSubModulesByCourse
                        .computeIfAbsent(lp.getCourseId(), k -> new LinkedHashSet<>())
                        .add(lp.getSubModuleId());
            }
        }

        Set<Long> batchCourseSet = cohortSnapshot != null
                ? cohortSnapshot.batchCourseIds()
                : loadBatchCourseSet(ownIds);
        Map<Long, CourseTrainerResolution> trainerResolutionByCourse = cohortSnapshot != null
                ? resolveCourseTrainersFromSnapshot(cohortSnapshot)
                : resolveCourseTrainersForStudent(ownIds);
        List<StudentCourseProgressDto> result = new ArrayList<>(visibleCourses.size());

        for (Course course : visibleCourses) {
            Long cid = Objects.requireNonNull(course.getId());
            CourseEnrolment enrolment = enrolmentByCourse.get(cid);
            List<LessonTuple> tuples = lessonTuplesByCourse.getOrDefault(cid, List.of());

            Set<Long> validSubIds = new LinkedHashSet<>(tuples.size());
            for (LessonTuple tuple : tuples) {
                validSubIds.add(tuple.subModuleId());
            }

            Set<Long> rawCompleted = completedSubModulesByCourse.getOrDefault(cid, Set.of());
            int completedLessons = 0;
            for (Long sid : rawCompleted) {
                if (validSubIds.contains(sid)) {
                    completedLessons++;
                }
            }

            int totalLessons = validSubIds.size();
            int progressPercent = totalLessons > 0
                    ? computeProgressPercent(completedLessons, totalLessons)
                    : enrolment.getProgressPercent();

            Long resumeSubId = enrolment.getLastSubModuleId();
            if (resumeSubId == null || !validSubIds.contains(resumeSubId)) {
                resumeSubId = null;
                for (LessonTuple tuple : tuples) {
                    if (!rawCompleted.contains(tuple.subModuleId())) {
                        resumeSubId = tuple.subModuleId();
                        break;
                    }
                }
                if (resumeSubId == null && !tuples.isEmpty()) {
                    resumeSubId = tuples.get(0).subModuleId();
                }
            }
            Long resumeModuleId = resumeSubId != null ? moduleBySubModule.get(resumeSubId) : null;

            result.add(toCourseProgressDto(
                    course,
                    enrolment,
                    totalLessons,
                    completedLessons,
                    progressPercent,
                    resumeModuleId,
                    resumeSubId,
                    batchCourseSet.contains(cid),
                    trainerResolutionByCourse.get(cid)
            ));
        }

        return result;
    }

    private StudentCourseProgressDto toCourseProgressDto(
            Course course,
            CourseEnrolment enrolment,
            int totalLessons,
            int completedLessons,
            int progressPercent,
            Long resumeModuleId,
            Long resumeSubModuleId,
            boolean viaBatch,
            @Nullable CourseTrainerResolution trainerResolution) {
        String categoryName = course.getCategory() != null ? course.getCategory().getName() : "General";
        boolean isDirect = enrolment.isDirectAssigned();
        String source = isDirect && viaBatch ? "BOTH" : (isDirect ? "DIRECT" : "BATCH");

        String status = enrolment.getStatus();
        if (totalLessons > 0 && completedLessons >= totalLessons) {
            status = CourseEnrolment.STATUS_COMPLETED;
        } else if (completedLessons > 0 || (enrolment.getLastAccessedAt() != null
                && !CourseEnrolment.STATUS_COMPLETED.equalsIgnoreCase(status))) {
            if (CourseEnrolment.STATUS_NOT_STARTED.equalsIgnoreCase(status) && (completedLessons > 0 || enrolment.getLastAccessedAt() != null)) {
                status = CourseEnrolment.STATUS_IN_PROGRESS;
            }
        }

        return new StudentCourseProgressDto(
                course.getId(),
                course.getTitle(),
                course.getDescription(),
                course.getThumbnail(),
                categoryName,
                course.getDifficulty(),
                course.getDuration(),
                totalLessons,
                completedLessons,
                progressPercent,
                status,
                enrolment.getEnrolledAt(),
                enrolment.getCompletedAt(),
                enrolment.getLastAccessedAt(),
                enrolment.getLastSubModuleId(),
                resumeModuleId,
                resumeSubModuleId,
                isDirect,
                source,
                trainerResolution != null ? trainerResolution.trainerId() : null,
                trainerResolution != null ? trainerResolution.trainerName() : null,
                trainerResolution != null ? trainerResolution.trainerEmail() : null,
                trainerResolution != null && trainerResolution.conflict()
        );
    }

    private Course extractVisibleEnrolledCourse(SubModule subModule) {
        Module module = subModule.getModule();
        Course course = module != null ? module.getCourse() : null;
        if (course == null || course.getId() == null) {
            throw new ResourceNotFoundException("Lesson parent course not found");
        }
        if (!CurriculumVisibilityUtils.isCourseVisibleToCurrentUser(course)
                || !enrolmentService.canCurrentUserAccessCourse(course.getId())) {
            throw new AccessDeniedException("You are not enrolled in this course");
        }
        return course;
    }

    private Optional<CourseEnrolment> resolveCourseEnrolment(@NonNull Set<String> ownIds, @NonNull Long courseId) {
        for (CourseEnrolment ce : courseEnrolmentRepository.findByLearnerIdInAndActiveTrue(ownIds)) {
            if (Objects.equals(ce.getCourseId(), courseId)) {
                return Optional.of(ce);
            }
        }
        return Optional.empty();
    }

    @NonNull
    private LessonProgress findOrCreateLessonProgress(
            @NonNull String primaryLearnerId,
            @NonNull Set<String> ownIds,
            @NonNull Long courseId,
            @NonNull Long subModuleId) {
        for (String lid : ownIds) {
            if (lid == null || lid.isBlank()) {
                continue;
            }
            LessonProgress existing = lessonProgressRepository.findByLearnerIdAndSubModuleId(lid, subModuleId).orElse(null);
            if (existing != null) {
                return existing;
            }
        }
        return LessonProgress.builder()
                .learnerId(primaryLearnerId)
                .courseId(courseId)
                .subModuleId(subModuleId)
                .completed(false)
                .lastAccessedAt(LocalDateTime.now())
                .build();
    }

    private void updateStudentAggregateProgress(@NonNull Set<String> ownIds) {
        List<Student> students = studentRepository.findAllById(ownIds);
        if (students.isEmpty()) {
            return;
        }
        List<CourseEnrolment> active = courseEnrolmentRepository.findByLearnerIdInAndActiveTrue(ownIds);
        int sum = 0;
        for (CourseEnrolment ce : active) {
            sum += ce.getProgressPercent();
        }
        int avg = active.isEmpty() ? 0 : Math.round((float) sum / active.size());
        for (Student s : students) {
            s.setProgress(avg);
        }
        studentRepository.saveAll(students);
    }

    private Set<Long> loadBatchCourseSet(@NonNull Set<String> ownIds) {
        Set<Long> set = new LinkedHashSet<>();
        for (Object[] row : batchRepository.findBatchLearnerCoursePairsByStudentIdIn(ownIds)) {
            if (row != null && row.length >= 2 && row[1] != null) {
                set.add(((Number) row[1]).longValue());
            }
        }
        return set;
    }

    @NonNull
    private CohortSnapshot loadCohortSnapshot(@Nullable List<Batch> batches) {
        if (batches == null || batches.isEmpty()) {
            return new CohortSnapshot(new LinkedHashSet<>(), new LinkedHashSet<>(), new ArrayList<>(), new HashMap<>());
        }
        Set<String> batchIds = new LinkedHashSet<>(batches.size());
        for (Batch batch : batches) {
            if (batch != null && batch.getId() != null) {
                batchIds.add(batch.getId());
            }
        }
        if (batchIds.isEmpty()) {
            return new CohortSnapshot(new LinkedHashSet<>(), new LinkedHashSet<>(), new ArrayList<>(), new HashMap<>());
        }
        Set<Long> batchCourseIds = new LinkedHashSet<>();
        Set<String> validBatchCourseKeys = new LinkedHashSet<>();
        for (BatchCourse bc : batchCourseRepository.findByBatchIdIn(batchIds)) {
            if (bc.getBatchId() != null && bc.getCourseId() != null) {
                batchCourseIds.add(bc.getCourseId());
                validBatchCourseKeys.add(bc.getBatchId() + "::" + bc.getCourseId());
            }
        }
        List<TrainerAssignment> assignments = trainerAssignmentRepository.findByBatchIdInAndActiveTrue(batchIds);
        if (assignments.isEmpty()) {
            return new CohortSnapshot(batchCourseIds, validBatchCourseKeys, new ArrayList<>(), new HashMap<>());
        }
        Set<String> trainerIds = new LinkedHashSet<>();
        for (TrainerAssignment ta : assignments) {
            if (ta.getTrainerId() != null) {
                trainerIds.add(ta.getTrainerId());
            }
        }
        Map<String, Trainer> trainersById = new HashMap<>();
        if (!trainerIds.isEmpty()) {
            for (Trainer tr : trainerRepository.findAllById(trainerIds)) {
                if (tr != null && tr.getId() != null) {
                    trainersById.put(tr.getId(), tr);
                }
            }
        }
        return new CohortSnapshot(batchCourseIds, validBatchCourseKeys, assignments, trainersById);
    }

    @NonNull
    private Map<String, String> resolveBatchInstructorLabels(@NonNull CohortSnapshot snapshot) {
        if (snapshot.activeAssignments().isEmpty()) {
            return new HashMap<>(0);
        }
        Map<String, Set<String>> namesByBatch = new HashMap<>();
        for (TrainerAssignment ta : snapshot.activeAssignments()) {
            String bid = ta.getBatchId();
            String tid = ta.getTrainerId();
            if (bid == null || tid == null) {
                continue;
            }
            Trainer tr = snapshot.trainersById().get(tid);
            String name = tr != null && tr.getName() != null ? tr.getName() : tid;
            namesByBatch.computeIfAbsent(bid, k -> new LinkedHashSet<>()).add(name);
        }
        Map<String, String> labels = new HashMap<>();
        for (Map.Entry<String, Set<String>> entry : namesByBatch.entrySet()) {
            List<String> sortedNames = new ArrayList<>(entry.getValue());
            sortedNames.sort(String.CASE_INSENSITIVE_ORDER);
            labels.put(entry.getKey(), sortedNames.isEmpty() ? "Unassigned" : String.join(", ", sortedNames));
        }
        return labels;
    }

    @NonNull
    private Map<Long, CourseTrainerResolution> resolveCourseTrainersFromSnapshot(@NonNull CohortSnapshot snapshot) {
        if (snapshot.activeAssignments().isEmpty()) {
            return new HashMap<>(0);
        }
        Map<Long, Set<String>> trainerIdsByCourse = new HashMap<>();
        for (TrainerAssignment ta : snapshot.activeAssignments()) {
            String bid = ta.getBatchId();
            Long cid = ta.getCourseId();
            String tid = ta.getTrainerId();
            if (bid == null || cid == null || tid == null) {
                continue;
            }
            if (!snapshot.validBatchCourseKeys().contains(bid + "::" + cid)) {
                continue;
            }
            trainerIdsByCourse.computeIfAbsent(cid, k -> new LinkedHashSet<>()).add(tid);
        }
        Map<Long, CourseTrainerResolution> result = new HashMap<>();
        for (Map.Entry<Long, Set<String>> entry : trainerIdsByCourse.entrySet()) {
            Long cid = entry.getKey();
            Set<String> tids = entry.getValue();
            if (cid == null || tids == null || tids.isEmpty()) {
                continue;
            }
            if (tids.size() > 1) {
                result.put(cid, new CourseTrainerResolution(null, null, null, true));
            } else {
                String tid = tids.iterator().next();
                Trainer tr = tid != null ? snapshot.trainersById().get(tid) : null;
                String tName = tr != null && tr.getName() != null ? tr.getName() : tid;
                String tEmail = tr != null ? tr.getEmail() : null;
                result.put(cid, new CourseTrainerResolution(tid, tName, tEmail, false));
            }
        }
        return result;
    }

    @NonNull
    private Map<Long, CourseTrainerResolution> resolveCourseTrainersForStudent(@NonNull Set<String> ownIds) {
        if (ownIds.isEmpty()) {
            return new HashMap<>(0);
        }
        Set<String> batchIds = new LinkedHashSet<>();
        for (Object[] row : batchRepository.findBatchSummariesByStudentIdIn(ownIds)) {
            if (row != null && row.length >= 2 && row[1] != null) {
                batchIds.add(row[1].toString());
            }
        }
        if (batchIds.isEmpty()) {
            return new HashMap<>(0);
        }
        Set<String> validBatchCourseKeys = new LinkedHashSet<>();
        for (BatchCourse bc : batchCourseRepository.findByBatchIdIn(batchIds)) {
            if (bc.getBatchId() != null && bc.getCourseId() != null) {
                validBatchCourseKeys.add(bc.getBatchId() + "::" + bc.getCourseId());
            }
        }
        List<TrainerAssignment> assignments = trainerAssignmentRepository.findByBatchIdInAndActiveTrue(batchIds);
        if (assignments.isEmpty()) {
            return new HashMap<>(0);
        }
        Map<Long, Set<String>> trainerIdsByCourse = new HashMap<>();
        Set<String> allTrainerIds = new LinkedHashSet<>();
        for (TrainerAssignment ta : assignments) {
            String bid = ta.getBatchId();
            Long cid = ta.getCourseId();
            String tid = ta.getTrainerId();
            if (bid == null || cid == null || tid == null) {
                continue;
            }
            if (!validBatchCourseKeys.contains(bid + "::" + cid)) {
                continue;
            }
            trainerIdsByCourse.computeIfAbsent(cid, k -> new LinkedHashSet<>()).add(tid);
            allTrainerIds.add(tid);
        }
        if (allTrainerIds.isEmpty()) {
            return new HashMap<>(0);
        }
        Map<String, Trainer> trainerById = new HashMap<>();
        for (Trainer tr : trainerRepository.findAllById(allTrainerIds)) {
            if (tr != null && tr.getId() != null) {
                trainerById.put(tr.getId(), tr);
            }
        }
        Map<Long, CourseTrainerResolution> result = new HashMap<>();
        for (Map.Entry<Long, Set<String>> entry : trainerIdsByCourse.entrySet()) {
            Long cid = entry.getKey();
            Set<String> tids = entry.getValue();
            if (cid == null || tids == null || tids.isEmpty()) {
                continue;
            }
            if (tids.size() > 1) {
                result.put(cid, new CourseTrainerResolution(null, null, null, true));
            } else {
                String tid = tids.iterator().next();
                Trainer tr = tid != null ? trainerById.get(tid) : null;
                String tName = tr != null && tr.getName() != null ? tr.getName() : tid;
                String tEmail = tr != null ? tr.getEmail() : null;
                result.put(cid, new CourseTrainerResolution(tid, tName, tEmail, false));
            }
        }
        return result;
    }

    private record CohortSnapshot(
            @NonNull Set<Long> batchCourseIds,
            @NonNull Set<String> validBatchCourseKeys,
            @NonNull List<TrainerAssignment> activeAssignments,
            @NonNull Map<String, Trainer> trainersById
    ) {}

    private record CourseTrainerResolution(
            @Nullable String trainerId,
            @Nullable String trainerName,
            @Nullable String trainerEmail,
            boolean conflict
    ) {}

    private int countPendingAssignments(@NonNull String studentId) {
        AssignmentService svc = assignmentServiceProvider.getIfAvailable();
        if (svc == null) {
            return 0;
        }
        int count = 0;
        for (Assignment a : svc.getAssignmentsForStudent(studentId)) {
            String ds = a.getDisplayStatus();
            if ("Pending".equalsIgnoreCase(ds)
                    || "Needs Revision".equalsIgnoreCase(ds)
                    || "Rejected".equalsIgnoreCase(ds)
                    || "Overdue".equalsIgnoreCase(ds)) {
                count++;
            }
        }
        return count;
    }

    private int countAvailableQuizzes(@NonNull String studentId) {
        QuizService svc = quizServiceProvider.getIfAvailable();
        if (svc == null) {
            return 0;
        }
        int count = 0;
        for (Quiz q : svc.getQuizzesForStudent(studentId)) {
            if ("Pending".equalsIgnoreCase(q.getAttemptStatus())) {
                count++;
            }
        }
        return count;
    }

    private int countUpcomingEvents() {
        EventRepository eventRepo = eventRepositoryProvider != null ? eventRepositoryProvider.getIfAvailable() : null;
        if (eventRepo != null) {
            long count = eventRepo.countUpcomingOrOngoingEvents(LocalDateTime.now());
            return (int) Math.min(Integer.MAX_VALUE, count);
        }
        EventService svc = eventServiceProvider.getIfAvailable();
        if (svc == null) {
            return 0;
        }
        Page<Event> page = svc.getEventsPaginated(PageRequest.of(0, 50));
        LocalDateTime now = LocalDateTime.now();
        int count = 0;
        for (Event event : page.getContent()) {
            if (event.getTimelineEnd() == null || !event.getTimelineEnd().isBefore(now)) {
                count++;
            }
        }
        return count;
    }

    private static int computeProgressPercent(int completedLessons, int totalLessons) {
        if (totalLessons <= 0 || completedLessons <= 0) {
            return 0;
        }
        if (completedLessons >= totalLessons) {
            return 100;
        }
        return Math.round((completedLessons * 100.0f) / totalLessons);
    }

    @NonNull
    private LmsUserDetails requireAuthenticatedStudent() {
        LmsUserDetails user = AuthContextUtils.getCurrentUser().orElse(null);
        if (user == null) {
            throw new AccessDeniedException("Authentication required");
        }
        if (!AuthContextUtils.isStudent()) {
            throw new AccessDeniedException("Only learners can access student workspace endpoints");
        }
        return user;
    }

    private record LessonTuple(Long moduleId, Long subModuleId) {}
}
