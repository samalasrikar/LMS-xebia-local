package com.lms.backend.student;

import com.lms.backend.event.EventRegistration;
import com.lms.backend.event.EventRegistrationRepository;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.exception.ResourceAlreadyExistsException;
import com.lms.backend.learning.category.Category;
import com.lms.backend.learning.category.CategoryRepository;
import com.lms.backend.learning.course.Course;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.quiz.QuizAttempt;
import com.lms.backend.quiz.QuizAttemptRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.student.certificate.Certificate;
import com.lms.backend.student.certificate.CertificateRepository;
import com.lms.backend.student.dto.CertificateResponse;
import com.lms.backend.student.dto.GradeResponse;
import com.lms.backend.student.dto.StudentAnalyticsResponse;
import com.lms.backend.student.grade.Grade;
import com.lms.backend.student.grade.GradeRepository;
import com.lms.backend.student.grade.GradeService;
import com.lms.backend.submission.Submission;
import com.lms.backend.submission.SubmissionRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.StringJoiner;
import java.util.TreeMap;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class StudentService {

    private static final String[] CHART_COLORS = {"#6C1D5F", "#84117C", "#01AC9F", "#FF6200", "#4F46E5"};
    private static final String DEFAULT_AVATAR = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150";
    private static final DateTimeFormatter SHORT_MONTH_DAY_YEAR = DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.US);
    private static final DateTimeFormatter LONG_MONTH_DAY_YEAR = DateTimeFormatter.ofPattern("MMMM d, yyyy", Locale.US);

    private final CourseRepository courseRepository;
    private final CategoryRepository categoryRepository;
    private final StudentRepository studentRepository;
    private final GradeRepository gradeRepository;
    private final GradeService gradeService;
    private final CertificateRepository certificateRepository;
    private final QuizAttemptRepository quizAttemptRepository;
    private final SubmissionRepository submissionRepository;
    private final EventRegistrationRepository eventRegistrationRepository;
    private final StudentAccessResolver accessResolver;

    public StudentService(
            CourseRepository courseRepository,
            CategoryRepository categoryRepository,
            StudentRepository studentRepository,
            ObjectProvider<GradeRepository> gradeRepositoryProvider,
            ObjectProvider<GradeService> gradeServiceProvider,
            ObjectProvider<CertificateRepository> certificateRepositoryProvider,
            ObjectProvider<QuizAttemptRepository> quizAttemptRepositoryProvider,
            ObjectProvider<SubmissionRepository> submissionRepositoryProvider,
            ObjectProvider<EventRegistrationRepository> eventRegistrationRepositoryProvider,
            ObjectProvider<StudentAccessResolver> accessResolverProvider) {
        this.courseRepository = courseRepository;
        this.categoryRepository = categoryRepository;
        this.studentRepository = studentRepository;
        this.gradeRepository = gradeRepositoryProvider.getIfAvailable();
        this.gradeService = gradeServiceProvider.getIfAvailable();
        this.certificateRepository = certificateRepositoryProvider.getIfAvailable();
        this.quizAttemptRepository = quizAttemptRepositoryProvider.getIfAvailable();
        this.submissionRepository = submissionRepositoryProvider.getIfAvailable();
        this.eventRegistrationRepository = eventRegistrationRepositoryProvider.getIfAvailable();
        this.accessResolver = accessResolverProvider.getIfAvailable();
    }

    /* ─── Portal Analytics Logic ─── */

    public List<GradeResponse> getGrades() {
        return getGrades(null);
    }

    public List<GradeResponse> getGrades(String requestedStudentId) {
        PortalTarget target = resolvePortalStudentTarget(requestedStudentId);
        if (gradeRepository == null || target.ids().isEmpty()) {
            return Collections.emptyList();
        }
        return loadGradesForIds(target.ids()).stream()
                .map(g -> GradeResponse.builder()
                        .id(g.getId())
                        .course(g.getCourse())
                        .instructor(g.getInstructor() != null ? g.getInstructor() : "LMS Faculty")
                        .grade(g.getGrade() != null ? g.getGrade() : "N/A")
                        .percentage(g.getPercentage() != null ? g.getPercentage() : 0)
                        .semester(g.getSemester() != null ? g.getSemester() : "Current")
                        .academicYear(g.getAcademicYear() != null ? g.getAcademicYear() : String.valueOf(LocalDate.now().getYear()))
                        .status(g.getStatus() != null ? g.getStatus() : "In Progress")
                        .build())
                .toList();
    }

    public List<CertificateResponse> getCertificates() {
        return getCertificates(null);
    }

    public List<CertificateResponse> getCertificates(String requestedStudentId) {
        PortalTarget target = resolvePortalStudentTarget(requestedStudentId);
        if (certificateRepository == null || target.ids().isEmpty()) {
            return Collections.emptyList();
        }
        return loadCertificatesForIds(target.ids()).stream()
                .map(c -> CertificateResponse.builder()
                        .id(c.getId())
                        .title(c.getTitle())
                        .date(c.getDate())
                        .type(c.getType())
                        .tags(c.getTags() != null ? c.getTags() : List.of())
                        .build())
                .toList();
    }

    public StudentAnalyticsResponse getAnalytics() {
        return getAnalytics(null);
    }

    public StudentAnalyticsResponse getAnalytics(String requestedStudentId) {
        PortalTarget target = resolvePortalStudentTarget(requestedStudentId);
        Optional<Student> studentOpt = findStudentProfile(target.primaryId(), target.selfStudent());

        List<Grade> dbGrades = loadGradesForIds(target.ids());
        List<QuizAttempt> quizAttempts = loadQuizAttemptsForIds(target.ids());
        List<Submission> submissions = loadSubmissionsForIds(target.ids());
        List<EventRegistration> eventRegistrations = loadEventRegistrationsForIds(target.ids());
        List<Category> categories = categoryRepository.findAll();
        List<Course> courses = courseRepository.findAllWithCategory();

        Student studentProfile = studentOpt.orElse(null);
        String profileName = studentProfile != null ? studentProfile.getName() : null;
        String studentName;
        if (profileName != null && !profileName.isBlank()) {
            studentName = profileName;
        } else if (target.selfStudent()) {
            studentName = AuthContextUtils.getCurrentUserName().orElse("Learner");
        } else {
            studentName = "Learner";
        }

        List<Map<String, Object>> trendData = buildTrendData(quizAttempts, submissions);

        int presentPercentage = computeAttendancePercentage(studentOpt, quizAttempts, submissions, eventRegistrations);
        List<Map<String, Object>> attendanceData = List.of(
                Map.of("name", "Present", "value", presentPercentage, "color", "#01AC9F"),
                Map.of("name", "Absent", "value", Math.max(0, 100 - presentPercentage), "color", "#E2E8F0")
        );

        List<Map<String, Object>> marksData = buildMarksData(dbGrades, quizAttempts, submissions);
        List<Map<String, Object>> skillsData = buildSkillsData(categories, courses, dbGrades, quizAttempts);

        double computedGpa = computeAverageGpa(dbGrades);
        double currentGpa = computedGpa > 0.0
                ? computedGpa
                : (studentProfile != null ? studentProfile.getGpa() : 0.0);
        String gpaDiff = computeGpaDiff(dbGrades);
        int streak = studentProfile != null ? studentProfile.getStudyStreak() : 0;

        Map<String, Object> kpis = Map.of(
                "gpa", Math.round(currentGpa * 100.0) / 100.0,
                "gpaDiff", gpaDiff,
                "studyStreak", streak
        );

        StringJoiner catNamesJoiner = new StringJoiner(", ");
        int matchedCategories = 0;
        for (Category category : categories) {
            if (!isCategoryPublishedForCatalog(category)) {
                continue;
            }
            String categoryName = category.getName();
            if (categoryName != null) {
                catNamesJoiner.add(categoryName);
                matchedCategories++;
                if (matchedCategories >= 4) {
                    break;
                }
            }
        }
        String catNames = catNamesJoiner.toString();
        long passedQuizzes = quizAttempts.stream().filter(q -> "Pass".equalsIgnoreCase(q.getStatus())).count();
        String performanceText = String.format(
                Locale.US,
                "Welcome back, %s! Your current GPA is %.2f across %d graded courses and %d passed quizzes. %s",
                studentName,
                Math.round(currentGpa * 100.0) / 100.0,
                dbGrades.size(),
                passedQuizzes,
                catNames.isEmpty()
                        ? "Keep building momentum across your active coursework."
                        : "Active catalog tracks like [" + catNames + "] align well with your current progress."
        );

        return StudentAnalyticsResponse.builder()
                .trendData(trendData)
                .attendanceData(attendanceData)
                .marksData(marksData)
                .skillsData(skillsData)
                .kpis(kpis)
                .insights(Map.of("performanceText", performanceText))
                .build();
    }

    private PortalTarget resolvePortalStudentTarget(String requestedStudentId) {
        String trimmedRequested = (requestedStudentId != null && !requestedStudentId.isBlank())
                ? requestedStudentId.trim()
                : null;

        if (!AuthContextUtils.isAuthenticated()) {
            if (trimmedRequested == null) {
                throw new BadRequestException("studentId is required");
            }
            return new PortalTarget(trimmedRequested, Set.of(trimmedRequested), false);
        }

        if (AuthContextUtils.isStudent()) {
            String primaryId = accessResolver != null
                    ? accessResolver.resolveEffectiveStudentId(trimmedRequested)
                    : AuthContextUtils.getCurrentUserId().orElseThrow(() -> new AccessDeniedException("Student identity unavailable"));
            Set<String> ownIds = new LinkedHashSet<>();
            if (accessResolver != null) {
                AuthContextUtils.getCurrentUser().ifPresent(u -> ownIds.addAll(accessResolver.resolveOwnStudentIds(Objects.requireNonNull(u))));
            }
            if (primaryId != null && !primaryId.isBlank()) {
                ownIds.add(primaryId);
            }
            String userEmail = AuthContextUtils.getCurrentUserEmail().orElse(null);
            if (userEmail != null) {
                studentRepository.findByEmailIgnoreCase(userEmail)
                        .ifPresent(s -> {
                            if (s.getId() != null && !s.getId().isBlank()) {
                                ownIds.add(s.getId());
                            }
                        });
            }
            return new PortalTarget(primaryId, ownIds, true);
        }

        if (trimmedRequested == null) {
            throw new BadRequestException("studentId is required when querying student records as staff");
        }
        String validatedId = accessResolver != null
                ? accessResolver.resolveEffectiveStudentId(trimmedRequested)
                : trimmedRequested;
        Set<String> targetIds = new LinkedHashSet<>();
        if (validatedId != null && !validatedId.isBlank()) {
            targetIds.add(validatedId);
        }
        return new PortalTarget(validatedId, targetIds, false);
    }

    private Optional<Student> findStudentProfile(@Nullable String studentId, boolean allowSelfEmailFallback) {
        if (studentId != null && !studentId.isBlank()) {
            Optional<Student> direct = studentRepository.findById(studentId);
            if (direct.isPresent()) {
                return direct;
            }
        }
        if (allowSelfEmailFallback) {
            String email = AuthContextUtils.getCurrentUserEmail().orElse(null);
            if (email != null) {
                return studentRepository.findByEmailIgnoreCase(email);
            }
        }
        return Optional.empty();
    }

    private List<Grade> loadGradesForIds(Set<String> studentIds) {
        if (gradeRepository == null || studentIds.isEmpty()) {
            return List.of();
        }
        return gradeRepository.findByStudentIdIn(studentIds);
    }

    private List<Certificate> loadCertificatesForIds(Set<String> studentIds) {
        if (certificateRepository == null || studentIds.isEmpty()) {
            return List.of();
        }
        return certificateRepository.findByStudentIdIn(studentIds);
    }

    private List<QuizAttempt> loadQuizAttemptsForIds(Set<String> studentIds) {
        if (quizAttemptRepository == null || studentIds.isEmpty()) {
            return List.of();
        }
        return quizAttemptRepository.findByStudentIdIn(studentIds);
    }

    private List<Submission> loadSubmissionsForIds(Set<String> studentIds) {
        if (submissionRepository == null || studentIds.isEmpty()) {
            return List.of();
        }
        return submissionRepository.findByStudentIdIn(studentIds);
    }

    private List<EventRegistration> loadEventRegistrationsForIds(Set<String> studentIds) {
        if (eventRegistrationRepository == null || studentIds.isEmpty()) {
            return List.of();
        }
        return eventRegistrationRepository.findByStudentIdIn(studentIds);
    }

    private List<Map<String, Object>> buildTrendData(List<QuizAttempt> quizAttempts, List<Submission> submissions) {
        YearMonth currentMonth = YearMonth.now();
        Map<YearMonth, List<Double>> scoresByMonth = new LinkedHashMap<>();
        for (int i = 5; i >= 0; i--) {
            scoresByMonth.put(currentMonth.minusMonths(i), new ArrayList<>());
        }

        for (QuizAttempt attempt : quizAttempts) {
            if (attempt.getPercentage() == null) continue;
            YearMonth ym = parseYearMonth(attempt.getAttemptDate());
            if (ym != null && scoresByMonth.containsKey(ym)) {
                scoresByMonth.get(ym).add(attempt.getPercentage().doubleValue());
            }
        }
        for (Submission sub : submissions) {
            if (sub.getScore() == null || !"Graded".equalsIgnoreCase(sub.getStatus())) continue;
            String dateStr = (sub.getEvaluatedDate() != null && !sub.getEvaluatedDate().isBlank())
                    ? sub.getEvaluatedDate()
                    : sub.getSubmittedDateRaw();
            YearMonth ym = parseYearMonth(dateStr);
            if (ym != null && scoresByMonth.containsKey(ym)) {
                scoresByMonth.get(ym).add(sub.getScore().doubleValue());
            }
        }

        List<Map<String, Object>> trend = new ArrayList<>();
        for (Map.Entry<YearMonth, List<Double>> entry : scoresByMonth.entrySet()) {
            int avg = (int) Math.round(computeAverage(entry.getValue()));
            String label = entry.getKey().getMonth().getDisplayName(TextStyle.SHORT, Locale.US);
            trend.add(Map.of("name", label, "performance", avg));
        }
        return trend;
    }

    private YearMonth parseYearMonth(String rawDate) {
        if (rawDate == null || rawDate.isBlank()) {
            return null;
        }
        String trimmed = rawDate.trim();
        if (trimmed.contains("T")) {
            try {
                return YearMonth.from(Instant.parse(trimmed).atZone(ZoneId.systemDefault()).toLocalDate());
            } catch (DateTimeParseException ignored) {
            }
            try {
                return YearMonth.from(OffsetDateTime.parse(trimmed).atZoneSameInstant(ZoneId.systemDefault()).toLocalDate());
            } catch (DateTimeParseException ignored) {
            }
            try {
                return YearMonth.from(LocalDateTime.parse(trimmed).toLocalDate());
            } catch (DateTimeParseException ignored) {
            }
        }
        if (trimmed.length() == 7 && trimmed.charAt(4) == '-') {
            try {
                return YearMonth.parse(trimmed);
            } catch (DateTimeParseException ignored) {
            }
        }
        if (trimmed.length() >= 10 && trimmed.charAt(4) == '-' && trimmed.charAt(7) == '-') {
            try {
                return YearMonth.from(LocalDate.parse(trimmed.substring(0, 10)));
            } catch (DateTimeParseException ignored) {
            }
        }
        for (DateTimeFormatter formatter : List.of(SHORT_MONTH_DAY_YEAR, LONG_MONTH_DAY_YEAR)) {
            try {
                return YearMonth.from(LocalDate.parse(trimmed, formatter));
            } catch (DateTimeParseException ignored) {
            }
        }
        return null;
    }

    private int computeAttendancePercentage(
            Optional<Student> studentOpt,
            List<QuizAttempt> quizAttempts,
            List<Submission> submissions,
            List<EventRegistration> registrations) {
        if (studentOpt.isPresent() && studentOpt.get().getProgress() != null && studentOpt.get().getProgress() > 0) {
            return Math.min(100, Math.max(0, studentOpt.get().getProgress()));
        }
        int totalActivities = quizAttempts.size() + submissions.size() + registrations.size();
        if (totalActivities == 0) {
            return 0;
        }
        long completedOnTime = quizAttempts.stream().filter(q -> q.getPercentage() != null).count()
                + submissions.stream().filter(s -> !"Late Submitted".equalsIgnoreCase(s.getStatus())).count()
                + registrations.size();
        return (int) Math.min(100, Math.round((completedOnTime * 100.0) / totalActivities));
    }

    private List<Map<String, Object>> buildMarksData(
            List<Grade> dbGrades,
            List<QuizAttempt> quizAttempts,
            List<Submission> submissions) {
        List<Map<String, Object>> marks = new ArrayList<>();
        int idx = 0;

        for (Grade g : dbGrades) {
            if (g.getPercentage() == null || g.getCourse() == null) continue;
            marks.add(Map.of(
                    "subject", abbreviateLabel(g.getCourse(), 12),
                    "score", g.getPercentage(),
                    "color", CHART_COLORS[idx % CHART_COLORS.length]
            ));
            idx++;
            if (marks.size() >= 6) break;
        }

        if (marks.isEmpty()) {
            for (QuizAttempt q : quizAttempts) {
                if (q.getPercentage() == null) continue;
                String label = q.getCourse() != null ? q.getCourse() : "Quiz";
                marks.add(Map.of(
                        "subject", abbreviateLabel(label, 12),
                        "score", q.getPercentage(),
                        "color", CHART_COLORS[idx % CHART_COLORS.length]
                ));
                idx++;
                if (marks.size() >= 6) break;
            }
        }

        if (marks.isEmpty()) {
            for (Submission s : submissions) {
                if (s.getScore() == null || !"Graded".equalsIgnoreCase(s.getStatus())) continue;
                String label = s.getAssignmentTitle() != null ? s.getAssignmentTitle() : "Assignment";
                marks.add(Map.of(
                        "subject", abbreviateLabel(label, 12),
                        "score", Math.min(100, Math.max(0, s.getScore())),
                        "color", CHART_COLORS[idx % CHART_COLORS.length]
                ));
                idx++;
                if (marks.size() >= 6) break;
            }
        }

        return marks;
    }

    private List<Map<String, Object>> buildSkillsData(
            List<Category> categories,
            List<Course> courses,
            List<Grade> dbGrades,
            List<QuizAttempt> quizAttempts) {
        Map<String, Double> courseScores = new HashMap<>();
        for (Grade g : dbGrades) {
            if (g.getCourse() != null && g.getPercentage() != null) {
                courseScores.put(g.getCourse().trim().toLowerCase(Locale.ROOT), g.getPercentage().doubleValue());
            }
        }
        for (QuizAttempt q : quizAttempts) {
            if (q.getCourse() != null && q.getPercentage() != null) {
                courseScores.merge(q.getCourse().trim().toLowerCase(Locale.ROOT), q.getPercentage().doubleValue(), (a, b) -> (a + b) / 2.0);
            }
        }

        Map<Long, List<Double>> scoresByCategoryId = new HashMap<>();
        for (Course course : courses) {
            if (course == null || !isCoursePublishedForCatalog(course)) {
                continue;
            }
            Category courseCategory = course.getCategory();
            Long categoryId = courseCategory != null ? courseCategory.getId() : null;
            String title = course.getTitle();
            if (categoryId == null || title == null) {
                continue;
            }
            Double score = courseScores.get(title.trim().toLowerCase(Locale.ROOT));
            if (score != null) {
                scoresByCategoryId.computeIfAbsent(categoryId, k -> new ArrayList<>()).add(score);
            }
        }

        List<Map<String, Object>> skills = new ArrayList<>();
        for (Category category : categories) {
            if (!isCategoryPublishedForCatalog(category)) {
                continue;
            }
            String categoryName = category.getName();
            if (categoryName == null) {
                continue;
            }
            List<Double> categoryPctScores = scoresByCategoryId.get(category.getId());
            int scaledValue = (categoryPctScores == null || categoryPctScores.isEmpty())
                    ? 0
                    : (int) Math.round(computeAverage(categoryPctScores) * 1.5);

            skills.add(Map.of(
                    "subject", abbreviateLabel(categoryName, 10),
                    "A", Math.min(150, Math.max(0, scaledValue)),
                    "fullMark", 150
            ));
            if (skills.size() >= 6) break;
        }
        return skills;
    }

    private static double computeAverage(@Nullable List<Double> values) {
        if (values == null || values.isEmpty()) {
            return 0.0;
        }
        double sum = 0.0;
        int count = 0;
        for (Double value : values) {
            if (value != null) {
                sum += value;
                count++;
            }
        }
        return count > 0 ? (sum / count) : 0.0;
    }

    private boolean isCoursePublishedForCatalog(Course course) {
        if (course == null) {
            return false;
        }
        String courseStatus = course.getStatus();
        if ("Draft".equalsIgnoreCase(courseStatus) || "Archived".equalsIgnoreCase(courseStatus)) {
            return false;
        }
        return isCategoryPublishedForCatalog(course.getCategory());
    }

    private boolean isCategoryPublishedForCatalog(Category category) {
        if (category == null || !category.isVisibleCatalog()) {
            return false;
        }
        String catStatus = category.getStatus();
        if ("Draft".equalsIgnoreCase(catStatus) || "Inactive".equalsIgnoreCase(catStatus)) {
            return false;
        }
        String publishState = category.getPublishState();
        return !"Draft".equalsIgnoreCase(publishState) && !"Archived".equalsIgnoreCase(publishState);
    }

    private double computeAverageGpa(List<Grade> grades) {
        double totalPoints = 0.0;
        int gradedCount = 0;
        for (Grade g : grades) {
            Double pts = resolveGradePoints(g.getGrade());
            if (pts != null) {
                totalPoints += pts;
                gradedCount++;
            }
        }
        return gradedCount > 0 ? totalPoints / gradedCount : 0.0;
    }

    private String computeGpaDiff(List<Grade> grades) {
        Map<String, List<Grade>> byTerm = grades.stream()
                .filter(g -> g.getSemester() != null && !g.getSemester().isBlank())
                .collect(java.util.stream.Collectors.groupingBy(
                        g -> (g.getAcademicYear() != null ? g.getAcademicYear() : "") + "|" + g.getSemester(),
                        TreeMap::new,
                        java.util.stream.Collectors.toList()
                ));
        if (byTerm.size() < 2) {
            return "0.0";
        }
        List<List<Grade>> terms = new ArrayList<>(byTerm.values());
        double prev = computeAverageGpa(terms.get(terms.size() - 2));
        double latest = computeAverageGpa(terms.get(terms.size() - 1));
        double diff = latest - prev;
        return String.format(Locale.US, "%+.2f", diff);
    }

    private Double resolveGradePoints(String letterGrade) {
        if (gradeService != null) {
            return gradeService.getPointsForGrade(letterGrade);
        }
        if (letterGrade == null) return null;
        return switch (letterGrade.trim().toUpperCase(Locale.ROOT)) {
            case "A+", "A" -> 4.0;
            case "A-" -> 3.7;
            case "B+" -> 3.3;
            case "B" -> 3.0;
            case "B-" -> 2.7;
            case "C+" -> 2.3;
            case "C" -> 2.0;
            case "D" -> 1.0;
            case "F" -> 0.0;
            default -> null;
        };
    }

    private String abbreviateLabel(String value, int maxLen) {
        String trimmed = value.trim();
        return trimmed.length() > maxLen ? trimmed.substring(0, maxLen) : trimmed;
    }

    /* ─── Roster/Directory Management Logic ─── */

    @NonNull
    private Specification<Student> getSpec(@Nullable String query, @Nullable String dept, @Nullable String batch) {
        Set<String> accessibleIds = accessResolver != null ? accessResolver.resolveAccessibleStudentIds() : null;
        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (accessibleIds != null) {
                if (accessibleIds.isEmpty()) {
                    predicates.add(cb.disjunction());
                } else {
                    predicates.add(root.get("id").in(accessibleIds));
                }
            }

            if (query != null && !query.trim().isEmpty()) {
                String searchPattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("name")), searchPattern),
                        cb.like(cb.lower(root.get("email")), searchPattern),
                        cb.like(cb.lower(root.get("course")), searchPattern)
                ));
            }

            if (dept != null && !dept.trim().isEmpty() && !"All Departments".equalsIgnoreCase(dept.trim())) {
                predicates.add(cb.equal(cb.lower(root.get("department")), dept.trim().toLowerCase(Locale.ROOT)));
            }

            if (batch != null && !batch.trim().isEmpty()) {
                predicates.add(cb.equal(cb.lower(root.get("batch")), batch.trim().toLowerCase(Locale.ROOT)));
            }

            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    public Page<Student> getStudentsPaginated(
            @Nullable String query,
            @Nullable String dept,
            @Nullable String batch,
            @NonNull Pageable pageable) {
        return studentRepository.findAll(getSpec(query, dept, batch), pageable);
    }

    public List<Student> getStudents(
            @Nullable String query,
            @Nullable String dept,
            @Nullable String batch,
            @NonNull Sort sort) {
        return studentRepository.findAll(getSpec(query, dept, batch), sort);
    }

    public List<Student> getAllStudents() {
        return studentRepository.findAll(getSpec(null, null, null));
    }

    public List<Student> getStudentsByBatch(@Nullable String batch) {
        return studentRepository.findAll(getSpec(null, null, batch));
    }

    public Optional<Student> getStudentById(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        return studentRepository.findById(id).map(student -> {
            verifyCanViewStudent(student);
            return student;
        });
    }

    @Transactional
    public Student createStudent(Student student) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN");
        if (student == null) {
            throw new BadRequestException("Student payload is required");
        }
        if (student.getName() == null || student.getName().isBlank()) {
            throw new BadRequestException("Student name is required");
        }
        if (student.getEmail() == null || student.getEmail().isBlank()) {
            throw new BadRequestException("Student email is required");
        }
        String normalizedName = student.getName().trim();
        String normalizedEmail = student.getEmail().trim().toLowerCase(Locale.ROOT);
        if (normalizedName.length() > 100) {
            throw new BadRequestException("Student name must not exceed 100 characters");
        }
        if (normalizedEmail.length() > 100) {
            throw new BadRequestException("Student email must not exceed 100 characters");
        }
        if (student.getGpa() < 0.0 || student.getGpa() > 4.0) {
            throw new BadRequestException("Student GPA must be between 0.0 and 4.0");
        }
        if (student.getStudyStreak() < 0) {
            throw new BadRequestException("Study streak cannot be negative");
        }
        if (studentRepository.findByEmailIgnoreCase(normalizedEmail).isPresent()) {
            throw new ResourceAlreadyExistsException("A student with this email already exists");
        }

        student.setName(normalizedName);
        student.setEmail(normalizedEmail);
        if (student.getId() == null || student.getId().trim().isEmpty()) {
            student.setId("s_" + UUID.randomUUID().toString().replace("-", ""));
        } else {
            student.setId(student.getId().trim());
        }
        if (student.getStatus() == null || student.getStatus().trim().isEmpty()) {
            student.setStatus("Active");
        }
        if (student.getAcademicYear() == null || student.getAcademicYear().isBlank()) {
            int currentYear = LocalDate.now().getYear();
            student.setAcademicYear(currentYear + "-" + (currentYear + 1));
        }
        if (student.getAvatar() == null || student.getAvatar().isBlank()) {
            student.setAvatar(DEFAULT_AVATAR);
        }
        try {
            return studentRepository.save(student);
        } catch (DataIntegrityViolationException ex) {
            throw new ResourceAlreadyExistsException("A student with this email or ID already exists");
        }
    }

    public Map<String, Object> getStudentStats() {
        boolean isScopedRole = AuthContextUtils.isTrainer() || AuthContextUtils.isStudent();
        if (!isScopedRole) {
            long total = 0L;
            long active = 0L;
            long completed = 0L;
            List<Object[]> rows = studentRepository.findStudentStatusAggregates();
            if (!rows.isEmpty() && rows.get(0) != null && rows.get(0).length >= 3) {
                Object[] row = rows.get(0);
                total = row[0] instanceof Number n ? n.longValue() : 0L;
                active = row[1] instanceof Number n ? n.longValue() : 0L;
                completed = row[2] instanceof Number n ? n.longValue() : 0L;
            }
            long pendingSetup = studentRepository.countStudentsWithPendingFirstLogin(LocalDateTime.now());
            long withBatches = studentRepository.countDistinctStudentsInBatches();

            Map<String, Object> stats = new LinkedHashMap<>();
            stats.put("totalStudents", total);
            stats.put("activeStudents", active);
            stats.put("completedStudents", completed);
            stats.put("pendingSetup", pendingSetup);
            stats.put("withBatches", withBatches);
            return stats;
        }

        Specification<Student> visibilitySpec = getSpec(null, null, null);
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalStudents", studentRepository.count(visibilitySpec));
        stats.put("activeStudents", studentRepository.count(visibilitySpec.and(hasStatusIgnoreCase("Active"))));
        stats.put("completedStudents", studentRepository.count(visibilitySpec.and(hasStatusIgnoreCase("Completed"))));
        return stats;
    }

    @NonNull
    private static Specification<Student> hasStatusIgnoreCase(@NonNull String status) {
        String lowerStatus = status.toLowerCase(Locale.ROOT);
        return (root, criteriaQuery, cb) -> cb.equal(cb.lower(root.get("status")), lowerStatus);
    }

    private void verifyCanViewStudent(Student student) {
        if (accessResolver == null) {
            return;
        }
        Set<String> accessibleIds = accessResolver.resolveAccessibleStudentIds();
        if (accessibleIds == null) {
            return;
        }
        boolean matchesId = accessibleIds.contains(student.getId());
        boolean matchesOwnEmail = AuthContextUtils.isStudent()
                && student.getEmail() != null
                && AuthContextUtils.getCurrentUserEmail()
                        .map(email -> email.equalsIgnoreCase(student.getEmail()))
                        .orElse(false);
        if (!matchesId && !matchesOwnEmail) {
            throw new AccessDeniedException("You do not have permission to view this student record");
        }
    }

    private record PortalTarget(String primaryId, Set<String> ids, boolean selfStudent) {}
}
