package com.lms.backend.learning.course;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.lang.NonNull;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import com.lms.backend.batch.BatchRepository;
import com.lms.backend.enrolment.CourseEnrolmentRepository;
import com.lms.backend.enrolment.EnrolmentService;
import com.lms.backend.exception.ResourceAlreadyExistsException;
import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.learning.CurriculumAccessGuard;
import com.lms.backend.learning.CurriculumVisibilityUtils;
import com.lms.backend.learning.category.Category;
import com.lms.backend.learning.category.CategoryRepository;
import com.lms.backend.learning.content.Content;
import com.lms.backend.learning.content.ContentRepository;
import com.lms.backend.learning.course.dto.CourseRequest;
import com.lms.backend.learning.course.dto.CourseResponse;
import com.lms.backend.learning.module.Module;
import com.lms.backend.learning.module.ModuleRepository;
import com.lms.backend.learning.submodule.SubModule;
import com.lms.backend.learning.submodule.SubModuleRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.student.StudentRepository;

import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class CourseService {

    private static final Logger log = LoggerFactory.getLogger(CourseService.class);

    private final CourseRepository repository;
    private final CategoryRepository categoryRepository;
    private final CourseMapper mapper;
    private final ObjectProvider<ModuleRepository> moduleRepositoryProvider;
    private final ObjectProvider<SubModuleRepository> subModuleRepositoryProvider;
    private final ObjectProvider<ContentRepository> contentRepositoryProvider;
    private final ObjectProvider<BatchRepository> batchRepositoryProvider;
    private final ObjectProvider<StudentRepository> studentRepositoryProvider;
    private ObjectProvider<CourseEnrolmentRepository> courseEnrolmentRepositoryProvider;
    private ObjectProvider<EnrolmentService> enrolmentServiceProvider;
    private ObjectProvider<com.lms.backend.trainer.TrainerAssignmentService> trainerAssignmentServiceProvider;
    private ObjectProvider<CurriculumAccessGuard> curriculumAccessGuardProvider;

    @Autowired(required = false)
    public void setCurriculumAccessGuardProvider(ObjectProvider<CurriculumAccessGuard> curriculumAccessGuardProvider) {
        this.curriculumAccessGuardProvider = curriculumAccessGuardProvider;
    }

    @Autowired(required = false)
    public void setTrainerAssignmentServiceProvider(
            ObjectProvider<com.lms.backend.trainer.TrainerAssignmentService> trainerAssignmentServiceProvider) {
        this.trainerAssignmentServiceProvider = trainerAssignmentServiceProvider;
    }

    @Autowired(required = false)
    public void setCourseEnrolmentRepositoryProvider(
            ObjectProvider<CourseEnrolmentRepository> courseEnrolmentRepositoryProvider) {
        this.courseEnrolmentRepositoryProvider = courseEnrolmentRepositoryProvider;
    }

    @Autowired(required = false)
    public void setEnrolmentServiceProvider(ObjectProvider<EnrolmentService> enrolmentServiceProvider) {
        this.enrolmentServiceProvider = enrolmentServiceProvider;
    }

    public CourseService(
            CourseRepository repository,
            CategoryRepository categoryRepository,
            CourseMapper mapper) {
        this(repository, categoryRepository, mapper, null, null, null, null, null);
    }

    public CourseService(
            CourseRepository repository,
            CategoryRepository categoryRepository,
            CourseMapper mapper,
            ObjectProvider<ModuleRepository> moduleRepositoryProvider,
            ObjectProvider<BatchRepository> batchRepositoryProvider,
            ObjectProvider<StudentRepository> studentRepositoryProvider) {
        this(repository, categoryRepository, mapper, moduleRepositoryProvider,
                null, null, batchRepositoryProvider, studentRepositoryProvider);
    }

    @Autowired
    public CourseService(
            CourseRepository repository,
            CategoryRepository categoryRepository,
            CourseMapper mapper,
            ObjectProvider<ModuleRepository> moduleRepositoryProvider,
            ObjectProvider<SubModuleRepository> subModuleRepositoryProvider,
            ObjectProvider<ContentRepository> contentRepositoryProvider,
            ObjectProvider<BatchRepository> batchRepositoryProvider,
            ObjectProvider<StudentRepository> studentRepositoryProvider) {

        this.repository = repository;
        this.categoryRepository = categoryRepository;
        this.mapper = mapper;
        this.moduleRepositoryProvider = moduleRepositoryProvider;
        this.subModuleRepositoryProvider = subModuleRepositoryProvider;
        this.contentRepositoryProvider = contentRepositoryProvider;
        this.batchRepositoryProvider = batchRepositoryProvider;
        this.studentRepositoryProvider = studentRepositoryProvider;
    }

    public List<CourseResponse> getAllCourses() {
        EnrolmentService enrolmentService = enrolmentServiceProvider != null
                ? enrolmentServiceProvider.getIfAvailable()
                : null;
        Optional<Set<Long>> restrictedIds = enrolmentService != null
                ? enrolmentService.resolveRestrictedCourseIdsForCurrentUser()
                : Optional.empty();

        List<Course> visibleCourses = repository.findAllWithCategory()
                .stream()
                .filter(CurriculumVisibilityUtils::isCourseVisibleToCurrentUser)
                .filter(course -> restrictedIds.isEmpty()
                        || (course.getId() != null && restrictedIds.get().contains(course.getId())))
                .collect(Collectors.toList());
        return toEnrichedResponses(visibleCourses);
    }

    public CourseResponse getCourseById(@NonNull Long id) {

        Course course = repository.findById(id)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Course not found"));
        if (!CurriculumVisibilityUtils.isCourseVisibleToCurrentUser(course)) {
            throw new AccessDeniedException("This course is not available");
        }
        EnrolmentService enrolmentService = enrolmentServiceProvider != null
                ? enrolmentServiceProvider.getIfAvailable()
                : null;
        if (enrolmentService != null) {
            enrolmentService.verifyCurrentUserCanAccessCourse(course.getId());
        }
        return toEnrichedResponse(course);
    }

    @Transactional
    public CourseResponse createCourse(CourseRequest request) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");

        if (repository.existsByTitle(request.getTitle())) {
            throw new ResourceAlreadyExistsException("Course already exists");
        }

        Category category = categoryRepository.findById(Objects.requireNonNull(request.getCategoryId()))
                .orElseThrow(() ->
                        new ResourceNotFoundException("Category not found"));

        log.info("Creating course {}", request.getTitle());

        Course entity = mapper.toEntity(request, category);
        Course saved = repository.save(Objects.requireNonNull(entity));

        return toEnrichedResponse(saved);
    }

    @Transactional
    public CourseResponse updateCourse(
            @NonNull Long id,
            CourseRequest request) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");

        Course existing = repository.findById(id)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Course not found"));

        CurriculumAccessGuard guard = curriculumAccessGuardProvider != null
                ? curriculumAccessGuardProvider.getIfAvailable()
                : null;
        if (guard != null) {
            guard.validateExpectedVersion(existing.getVersion(), request.getVersion(), "course");
        }

        Category category = categoryRepository.findById(Objects.requireNonNull(request.getCategoryId()))
                .orElseThrow(() ->
                        new ResourceNotFoundException("Category not found"));

        mapper.updateEntity(existing, request, category);
        existing.setUpdatedAt(LocalDateTime.now());

        Course updated = repository.save(Objects.requireNonNull(existing));

        return toEnrichedResponse(updated);
    }

    @Transactional
    public CourseResponse updateCourseFlags(
            @NonNull Long id,
            Boolean active,
            Boolean featured) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");

        Course existing = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Course not found"));

        if (active != null) {
            existing.setActive(active);
        }
        if (featured != null) {
            existing.setFeatured(featured);
        }
        existing.setUpdatedAt(LocalDateTime.now());

        Course updated = repository.save(existing);
        return toEnrichedResponse(updated);
    }

    @Transactional
    public CourseResponse duplicateCourse(@NonNull Long id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");

        Course source = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Course not found"));

        String copyTitle = buildUniqueCopyTitle(source.getTitle());
        String copySlug = buildCopySlug(source.getSlug(), copyTitle);

        Course copy = new Course();
        copy.setTitle(copyTitle);
        copy.setDescription(source.getDescription());
        copy.setThumbnail(source.getThumbnail());
        copy.setCurriculum(source.getCurriculum());
        copy.setDifficulty(source.getDifficulty());
        copy.setDuration(source.getDuration());
        copy.setCategory(source.getCategory());
        copy.setStatus("Draft");
        copy.setActive(source.isActive());
        copy.setFeatured(false);
        copy.setSlug(copySlug);
        copy.setLanguage(source.getLanguage());
        copy.setTargetAudience(source.getTargetAudience());
        copy.setHasCertificate(source.isHasCertificate());
        copy.setCurrency(source.getCurrency());
        copy.setPrice(source.getPrice());
        copy.setCourseCode(source.getCourseCode());
        copy.setTeaserVideoUrl(source.getTeaserVideoUrl());
        copy.setPrerequisites(source.getPrerequisites());
        copy.setTakeaways(source.getTakeaways() != null ? new ArrayList<>(source.getTakeaways()) : new ArrayList<>());

        Course savedCopy = repository.save(copy);
        copyCourseCurriculum(id, savedCopy);

        return toEnrichedResponse(savedCopy);
    }

    @Transactional
    public void deleteCourse(@NonNull Long id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        if (trainerAssignmentServiceProvider != null) {
            com.lms.backend.trainer.TrainerAssignmentService tas = trainerAssignmentServiceProvider.getIfAvailable();
            if (tas != null) {
                tas.deleteAllForCourse(id);
            }
        }
        repository.deleteById(id);
    }

    public List<CourseResponse> toEnrichedResponses(List<Course> courses) {
        if (courses == null || courses.isEmpty()) {
            return Collections.emptyList();
        }

        Set<Long> courseIds = new LinkedHashSet<>();
        Set<String> normalizedTitles = new LinkedHashSet<>();
        Map<Long, String> courseTitleById = new HashMap<>();
        for (Course course : courses) {
            if (course == null) {
                continue;
            }
            if (course.getId() != null) {
                courseIds.add(course.getId());
                if (course.getTitle() != null) {
                    courseTitleById.put(course.getId(), course.getTitle());
                }
            }
            String normalizedTitle = normalizeCourseTitle(course.getTitle());
            if (!normalizedTitle.isEmpty()) {
                normalizedTitles.add(normalizedTitle);
            }
        }

        Map<Long, Integer> moduleCountByCourseId = fetchModuleCountsByCourseId(courseIds);
        Map<String, Integer> learnerCountByNormalizedTitle =
                fetchLearnerCountsByNormalizedTitle(normalizedTitles);
        CurriculumAccessGuard guard = curriculumAccessGuardProvider != null
                ? curriculumAccessGuardProvider.getIfAvailable()
                : null;
        Map<Long, CurriculumAccessGuard.CourseSharingStats> sharingStatsByCourseId = guard != null
                ? guard.resolveCourseSharingStats(courseIds, courseTitleById)
                : Collections.emptyMap();

        return courses.stream()
                .map(course -> {
                    if (course == null) {
                        return null;
                    }
                    Long cid = course.getId();
                    int modulesCount = cid != null
                            ? moduleCountByCourseId.getOrDefault(cid, 0)
                            : 0;
                    String titleKey = normalizeCourseTitle(course.getTitle());
                    int learners = !titleKey.isEmpty()
                            ? learnerCountByNormalizedTitle.getOrDefault(titleKey, 0)
                            : 0;
                    CourseResponse response = mapper.toResponse(course, learners, modulesCount);
                    if (response != null && cid != null) {
                        CurriculumAccessGuard.CourseSharingStats stats =
                                sharingStatsByCourseId.getOrDefault(cid, CurriculumAccessGuard.CourseSharingStats.EMPTY);
                        response.setSharedBatchNames(stats.batchNames());
                        response.setSharedBatchCount(stats.batchNames().size());
                        response.setSharedTrainerCount(stats.sharedTrainerCount());
                    }
                    return response;
                })
                .collect(Collectors.toList());
    }

    private CourseResponse toEnrichedResponse(Course course) {
        if (course == null) {
            return null;
        }
        return toEnrichedResponses(List.of(course)).get(0);
    }

    private Map<Long, Integer> fetchModuleCountsByCourseId(Collection<Long> courseIds) {
        ModuleRepository moduleRepository = moduleRepositoryProvider != null
                ? moduleRepositoryProvider.getIfAvailable()
                : null;
        if (moduleRepository == null || courseIds.isEmpty()) {
            return Collections.emptyMap();
        }

        Map<Long, Integer> counts = new HashMap<>();
        for (Object[] row : moduleRepository.countModulesByCourseIds(courseIds)) {
            if (row[0] instanceof Number courseIdNum && row[1] instanceof Number countNum) {
                counts.put(courseIdNum.longValue(), countNum.intValue());
            }
        }
        return counts;
    }

    private Map<String, Integer> fetchLearnerCountsByNormalizedTitle(
            Collection<String> normalizedTitles) {
        if (normalizedTitles.isEmpty()) {
            return Collections.emptyMap();
        }

        Map<String, Set<String>> uniqueStudentIdsByTitle = new HashMap<>();

        BatchRepository batchRepository = batchRepositoryProvider != null
                ? batchRepositoryProvider.getIfAvailable()
                : null;
        if (batchRepository != null) {
            addLearnerRows(
                    uniqueStudentIdsByTitle,
                    batchRepository.findEnrolledStudentIdsByNormalizedCourseIn(normalizedTitles));
        }

        StudentRepository studentRepository = studentRepositoryProvider != null
                ? studentRepositoryProvider.getIfAvailable()
                : null;
        if (studentRepository != null) {
            addLearnerRows(
                    uniqueStudentIdsByTitle,
                    studentRepository.findStudentIdsByNormalizedCourseIn(normalizedTitles));
        }

        CourseEnrolmentRepository courseEnrolmentRepository = courseEnrolmentRepositoryProvider != null
                ? courseEnrolmentRepositoryProvider.getIfAvailable()
                : null;
        if (courseEnrolmentRepository != null) {
            addLearnerRows(
                    uniqueStudentIdsByTitle,
                    courseEnrolmentRepository.findActiveLearnerIdsByNormalizedCourseTitleIn(normalizedTitles));
        }

        Map<String, Integer> counts = new HashMap<>(uniqueStudentIdsByTitle.size());
        for (Map.Entry<String, Set<String>> entry : uniqueStudentIdsByTitle.entrySet()) {
            counts.put(entry.getKey(), entry.getValue().size());
        }
        return counts;
    }

    private void addLearnerRows(
            Map<String, Set<String>> uniqueStudentIdsByTitle,
            List<Object[]> rows) {
        for (Object[] row : rows) {
            String courseKey = row[0] != null ? row[0].toString().trim() : "";
            String studentId = row[1] != null ? row[1].toString().trim() : "";
            if (!courseKey.isEmpty() && !studentId.isEmpty()) {
                uniqueStudentIdsByTitle
                        .computeIfAbsent(courseKey, k -> new LinkedHashSet<>())
                        .add(studentId);
            }
        }
    }

    private String normalizeCourseTitle(String title) {
        return title == null ? "" : title.trim().toLowerCase(Locale.ROOT);
    }

    private String buildUniqueCopyTitle(String baseTitle) {
        String cleanBase = baseTitle != null ? baseTitle.trim() : "Untitled Course";
        String candidate = trimToMax(cleanBase, 240) + " (Copy)";
        int counter = 2;
        while (repository.existsByTitle(candidate)) {
            String suffix = " (Copy " + counter++ + ")";
            candidate = trimToMax(cleanBase, 250 - suffix.length()) + suffix;
        }
        return candidate;
    }

    private String buildCopySlug(String sourceSlug, String copyTitle) {
        String base = (sourceSlug != null && !sourceSlug.isBlank())
                ? sourceSlug.trim()
                : copyTitle.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9\\s-]", "").trim().replaceAll("\\s+", "-");
        return trimToMax(base + "-copy", 200);
    }

    private String trimToMax(String value, int maxLength) {
        if (value == null || value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength).trim();
    }

    private void copyCourseCurriculum(Long sourceCourseId, Course savedCopy) {
        ModuleRepository moduleRepository = moduleRepositoryProvider != null
                ? moduleRepositoryProvider.getIfAvailable()
                : null;
        if (moduleRepository == null) {
            return;
        }

        List<Module> sourceModules = moduleRepository.findByCourse_IdOrderBySortOrderAsc(sourceCourseId);
        if (sourceModules.isEmpty()) {
            return;
        }

        SubModuleRepository subModuleRepository = subModuleRepositoryProvider != null
                ? subModuleRepositoryProvider.getIfAvailable()
                : null;
        ContentRepository contentRepository = contentRepositoryProvider != null
                ? contentRepositoryProvider.getIfAvailable()
                : null;

        List<Long> sourceModuleIds = new ArrayList<>(sourceModules.size());
        for (Module srcMod : sourceModules) {
            Long modId = srcMod != null ? srcMod.getId() : null;
            if (modId != null) {
                sourceModuleIds.add(modId);
            }
        }
        Map<Long, List<SubModule>> subModulesByModuleId = new HashMap<>();
        List<Long> sourceSubModuleIds = new ArrayList<>();
        if (subModuleRepository != null && !sourceModuleIds.isEmpty()) {
            for (SubModule subModule : subModuleRepository.findByModule_IdInOrderBySortOrderAsc(sourceModuleIds)) {
                Long parentModuleId = subModule.getModule() != null ? subModule.getModule().getId() : null;
                if (parentModuleId != null) {
                    subModulesByModuleId.computeIfAbsent(parentModuleId, k -> new ArrayList<>()).add(subModule);
                }
                if (subModule.getId() != null) {
                    sourceSubModuleIds.add(subModule.getId());
                }
            }
        }

        Map<Long, List<Content>> contentsBySubModuleId = new HashMap<>();
        if (contentRepository != null && !sourceSubModuleIds.isEmpty()) {
            for (Content content : contentRepository.findBySubModule_IdInOrderBySortOrderAscIdAsc(sourceSubModuleIds)) {
                Long parentSubId = content.getSubModule() != null ? content.getSubModule().getId() : null;
                if (parentSubId != null) {
                    contentsBySubModuleId.computeIfAbsent(parentSubId, k -> new ArrayList<>()).add(content);
                }
            }
        }

        List<Content> clonedContents = new ArrayList<>();
        for (Module srcMod : sourceModules) {
            Module clonedMod = new Module();
            clonedMod.setTitle(srcMod.getTitle());
            clonedMod.setDescription(srcMod.getDescription());
            clonedMod.setSortOrder(srcMod.getSortOrder() != null ? srcMod.getSortOrder() : 0);
            clonedMod.setCourse(savedCopy);
            Module savedMod = moduleRepository.save(clonedMod);

            List<SubModule> childSubModules = subModulesByModuleId.getOrDefault(srcMod.getId(), Collections.emptyList());
            for (SubModule srcSub : childSubModules) {
                SubModule clonedSub = new SubModule();
                clonedSub.setTitle(srcSub.getTitle());
                clonedSub.setDescription(srcSub.getDescription());
                clonedSub.setSortOrder(srcSub.getSortOrder() != null ? srcSub.getSortOrder() : 0);
                clonedSub.setModule(savedMod);
                SubModule savedSub = Objects.requireNonNull(subModuleRepository).save(clonedSub);

                List<Content> childContents = contentsBySubModuleId.getOrDefault(srcSub.getId(), Collections.emptyList());
                for (Content srcContent : childContents) {
                    Content clonedContent = new Content();
                    clonedContent.setTitle(srcContent.getTitle());
                    clonedContent.setContent(srcContent.getContent());
                    clonedContent.setVideoUrl(srcContent.getVideoUrl());
                    clonedContent.setPdfUrl(srcContent.getPdfUrl());
                    clonedContent.setBlockType(srcContent.getBlockType());
                    clonedContent.setImageUrl(srcContent.getImageUrl());
                    clonedContent.setSubModule(savedSub);
                    clonedContents.add(clonedContent);
                }
            }
        }
        if (contentRepository != null && !clonedContents.isEmpty()) {
            contentRepository.saveAll(clonedContents);
        }
    }
}