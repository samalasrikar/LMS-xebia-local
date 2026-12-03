package com.lms.backend.learning.content;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.lms.backend.enrolment.EnrolmentService;
import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.learning.CurriculumVisibilityUtils;
import com.lms.backend.learning.content.dto.ContentRequest;
import com.lms.backend.learning.content.dto.ContentResponse;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.learning.module.Module;
import com.lms.backend.learning.submodule.SubModule;
import com.lms.backend.learning.submodule.SubModuleRepository;
import com.lms.backend.security.AuthContextUtils;

@Service
@Transactional(readOnly = true)
public class ContentService {

    private static final Logger log = LoggerFactory.getLogger(ContentService.class);

    private final ContentRepository repository;
    private final SubModuleRepository subModuleRepository;
    private final ContentMapper mapper;
    private final ObjectProvider<CourseRepository> courseRepositoryProvider;
    private ObjectProvider<EnrolmentService> enrolmentServiceProvider;

    @Autowired(required = false)
    public void setEnrolmentServiceProvider(ObjectProvider<EnrolmentService> enrolmentServiceProvider) {
        this.enrolmentServiceProvider = enrolmentServiceProvider;
    }

    public ContentService(
            ContentRepository repository,
            SubModuleRepository subModuleRepository,
            ContentMapper mapper) {
        this(repository, subModuleRepository, mapper, null);
    }

    @Autowired
    public ContentService(
            ContentRepository repository,
            SubModuleRepository subModuleRepository,
            ContentMapper mapper,
            ObjectProvider<CourseRepository> courseRepositoryProvider) {

        this.repository = repository;
        this.subModuleRepository = subModuleRepository;
        this.mapper = mapper;
        this.courseRepositoryProvider = courseRepositoryProvider;
    }

    public List<ContentResponse> getAllContents() {
        EnrolmentService enrolmentService = enrolmentServiceProvider != null
                ? enrolmentServiceProvider.getIfAvailable()
                : null;
        Optional<Set<Long>> restrictedIds = enrolmentService != null
                ? enrolmentService.resolveRestrictedCourseIdsForCurrentUser()
                : Optional.empty();

        return repository.findAll()
                .stream()
                .filter(this::isVisibleToCurrentUser)
                .filter(content -> {
                    if (restrictedIds.isEmpty()) return true;
                    Long cid = resolveCourseId(content.getSubModule());
                    return cid != null && restrictedIds.get().contains(cid);
                })
                .map(mapper::toResponse)
                .collect(Collectors.toList());
    }

    public List<ContentResponse> getContentsBySubModuleId(Long subModuleId) {
        EnrolmentService enrolmentService = enrolmentServiceProvider != null
                ? enrolmentServiceProvider.getIfAvailable()
                : null;
        if (enrolmentService != null && subModuleId != null) {
            SubModule sub = subModuleRepository.findById(subModuleId).orElse(null);
            if (sub != null) {
                enrolmentService.verifyCurrentUserCanAccessCourse(resolveCourseId(sub));
            }
        }
        return repository.findBySubModule_IdOrderByIdAsc(subModuleId)
                .stream()
                .filter(this::isVisibleToCurrentUser)
                .map(mapper::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public ContentResponse createContent(ContentRequest request) {
        AuthContextUtils.requireCourseContentEditIfAuthenticated();

        SubModule subModule = subModuleRepository.findById(Objects.requireNonNull(request.getSubModuleId()))
                .orElseThrow(() -> new ResourceNotFoundException("SubModule not found"));
        verifyTrainerCanEditCourseContent(resolveCourseId(subModule));

        log.info("Creating content '{}' (type={}) for submodule {}", request.getTitle(), request.getBlockType(), request.getSubModuleId());

        Content entity = mapper.toEntity(request, subModule);
        Content saved = repository.save(Objects.requireNonNull(entity));
        touchCourse(resolveCourseId(subModule));

        return mapper.toResponse(saved);
    }

    @Transactional
    public ContentResponse updateContent(
            @NonNull Long id,
            ContentRequest request) {
        AuthContextUtils.requireCourseContentEditIfAuthenticated();

        Content existing = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Content not found"));
        Long previousCourseId = resolveCourseId(existing.getSubModule());
        verifyTrainerCanEditCourseContent(previousCourseId);

        SubModule subModule = subModuleRepository.findById(Objects.requireNonNull(request.getSubModuleId()))
                .orElseThrow(() -> new ResourceNotFoundException("SubModule not found"));
        verifyTrainerCanEditCourseContent(resolveCourseId(subModule));

        mapper.updateEntity(existing, request, subModule);

        Content updated = repository.save(Objects.requireNonNull(existing));
        touchCourse(previousCourseId);
        Long newCourseId = resolveCourseId(subModule);
        if (!Objects.equals(previousCourseId, newCourseId)) {
            touchCourse(newCourseId);
        }
        return mapper.toResponse(updated);
    }

    @Transactional
    public void deleteContent(@NonNull Long id) {
        AuthContextUtils.requireCourseContentEditIfAuthenticated();
        Content existing = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Content not found"));
        Long courseId = resolveCourseId(existing.getSubModule());
        verifyTrainerCanEditCourseContent(courseId);
        repository.delete(existing);
        touchCourse(courseId);
    }

    private Long resolveCourseId(SubModule subModule) {
        Module module = subModule != null ? subModule.getModule() : null;
        return module != null && module.getCourse() != null ? module.getCourse().getId() : null;
    }

    private void verifyTrainerCanEditCourseContent(Long courseId) {
        if (!AuthContextUtils.isTrainer()) {
            return;
        }
        EnrolmentService enrolmentService = enrolmentServiceProvider != null
                ? enrolmentServiceProvider.getIfAvailable()
                : null;
        if (enrolmentService != null) {
            enrolmentService.verifyCurrentUserCanAccessCourse(courseId);
        }
    }

    private void touchCourse(Long courseId) {
        CourseRepository courseRepository = courseRepositoryProvider != null
                ? courseRepositoryProvider.getIfAvailable()
                : null;
        if (courseRepository != null && courseId != null) {
            courseRepository.touchUpdatedAt(courseId, LocalDateTime.now());
        }
    }

    private boolean isVisibleToCurrentUser(Content content) {
        SubModule subModule = content.getSubModule();
        Module module = subModule != null ? subModule.getModule() : null;
        return CurriculumVisibilityUtils.isCourseVisibleToCurrentUser(module != null ? module.getCourse() : null);
    }
}
