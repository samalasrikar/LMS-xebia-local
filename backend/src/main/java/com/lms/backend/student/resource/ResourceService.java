package com.lms.backend.student.resource;

import com.lms.backend.exception.BadRequestException;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.student.StudentAccessResolver;
import jakarta.persistence.criteria.Predicate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;

@Service
public class ResourceService {

    @Autowired
    private ResourceRepository repository;

    @Autowired(required = false)
    private CourseRepository courseRepository;

    @Autowired(required = false)
    private StudentAccessResolver accessResolver;

    @Transactional(readOnly = true)
    public Page<Resource> getResourcesPaginated(
            @Nullable String fileType,
            @Nullable String courseName,
            @Nullable String instructor,
            @Nullable String query,
            @NonNull Pageable pageable) {
        return repository.findAll(buildVisibilitySpec(fileType, courseName, instructor, query), pageable);
    }

    @Transactional(readOnly = true)
    public Optional<Resource> getResourceById(@NonNull Long id) {
        return repository.findById(id).map(resource -> {
            verifyCanView(resource);
            return resource;
        });
    }

    @Transactional
    public Resource createResource(@Nullable Resource resource) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (resource == null) {
            throw new BadRequestException("Resource payload is required");
        }
        if (resource.getTitle() == null || resource.getTitle().isBlank()) {
            throw new BadRequestException("Resource title is required");
        }
        if (resource.getStatus() == null || resource.getStatus().isBlank()) {
            resource.setStatus("Published");
        }
        if (resource.getDownloads() == null) {
            resource.setDownloads(0);
        }
        String today = LocalDate.now().toString();
        if (resource.getUploadDate() == null || resource.getUploadDate().isBlank()) {
            resource.setUploadDate(today);
        }
        if (resource.getLastUpdated() == null || resource.getLastUpdated().isBlank()) {
            resource.setLastUpdated(today);
        }
        if ((resource.getInstructor() == null || resource.getInstructor().isBlank()) && AuthContextUtils.isTrainer()) {
            AuthContextUtils.getCurrentUserName().ifPresent(resource::setInstructor);
        }
        return repository.save(resource);
    }

    @Transactional
    public Optional<Resource> updateResource(@NonNull Long id, @Nullable Resource updated) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (updated == null) {
            throw new BadRequestException("Resource update payload is required");
        }
        Resource existing = repository.findById(id).orElse(null);
        if (existing == null) {
            return Optional.empty();
        }
        verifyCanModify(existing);
        if (updated.getTitle() != null && !updated.getTitle().isBlank()) existing.setTitle(updated.getTitle());
        if (updated.getCourseName() != null) existing.setCourseName(updated.getCourseName());
        if (updated.getModuleName() != null) existing.setModuleName(updated.getModuleName());
        if (updated.getInstructor() != null) existing.setInstructor(updated.getInstructor());
        if (updated.getFileSize() != null) existing.setFileSize(updated.getFileSize());
        if (updated.getFileType() != null) existing.setFileType(updated.getFileType());
        if (updated.getDescription() != null) existing.setDescription(updated.getDescription());
        if (updated.getPreviewSupported() != null) existing.setPreviewSupported(updated.getPreviewSupported());
        if (updated.getStatus() != null && !updated.getStatus().isBlank()) existing.setStatus(updated.getStatus());
        existing.setLastUpdated(LocalDate.now().toString());
        return Optional.of(repository.save(existing));
    }

    @Transactional
    public Optional<Resource> recordDownload(@NonNull Long id) {
        Resource existing = repository.findById(id).orElse(null);
        if (existing == null) {
            return Optional.empty();
        }
        verifyCanView(existing);
        int current = existing.getDownloads() != null ? existing.getDownloads() : 0;
        existing.setDownloads(current + 1);
        return Optional.of(repository.save(existing));
    }

    @Transactional
    public boolean deleteResource(@NonNull Long id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        Resource existing = repository.findById(id).orElse(null);
        if (existing == null) {
            return false;
        }
        verifyCanModify(existing);
        repository.deleteById(id);
        return true;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getResourceStats() {
        boolean isScopedRole = AuthContextUtils.isTrainer() || AuthContextUtils.isStudent();
        if (!isScopedRole) {
            long total = repository.count();
            List<String> courses = collectCleanDistinctLabels(repository.findDistinctCourseNames());
            List<String> instructors = collectCleanDistinctLabels(repository.findDistinctInstructors());
            Map<String, Object> stats = new HashMap<>();
            stats.put("totalResources", total);
            stats.put("uniqueCourses", courses);
            stats.put("uniqueInstructors", instructors);
            return stats;
        }
        List<Resource> visible = repository.findAll(buildVisibilitySpec(null, null, null, null));
        Set<String> courseSet = new TreeSet<>();
        Set<String> instructorSet = new TreeSet<>();
        for (Resource r : visible) {
            addCleanLabel(courseSet, r.getCourseName());
            addCleanLabel(instructorSet, r.getInstructor());
        }

        Map<String, Object> stats = new HashMap<>();
        stats.put("totalResources", (long) visible.size());
        stats.put("uniqueCourses", new ArrayList<>(courseSet));
        stats.put("uniqueInstructors", new ArrayList<>(instructorSet));
        return stats;
    }

    @NonNull
    private static List<String> collectCleanDistinctLabels(@Nullable Collection<String> rawValues) {
        if (rawValues == null || rawValues.isEmpty()) {
            return new ArrayList<>(0);
        }
        Set<String> clean = new TreeSet<>();
        for (String value : rawValues) {
            addCleanLabel(clean, value);
        }
        return new ArrayList<>(clean);
    }

    private static void addCleanLabel(@NonNull Set<String> target, @Nullable String value) {
        if (value == null) {
            return;
        }
        String trimmed = value.trim();
        if (!trimmed.isEmpty()) {
            target.add(trimmed);
        }
    }

    @NonNull
    private Specification<Resource> buildVisibilitySpec(
            @Nullable String fileType,
            @Nullable String courseName,
            @Nullable String instructor,
            @Nullable String query) {
        Set<String> hiddenCourseTitles = resolveHiddenCourseTitlesForStudents();
        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            LmsUserDetails user = AuthContextUtils.getCurrentUser().orElse(null);
            if (user != null) {
                if (AuthContextUtils.isStudent()) {
                    predicates.add(cb.or(
                            cb.isNull(root.get("status")),
                            cb.not(cb.lower(root.get("status")).in("draft", "traineronly", "archived"))
                    ));
                    if (!hiddenCourseTitles.isEmpty()) {
                        predicates.add(cb.or(
                                cb.isNull(root.get("courseName")),
                                cb.not(cb.lower(root.get("courseName")).in(hiddenCourseTitles))
                        ));
                    }
                } else if (AuthContextUtils.isTrainer()) {
                    Set<String> trainerIds = resolveTrainerIdsFallback(user);
                    predicates.add(cb.or(
                            cb.isNull(root.get("status")),
                            cb.notEqual(cb.lower(root.get("status")), "draft"),
                            cb.lower(root.get("instructor")).in(trainerIds)
                    ));
                }
            }

            if (fileType != null && !fileType.trim().isEmpty() && !"all".equalsIgnoreCase(fileType)) {
                predicates.add(cb.equal(cb.lower(root.get("fileType")), fileType.trim().toLowerCase(Locale.ROOT)));
            }

            if (courseName != null && !courseName.trim().isEmpty() && !"all".equalsIgnoreCase(courseName)) {
                predicates.add(cb.equal(root.get("courseName"), courseName));
            }

            if (instructor != null && !instructor.trim().isEmpty() && !"all".equalsIgnoreCase(instructor)) {
                predicates.add(cb.equal(root.get("instructor"), instructor));
            }

            if (query != null && !query.trim().isEmpty()) {
                String searchPattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("title")), searchPattern),
                        cb.like(cb.lower(root.get("description")), searchPattern)
                ));
            }

            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private Set<String> resolveHiddenCourseTitlesForStudents() {
        if (!AuthContextUtils.isStudent() || courseRepository == null) {
            return Set.of();
        }
        List<Object[]> rows = courseRepository.findAllStatusAndTitle();
        Set<String> publishedTitles = new HashSet<>();
        Set<String> unpublishedTitles = new HashSet<>();
        for (Object[] row : rows) {
            String status = row[0] != null ? row[0].toString() : null;
            String title = row[1] != null ? row[1].toString().trim().toLowerCase(Locale.ROOT) : "";
            if (title.isEmpty()) {
                continue;
            }
            if ("Draft".equalsIgnoreCase(status) || "Archived".equalsIgnoreCase(status)) {
                unpublishedTitles.add(title);
            } else {
                publishedTitles.add(title);
            }
        }
        unpublishedTitles.removeAll(publishedTitles);
        return unpublishedTitles;
    }

    private Set<String> resolveTrainerIdsFallback(@NonNull LmsUserDetails user) {
        if (accessResolver != null) {
            return accessResolver.resolveTrainerIdentifiers(user);
        }
        String name = user.getName();
        return name != null && !name.isBlank() ? Set.of(name.trim().toLowerCase(Locale.ROOT)) : Set.of();
    }

    private void verifyCanView(Resource resource) {
        if (AuthContextUtils.isStudent()) {
            String status = resource.getStatus();
            if ("Draft".equalsIgnoreCase(status) || "TrainerOnly".equalsIgnoreCase(status) || "Archived".equalsIgnoreCase(status)) {
                throw new AccessDeniedException("Students cannot access unpublished resources");
            }
            if (resource.getCourseName() != null
                    && resolveHiddenCourseTitlesForStudents().contains(resource.getCourseName().trim().toLowerCase(Locale.ROOT))) {
                throw new AccessDeniedException("Students cannot access resources from unpublished courses");
            }
        } else if (AuthContextUtils.isTrainer() && "Draft".equalsIgnoreCase(resource.getStatus())) {
            verifyCanModify(resource);
        }
    }

    private void verifyCanModify(Resource existing) {
        if (AuthContextUtils.isTrainer()) {
            LmsUserDetails currentUser = AuthContextUtils.getCurrentUser().orElse(null);
            if (currentUser != null) {
                Set<String> trainerIds = resolveTrainerIdsFallback(currentUser);
                String instructor = existing.getInstructor() != null ? existing.getInstructor().trim().toLowerCase(Locale.ROOT) : "";
                if (!instructor.isEmpty() && !trainerIds.contains(instructor)) {
                    throw new AccessDeniedException("Trainers can only modify their own resources");
                }
            }
        }
    }
}
