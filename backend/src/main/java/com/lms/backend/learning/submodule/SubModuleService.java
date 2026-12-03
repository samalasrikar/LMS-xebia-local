package com.lms.backend.learning.submodule;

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
import com.lms.backend.learning.CurriculumVisibilityUtils;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.learning.module.Module;
import com.lms.backend.learning.module.ModuleRepository;
import com.lms.backend.learning.submodule.dto.SubModuleRequest;
import com.lms.backend.learning.submodule.dto.SubModuleResponse;
import com.lms.backend.security.AuthContextUtils;

@Service
@Transactional(readOnly = true)
public class SubModuleService {

    private static final Logger log = LoggerFactory.getLogger(SubModuleService.class);

    private final SubModuleRepository repository;
    private final ModuleRepository moduleRepository;
    private final SubModuleMapper mapper;
    private final ObjectProvider<CourseRepository> courseRepositoryProvider;
    private ObjectProvider<EnrolmentService> enrolmentServiceProvider;

    @Autowired(required = false)
    public void setEnrolmentServiceProvider(ObjectProvider<EnrolmentService> enrolmentServiceProvider) {
        this.enrolmentServiceProvider = enrolmentServiceProvider;
    }

    public SubModuleService(
            SubModuleRepository repository,
            ModuleRepository moduleRepository,
            SubModuleMapper mapper) {
        this(repository, moduleRepository, mapper, null);
    }

    @Autowired
    public SubModuleService(
            SubModuleRepository repository,
            ModuleRepository moduleRepository,
            SubModuleMapper mapper,
            ObjectProvider<CourseRepository> courseRepositoryProvider) {

        this.repository = repository;
        this.moduleRepository = moduleRepository;
        this.mapper = mapper;
        this.courseRepositoryProvider = courseRepositoryProvider;
    }

    public List<SubModuleResponse> getAllSubModules() {
        EnrolmentService enrolmentService = enrolmentServiceProvider != null
                ? enrolmentServiceProvider.getIfAvailable()
                : null;
        Optional<Set<Long>> restrictedIds = enrolmentService != null
                ? enrolmentService.resolveRestrictedCourseIdsForCurrentUser()
                : Optional.empty();

        return repository.findAll()
                .stream()
                .filter(this::isVisibleToCurrentUser)
                .filter(sm -> {
                    if (restrictedIds.isEmpty()) return true;
                    Long cid = resolveCourseId(sm.getModule());
                    return cid != null && restrictedIds.get().contains(cid);
                })
                .map(mapper::toResponse)
                .collect(Collectors.toList());
    }

    public List<SubModuleResponse> getSubModulesByModuleId(Long moduleId) {
        EnrolmentService enrolmentService = enrolmentServiceProvider != null
                ? enrolmentServiceProvider.getIfAvailable()
                : null;
        if (enrolmentService != null && moduleId != null) {
            Module parent = moduleRepository.findById(moduleId).orElse(null);
            if (parent != null) {
                enrolmentService.verifyCurrentUserCanAccessCourse(resolveCourseId(parent));
            }
        }
        return repository.findByModule_IdOrderBySortOrderAsc(moduleId)
                .stream()
                .filter(this::isVisibleToCurrentUser)
                .map(mapper::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public SubModuleResponse createSubModule(SubModuleRequest request) {
        AuthContextUtils.requireCourseContentEditIfAuthenticated();

        if (repository.existsByTitleAndModule_Id(request.getTitle(), request.getModuleId())) {
            throw new ResourceAlreadyExistsException("Submodule with this title already exists in this module");
        }

        Module module = moduleRepository.findById(Objects.requireNonNull(request.getModuleId()))
                .orElseThrow(() -> new ResourceNotFoundException("Module not found"));
        verifyTrainerCanEditCourseContent(resolveCourseId(module));

        log.info("Creating submodule {}", request.getTitle());

        SubModule entity = mapper.toEntity(request, module);
        SubModule saved = repository.save(Objects.requireNonNull(entity));
        touchModuleCourse(module);

        return mapper.toResponse(saved);
    }

    @Transactional
    public SubModuleResponse updateSubModule(
            @NonNull Long id,
            SubModuleRequest request) {
        AuthContextUtils.requireCourseContentEditIfAuthenticated();

        SubModule existing = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("SubModule not found"));
        Long previousCourseId = resolveCourseId(existing.getModule());
        verifyTrainerCanEditCourseContent(previousCourseId);

        Module module = moduleRepository.findById(Objects.requireNonNull(request.getModuleId()))
                .orElseThrow(() -> new ResourceNotFoundException("Module not found"));
        verifyTrainerCanEditCourseContent(resolveCourseId(module));

        mapper.updateEntity(existing, request, module);

        SubModule updated = repository.save(Objects.requireNonNull(existing));
        touchCourse(previousCourseId);
        Long newCourseId = resolveCourseId(module);
        if (!Objects.equals(previousCourseId, newCourseId)) {
            touchCourse(newCourseId);
        }
        return mapper.toResponse(updated);
    }

    @Transactional
    public void deleteSubModule(@NonNull Long id) {
        AuthContextUtils.requireCourseContentEditIfAuthenticated();
        SubModule existing = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("SubModule not found"));
        Long courseId = resolveCourseId(existing.getModule());
        verifyTrainerCanEditCourseContent(courseId);
        repository.delete(existing);
        touchCourse(courseId);
    }

    @Transactional
    public void reorderSubModules(List<Map<String, Long>> reorderList) {
        AuthContextUtils.requireCourseContentEditIfAuthenticated();
        if (reorderList == null || reorderList.isEmpty()) {
            return;
        }
        Set<Long> subModuleIds = new LinkedHashSet<>();
        for (Map<String, Long> item : reorderList) {
            if (item == null) continue;
            Long subModuleId = item.get("id");
            Long sortOrderLong = item.get("sortOrder");
            if (subModuleId != null && sortOrderLong != null) {
                subModuleIds.add(subModuleId);
            }
        }
        if (subModuleIds.isEmpty()) {
            return;
        }

        Map<Long, SubModule> subModulesById = new HashMap<>(subModuleIds.size() * 2);
        for (SubModule subModule : repository.findAllById(subModuleIds)) {
            if (subModule.getId() != null) {
                verifyTrainerCanEditCourseContent(resolveCourseId(subModule.getModule()));
                subModulesById.put(subModule.getId(), subModule);
            }
        }

        List<SubModule> toSave = new ArrayList<>(subModulesById.size());
        Set<Long> touchedCourseIds = new LinkedHashSet<>();
        for (Map<String, Long> item : reorderList) {
            if (item == null) continue;
            Long subModuleId = item.get("id");
            Long sortOrderLong = item.get("sortOrder");
            if (subModuleId == null || sortOrderLong == null) continue;

            SubModule subModule = subModulesById.get(subModuleId);
            if (subModule != null) {
                subModule.setSortOrder(sortOrderLong.intValue());
                toSave.add(subModule);
                Long courseId = resolveCourseId(subModule.getModule());
                if (courseId != null) {
                    touchedCourseIds.add(courseId);
                }
            }
        }
        if (!toSave.isEmpty()) {
            repository.saveAll(toSave);
        }
        touchedCourseIds.forEach(this::touchCourse);
    }

    private void touchModuleCourse(Module module) {
        touchCourse(resolveCourseId(module));
    }

    private Long resolveCourseId(Module module) {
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

    private boolean isVisibleToCurrentUser(SubModule subModule) {
        Module module = subModule.getModule();
        return CurriculumVisibilityUtils.isCourseVisibleToCurrentUser(module != null ? module.getCourse() : null);
    }
}
