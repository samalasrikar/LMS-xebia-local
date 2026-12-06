package com.lms.backend.event;

import com.lms.backend.exception.BadRequestException;
import com.lms.backend.exception.ResourceAlreadyExistsException;
import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.notification.NotificationService;
import com.lms.backend.security.AppUser;
import com.lms.backend.security.AppUserRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.trainer.TrainerRepository;
import org.hibernate.Hibernate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class EventService {

    private static final Logger log = LoggerFactory.getLogger(EventService.class);

    private final EventRepository eventRepository;
    private final EventRegistrationRepository eventRegistrationRepository;
    private final StudentRepository studentRepository;
    private final NotificationService notificationService;
    private final AppUserRepository userRepository;
    private final TrainerRepository trainerRepository;

    public EventService(
            EventRepository eventRepository,
            EventRegistrationRepository eventRegistrationRepository,
            StudentRepository studentRepository,
            ObjectProvider<NotificationService> notificationServiceProvider,
            ObjectProvider<AppUserRepository> userRepositoryProvider,
            ObjectProvider<TrainerRepository> trainerRepositoryProvider) {
        this.eventRepository = eventRepository;
        this.eventRegistrationRepository = eventRegistrationRepository;
        this.studentRepository = studentRepository;
        this.notificationService = notificationServiceProvider.getIfAvailable();
        this.userRepository = userRepositoryProvider.getIfAvailable();
        this.trainerRepository = trainerRepositoryProvider.getIfAvailable();
    }

    @Transactional
    public Event createEvent(@Nullable Event event) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");

        if (event == null || event.getTitle() == null || event.getTitle().isBlank()) {
            throw new BadRequestException("Event title is required");
        }
        event.setTitle(event.getTitle().trim());
        validateTimelineRange(event.getTimelineStart(), event.getTimelineEnd());

        if (event.getId() == null || event.getId().trim().isEmpty()) {
            event.setId("e_" + UUID.randomUUID().toString().replace("-", ""));
        } else {
            event.setId(event.getId().trim());
        }
        if (event.getCreatedBy() == null || event.getCreatedBy().isBlank()) {
            AuthContextUtils.getCurrentUserId().ifPresent(event::setCreatedBy);
        }
        event.setCreatedAt(LocalDateTime.now());

        if (event.getTimelineEntries() != null) {
            List<TimelineEntry> sanitized = event.getTimelineEntries().stream()
                    .filter(Objects::nonNull)
                    .toList();
            for (int i = 0; i < sanitized.size(); i++) {
                TimelineEntry entry = sanitized.get(i);
                if (entry.getId() == null || entry.getId().trim().isEmpty()) {
                    entry.setId("te_" + UUID.randomUUID().toString().replace("-", ""));
                }
                entry.setEventId(event.getId());
                if (entry.getSortOrder() == null) {
                    entry.setSortOrder(i);
                }
            }
            event.setTimelineEntries(new java.util.ArrayList<>(sanitized));
        }

        Event saved = eventRepository.save(event);
        schedulePostCommitNotifications(saved);
        return saved;
    }

    @Transactional(readOnly = true)
    public Page<Event> getEventsPaginated(@NonNull Pageable pageable) {
        Page<Event> page = eventRepository.findAll(pageable);
        for (Event event : page.getContent()) {
            if (event != null && event.getTimelineEntries() != null) {
                Hibernate.initialize(event.getTimelineEntries());
            }
        }
        return page;
    }

    @Transactional(readOnly = true)
    public Optional<Event> getEventById(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        Optional<Event> found = eventRepository.findById(id);
        found.ifPresent(event -> {
            if (event.getTimelineEntries() != null) {
                Hibernate.initialize(event.getTimelineEntries());
            }
        });
        return found;
    }

    @Transactional
    public Optional<Event> updateEvent(@NonNull String id, @Nullable Event updatedEvent) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        if (updatedEvent == null) {
            throw new BadRequestException("Event update payload is required");
        }

        Event existing = eventRepository.findById(id).orElse(null);
        if (existing == null) {
            return Optional.empty();
        }
        verifyCanModify(existing);

        LocalDateTime start = updatedEvent.getTimelineStart() != null
                ? updatedEvent.getTimelineStart() : existing.getTimelineStart();
        LocalDateTime end = updatedEvent.getTimelineEnd() != null
                ? updatedEvent.getTimelineEnd() : existing.getTimelineEnd();
        validateTimelineRange(start, end);

        if (updatedEvent.getTitle() != null) {
            if (updatedEvent.getTitle().isBlank()) {
                throw new BadRequestException("Event title cannot be blank");
            }
            existing.setTitle(updatedEvent.getTitle().trim());
        }
        if (updatedEvent.getDescription() != null) existing.setDescription(updatedEvent.getDescription());
        if (updatedEvent.getImageUrl() != null) existing.setImageUrl(updatedEvent.getImageUrl());
        if (updatedEvent.getTimelineStart() != null) existing.setTimelineStart(updatedEvent.getTimelineStart());
        if (updatedEvent.getTimelineEnd() != null) existing.setTimelineEnd(updatedEvent.getTimelineEnd());
        if (updatedEvent.getRegistrationDeadline() != null) existing.setRegistrationDeadline(updatedEvent.getRegistrationDeadline());
        if (updatedEvent.getLocation() != null) existing.setLocation(updatedEvent.getLocation());

        if (updatedEvent.getTimelineEntries() != null) {
            if (existing.getTimelineEntries() == null) {
                existing.setTimelineEntries(new java.util.ArrayList<>());
            } else {
                existing.getTimelineEntries().clear();
            }
            List<TimelineEntry> newEntries = updatedEvent.getTimelineEntries().stream()
                    .filter(Objects::nonNull)
                    .toList();
            for (int i = 0; i < newEntries.size(); i++) {
                TimelineEntry entry = newEntries.get(i);
                if (entry.getId() == null || entry.getId().trim().isEmpty()) {
                    entry.setId("te_" + UUID.randomUUID().toString().replace("-", ""));
                }
                entry.setEventId(existing.getId());
                entry.setSortOrder(i);
                existing.getTimelineEntries().add(entry);
            }
        }

        return Optional.of(eventRepository.save(existing));
    }

    @Transactional
    public boolean deleteEvent(@NonNull String id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (id == null || id.isBlank()) {
            return false;
        }

        Event existing = eventRepository.findById(id).orElse(null);
        if (existing == null) {
            return false;
        }
        verifyCanModify(existing);
        eventRepository.delete(existing);
        return true;
    }

    @Transactional
    public EventRegistration registerStudent(@NonNull String eventId, @Nullable String studentId) {
        if (eventId == null || eventId.isBlank()) {
            throw new BadRequestException("Event ID is required");
        }
        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new ResourceNotFoundException("Event not found with ID: " + eventId));

        if (event.getRegistrationDeadline() != null
                && LocalDateTime.now().isAfter(event.getRegistrationDeadline())) {
            throw new BadRequestException("Registration deadline has passed");
        }

        String effectiveStudentId = resolveAndAuthorizeStudentId(studentId);
        if (effectiveStudentId == null || effectiveStudentId.isBlank()) {
            throw new BadRequestException("Student ID is required for event registration");
        }

        if (eventRegistrationRepository.existsByEventIdAndStudentId(eventId, effectiveStudentId)) {
            throw new ResourceAlreadyExistsException("Student is already registered for this event");
        }

        EventRegistration registration = new EventRegistration();
        registration.setId("er_" + UUID.randomUUID().toString().replace("-", ""));
        registration.setEventId(eventId);
        registration.setStudentId(effectiveStudentId);
        registration.setRegisteredAt(LocalDateTime.now());

        try {
            return eventRegistrationRepository.save(registration);
        } catch (DataIntegrityViolationException ex) {
            throw new ResourceAlreadyExistsException("Student is already registered for this event", ex);
        }
    }

    @Transactional(readOnly = true)
    public boolean isCurrentStudentRegistered(@NonNull String eventId) {
        if (eventId.isBlank()) {
            throw new BadRequestException("Event ID is required");
        }
        String effectiveStudentId = resolveAndAuthorizeStudentId(null);
        if (effectiveStudentId == null || effectiveStudentId.isBlank()) {
            return false;
        }
        return eventRegistrationRepository.existsByEventIdAndStudentId(eventId, effectiveStudentId);
    }

    @Transactional(readOnly = true)
    public List<EventRegistrationDto> getRegistrationsForEvent(@NonNull String eventId) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (eventId == null || eventId.isBlank()) {
            throw new BadRequestException("Event ID is required");
        }

        if (!eventRepository.existsById(eventId)) {
            throw new ResourceNotFoundException("Event not found with ID: " + eventId);
        }

        List<EventRegistration> registrations = eventRegistrationRepository.findByEventId(eventId);
        if (registrations.isEmpty()) {
            return List.of();
        }

        Set<String> studentIds = new HashSet<>();
        for (EventRegistration reg : registrations) {
            if (reg.getStudentId() != null && !reg.getStudentId().isBlank()) {
                studentIds.add(reg.getStudentId());
            }
        }

        Map<String, Student> studentsById = new HashMap<>();
        if (!studentIds.isEmpty()) {
            studentRepository.findAllById(studentIds).forEach(s -> studentsById.put(s.getId(), s));
        }

        Map<String, AppUser> usersById = new HashMap<>();
        if (userRepository != null && !studentIds.isEmpty()) {
            Set<String> missingIds = new HashSet<>();
            for (String id : studentIds) {
                if (!studentsById.containsKey(id)) {
                    missingIds.add(id);
                }
            }
            if (!missingIds.isEmpty()) {
                userRepository.findAllById(missingIds).forEach(u -> usersById.put(u.getId(), u));
            }
        }

        return registrations.stream()
                .map(reg -> {
                    String name = "Unknown Student";
                    String email = "unknown@xebia.com";
                    Student student = studentsById.get(reg.getStudentId());
                    if (student != null) {
                        if (student.getName() != null && !student.getName().isBlank()) {
                            name = student.getName();
                        }
                        if (student.getEmail() != null && !student.getEmail().isBlank()) {
                            email = student.getEmail();
                        }
                    } else {
                        AppUser user = usersById.get(reg.getStudentId());
                        if (user != null) {
                            name = user.getName();
                            email = user.getEmail();
                        }
                    }
                    return new EventRegistrationDto(
                            reg.getId(),
                            reg.getEventId(),
                            reg.getStudentId(),
                            name,
                            email,
                            reg.getRegisteredAt()
                    );
                })
                .toList();
    }

    private static void validateTimelineRange(@Nullable LocalDateTime start, @Nullable LocalDateTime end) {
        if (start != null && end != null && end.isBefore(start)) {
            throw new BadRequestException("Event end time cannot be before start time");
        }
    }

    private static void verifyCanModify(@NonNull Event existing) {
        if (!AuthContextUtils.isTrainer()) {
            return;
        }
        String currentUserId = AuthContextUtils.getCurrentUserId().orElse("");
        if (existing.getCreatedBy() == null || !existing.getCreatedBy().equals(currentUserId)) {
            throw new AccessDeniedException("Trainers can only modify or delete events they created");
        }
    }

    @Nullable
    private String resolveAndAuthorizeStudentId(@Nullable String requestedStudentId) {
        Optional<LmsUserDetails> currentUser = AuthContextUtils.getCurrentUser();
        String trimmedRequested = requestedStudentId != null ? requestedStudentId.trim() : null;
        if (currentUser.isEmpty()) {
            return trimmedRequested;
        }
        LmsUserDetails user = currentUser.get();
        if (AuthContextUtils.isStudent()) {
            String userEmail = user.getEmail();
            Optional<Student> matchedStudent = (userEmail != null && !userEmail.isBlank())
                    ? studentRepository.findByEmailIgnoreCase(userEmail)
                    : Optional.empty();
            String ownStudentId = (matchedStudent.isPresent() && matchedStudent.get().getId() != null)
                    ? matchedStudent.get().getId()
                    : user.getId();
            if (trimmedRequested != null && !trimmedRequested.isEmpty()
                    && !trimmedRequested.equals(user.getId())
                    && !trimmedRequested.equals(ownStudentId)) {
                throw new AccessDeniedException("Students can only register themselves for events");
            }
            return ownStudentId;
        }
        return (trimmedRequested != null && !trimmedRequested.isEmpty()) ? trimmedRequested : user.getId();
    }

    private void schedulePostCommitNotifications(@NonNull Event saved) {
        if (notificationService == null) {
            return;
        }
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    broadcastEventCreatedNotifications(saved);
                }
            });
        } else {
            broadcastEventCreatedNotifications(saved);
        }
    }

    private void broadcastEventCreatedNotifications(@NonNull Event saved) {
        if (notificationService == null) {
            return;
        }
        try {
            Map<String, String> studentTargets = new LinkedHashMap<>();
            Map<String, String> trainerTargets = new LinkedHashMap<>();

            if (userRepository != null) {
                collectTargets(studentTargets, userRepository.findIdAndEmailByRoleIgnoreCase("STUDENT"));
                collectTargets(trainerTargets, userRepository.findIdAndEmailByRoleIgnoreCase("TRAINER"));
            }
            if (studentRepository != null) {
                collectTargets(studentTargets, studentRepository.findAllIdAndEmail());
            }
            if (trainerRepository != null) {
                collectTargets(trainerTargets, trainerRepository.findAllIdAndEmail());
            }

            String title = "New Event: " + saved.getTitle();
            String description = "A new event has been scheduled"
                    + (saved.getDescription() != null && !saved.getDescription().isBlank()
                    ? ": " + saved.getDescription()
                    : ".");

            notificationService.createNotificationsBatch(
                    new HashSet<>(studentTargets.values()),
                    "student",
                    "community",
                    "MessageSquare",
                    title,
                    description,
                    "event",
                    saved.getId()
            );
            notificationService.createNotificationsBatch(
                    new HashSet<>(trainerTargets.values()),
                    "trainer",
                    "community",
                    "MessageSquare",
                    title,
                    description,
                    "event",
                    saved.getId()
            );
        } catch (Exception ex) {
            log.warn("Failed to broadcast event-created notifications for event {}: {}", saved.getId(), ex.getMessage());
        }
    }

    private static void collectTargets(Map<String, String> targets, List<Object[]> rows) {
        for (Object[] row : rows) {
            String id = row[0] != null ? row[0].toString() : null;
            if (id == null || id.isBlank()) {
                continue;
            }
            String email = row[1] != null ? row[1].toString() : null;
            targets.putIfAbsent(normalizeEmailKey(email, id), id);
        }
    }

    private static String normalizeEmailKey(@Nullable String email, String fallbackId) {
        if (email != null && !email.isBlank()) {
            return email.trim().toLowerCase(Locale.ROOT);
        }
        return "id:" + fallbackId;
    }
}
