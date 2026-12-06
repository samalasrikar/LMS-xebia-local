package com.lms.backend.learning.module;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.lms.backend.enrolment.EnrolmentService;
import com.lms.backend.exception.ResourceAlreadyExistsException;
import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.learning.CurriculumAccessGuard;
import com.lms.backend.learning.CurriculumVisibilityUtils;
import com.lms.backend.learning.course.Course;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.learning.module.dto.ModuleRequest;
import com.lms.backend.learning.module.dto.ModuleResponse;
import com.lms.backend.security.AuthContextUtils;

@Service
@Transactional(readOnly = true)
public class ModuleService {

    private static final Logger log = LoggerFactory.getLogger(ModuleService.class);

    private final ModuleRepository repository;
    private final CourseRepository courseRepository;
    private final ModuleMapper mapper;
    private ObjectProvider<EnrolmentService> enrolmentServiceProvider;
    private ObjectProvider<CurriculumAccessGuard> curriculumAccessGuardProvider;

    @Autowired(required = false)
    public void setEnrolmentServiceProvider(ObjectProvider<EnrolmentService> enrolmentServiceProvider) {
        this.enrolmentServiceProvider = enrolmentServiceProvider;
    }

    @Autowired(required = false)
    public void setCurriculumAccessGuardProvider(ObjectProvider<CurriculumAccessGuard> curriculumAccessGuardProvider) {
        this.curriculumAccessGuardProvider = curriculumAccessGuardProvider;
    }

    public ModuleService(
            ModuleRepository repository,
            CourseRepository courseRepository,
            ModuleMapper mapper) {

        this.repository = repository;
        this.courseRepository = courseRepository;
        this.mapper = mapper;
    }

    public List<ModuleResponse> getAllModules() {
        EnrolmentService enrolmentService = enrolmentServiceProvider != null
                ? enrolmentServiceProvider.getIfAvailable()
                : null;
        Optional<Set<Long>> restrictedIds = enrolmentService != null
                ? enrolmentService.resolveRestrictedCourseIdsForCurrentUser()
                : Optional.empty();

        return repository.findAllWithCourse()
                .stream()
                .filter(module -> CurriculumVisibilityUtils.isCourseVisibleToCurrentUser(module.getCourse()))
                .filter(module -> restrictedIds.isEmpty()
                        || (module.getCourse() != null && restrictedIds.get().contains(module.getCourse().getId())))
                .map(mapper::toResponse)
                .collect(Collectors.toList());
    }

    public List<ModuleResponse> getModulesByCourseId(Long courseId) {
        EnrolmentService enrolmentService = enrolmentServiceProvider != null
                ? enrolmentServiceProvider.getIfAvailable()
                : null;
        if (enrolmentService != null && courseId != null) {
            enrolmentService.verifyCurrentUserCanAccessCourse(courseId);
        }
        return repository.findByCourse_IdOrderBySortOrderAsc(courseId)
                .stream()
                .filter(module -> CurriculumVisibilityUtils.isCourseVisibleToCurrentUser(module.getCourse()))
                .map(mapper::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public ModuleResponse createModule(ModuleRequest request) {
        AuthContextUtils.requireCourseContentEditIfAuthenticated();
        verifyTrainerCanEditCourseContent(request.getCourseId());

        if (repository.existsByTitleAndCourse_Id(request.getTitle(), request.getCourseId())) {
            throw new ResourceAlreadyExistsException("Module with this title already exists in this course");
        }

        Course course = courseRepository.findById(Objects.requireNonNull(request.getCourseId()))
                .orElseThrow(() -> new ResourceNotFoundException("Course not found"));

        log.info("Creating module {}", request.getTitle());

        Module entity = mapper.toEntity(request, course);
        Module saved = repository.save(Objects.requireNonNull(entity));
        touchCourse(course.getId());

        return mapper.toResponse(saved);
    }

    @Transactional
    public ModuleResponse updateModule(
            @NonNull Long id,
            ModuleRequest request) {
        AuthContextUtils.requireCourseContentEditIfAuthenticated();

        Module existing = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Module not found"));
        Long previousCourseId = existing.getCourse() != null ? existing.getCourse().getId() : null;
        verifyTrainerCanEditCourseContent(previousCourseId);

        CurriculumAccessGuard guard = curriculumAccessGuardProvider != null
                ? curriculumAccessGuardProvider.getIfAvailable()
                : null;
        if (guard != null) {
            guard.validateExpectedVersion(existing.getVersion(), request.getVersion(), "module");
        }

        Course course = courseRepository.findById(Objects.requireNonNull(request.getCourseId()))
                .orElseThrow(() -> new ResourceNotFoundException("Course not found"));
        verifyTrainerCanEditCourseContent(course.getId());

        mapper.updateEntity(existing, request, course);

        Module updated = repository.save(Objects.requireNonNull(existing));
        touchCourse(previousCourseId);
        if (!Objects.equals(previousCourseId, course.getId())) {
            touchCourse(course.getId());
        }
        return mapper.toResponse(updated);
    }

    @Transactional
    public void deleteModule(@NonNull Long id) {
        AuthContextUtils.requireCourseContentEditIfAuthenticated();
        Module existing = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Module not found"));
        Long courseId = existing.getCourse() != null ? existing.getCourse().getId() : null;
        verifyTrainerCanEditCourseContent(courseId);
        repository.delete(existing);
        touchCourse(courseId);
    }

    @Transactional
    public void reorderModules(List<Map<String, Long>> reorderList) {
        AuthContextUtils.requireCourseContentEditIfAuthenticated();
        if (reorderList == null || reorderList.isEmpty()) {
            return;
        }
        Set<Long> moduleIds = new LinkedHashSet<>();
        for (Map<String, Long> item : reorderList) {
            if (item == null) continue;
            Long moduleId = item.get("id");
            Long sortOrderLong = item.get("sortOrder");
            if (moduleId != null && sortOrderLong != null) {
                moduleIds.add(moduleId);
            }
        }
        if (moduleIds.isEmpty()) {
            return;
        }

        Map<Long, Module> modulesById = new HashMap<>(moduleIds.size() * 2);
        Set<Long> courseIdsToVerify = new LinkedHashSet<>();
        for (Module module : repository.findWithCourseByIdIn(moduleIds)) {
            if (module.getId() != null) {
                courseIdsToVerify.add(module.getCourse() != null ? module.getCourse().getId() : null);
                modulesById.put(module.getId(), module);
            }
        }
        if (modulesById.size() != moduleIds.size()) {
            throw new ResourceNotFoundException("One or more referenced modules were not found");
        }
        for (Long cid : courseIdsToVerify) {
            verifyTrainerCanEditCourseContent(cid);
        }

        List<Module> toSave = new ArrayList<>(modulesById.size());
        Set<Long> touchedCourseIds = new LinkedHashSet<>();
        for (Map<String, Long> item : reorderList) {
            if (item == null) continue;
            Long moduleId = item.get("id");
            Long sortOrderLong = item.get("sortOrder");
            if (moduleId == null || sortOrderLong == null) continue;

            Module module = modulesById.get(moduleId);
            if (module != null) {
                module.setSortOrder(sortOrderLong.intValue());
                toSave.add(module);
                if (module.getCourse() != null && module.getCourse().getId() != null) {
                    touchedCourseIds.add(module.getCourse().getId());
                }
            }
        }
        if (!toSave.isEmpty()) {
            repository.saveAll(toSave);
        }
        touchedCourseIds.forEach(this::touchCourse);
    }

    private void touchCourse(Long courseId) {
        if (courseId != null) {
            courseRepository.touchUpdatedAt(courseId, LocalDateTime.now());
        }
    }

    private void verifyTrainerCanEditCourseContent(Long courseId) {
        CurriculumAccessGuard guard = curriculumAccessGuardProvider != null
                ? curriculumAccessGuardProvider.getIfAvailable()
                : null;
        if (guard != null) {
            guard.verifyCanEditCourseContent(courseId);
            return;
        }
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
}
