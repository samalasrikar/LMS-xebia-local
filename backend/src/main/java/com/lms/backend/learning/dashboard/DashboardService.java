package com.lms.backend.learning.dashboard;

import com.lms.backend.enrolment.CourseEnrolmentRepository;
import com.lms.backend.learning.category.CategoryRepository;
import com.lms.backend.learning.content.ContentRepository;
import com.lms.backend.learning.course.Course;
import com.lms.backend.learning.course.CourseMapper;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.learning.course.CourseService;
import com.lms.backend.learning.course.dto.CourseResponse;
import com.lms.backend.learning.dashboard.dto.DashboardStatsResponse;
import com.lms.backend.learning.dashboard.dto.EnrollmentAnalyticsResponse;
import com.lms.backend.learning.module.ModuleRepository;
import com.lms.backend.learning.submodule.SubModuleRepository;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.trainer.TrainerRepository;
import jakarta.persistence.EntityManager;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class DashboardService {

    private final CategoryRepository categoryRepository;
    private final CourseRepository courseRepository;
    private final ModuleRepository moduleRepository;
    private final SubModuleRepository submoduleRepository;
    private final ContentRepository contentRepository;
    private final CourseMapper courseMapper;
    private final ObjectProvider<CourseService> courseServiceProvider;
    private final ObjectProvider<StudentRepository> studentRepositoryProvider;
    private final ObjectProvider<TrainerRepository> trainerRepositoryProvider;
    private final ObjectProvider<CourseEnrolmentRepository> courseEnrolmentRepositoryProvider;
    private final ObjectProvider<EntityManager> entityManagerProvider;

    public DashboardService(
            CategoryRepository categoryRepository,
            CourseRepository courseRepository,
            ModuleRepository moduleRepository,
            SubModuleRepository submoduleRepository,
            ContentRepository contentRepository,
            CourseMapper courseMapper,
            ObjectProvider<CourseService> courseServiceProvider,
            ObjectProvider<StudentRepository> studentRepositoryProvider,
            ObjectProvider<TrainerRepository> trainerRepositoryProvider,
            ObjectProvider<CourseEnrolmentRepository> courseEnrolmentRepositoryProvider,
            ObjectProvider<EntityManager> entityManagerProvider) {
        this.categoryRepository = categoryRepository;
        this.courseRepository = courseRepository;
        this.moduleRepository = moduleRepository;
        this.submoduleRepository = submoduleRepository;
        this.contentRepository = contentRepository;
        this.courseMapper = courseMapper;
        this.courseServiceProvider = courseServiceProvider;
        this.studentRepositoryProvider = studentRepositoryProvider;
        this.trainerRepositoryProvider = trainerRepositoryProvider;
        this.courseEnrolmentRepositoryProvider = courseEnrolmentRepositoryProvider;
        this.entityManagerProvider = entityManagerProvider;
    }

    public DashboardStatsResponse getDashboardStats() {
        DashboardStatsResponse response = new DashboardStatsResponse();
        EntityManager em = entityManagerProvider.getIfAvailable();
        if (em != null) {
            Object singleRow = em.createNativeQuery(
                    "SELECT "
                            + "(SELECT COUNT(*) FROM categories), "
                            + "(SELECT COUNT(*) FROM courses), "
                            + "(SELECT COUNT(*) FROM modules), "
                            + "(SELECT COUNT(*) FROM sub_modules), "
                            + "(SELECT COUNT(*) FROM contents), "
                            + "(SELECT COUNT(*) FROM students), "
                            + "(SELECT COUNT(*) FROM course_enrolments WHERE active = true), "
                            + "(SELECT COUNT(*) FROM trainers)")
                    .getSingleResult();
            if (singleRow instanceof Object[] row && row.length >= 8) {
                response.setTotalCategories(toLong(row[0]));
                response.setTotalCourses(toLong(row[1]));
                response.setTotalModules(toLong(row[2]));
                response.setTotalSubmodules(toLong(row[3]));
                response.setTotalContents(toLong(row[4]));
                response.setTotalStudents(toLong(row[5]));
                response.setTotalEnrollments(toLong(row[6]));
                response.setTotalInstructors(toLong(row[7]));
                return response;
            }
        }

        response.setTotalCategories(categoryRepository.count());
        response.setTotalCourses(courseRepository.count());
        response.setTotalModules(moduleRepository.count());
        response.setTotalSubmodules(submoduleRepository.count());
        response.setTotalContents(contentRepository.count());

        StudentRepository studentRepo = studentRepositoryProvider.getIfAvailable();
        CourseEnrolmentRepository enrolmentRepo = courseEnrolmentRepositoryProvider.getIfAvailable();
        TrainerRepository trainerRepo = trainerRepositoryProvider.getIfAvailable();

        response.setTotalStudents(studentRepo != null ? studentRepo.count() : 0L);
        response.setTotalEnrollments(enrolmentRepo != null ? enrolmentRepo.countByActiveTrue() : 0L);
        response.setTotalInstructors(trainerRepo != null ? trainerRepo.count() : 0L);

        return response;
    }

    private static long toLong(Object val) {
        return val instanceof Number num ? num.longValue() : 0L;
    }

    public List<CourseResponse> getRecentCourses() {
        List<Course> recentCourses = courseRepository.findRecentWithCategory(PageRequest.of(0, 5));
        CourseService courseService = courseServiceProvider.getIfAvailable();
        if (courseService != null) {
            return courseService.toEnrichedResponses(recentCourses);
        }
        return recentCourses.stream().map(courseMapper::toResponse).toList();
    }

    public List<EnrollmentAnalyticsResponse> getEnrollmentAnalytics(String period) {
        CourseEnrolmentRepository enrolmentRepo = courseEnrolmentRepositoryProvider.getIfAvailable();
        List<LocalDateTime> timestamps = enrolmentRepo != null
                ? enrolmentRepo.findActiveEnrolledTimestamps()
                : List.of();

        if ("Weekly".equalsIgnoreCase(period)) {
            LocalDate today = LocalDate.now();
            Map<String, Long> weekBuckets = new LinkedHashMap<>();
            List<LocalDate> weekStarts = new ArrayList<>(4);
            for (int w = 3; w >= 0; w--) {
                LocalDate start = today.minusWeeks(w).minusDays(6);
                weekStarts.add(start);
                weekBuckets.put("Week " + (4 - w), 0L);
            }
            for (LocalDateTime ts : timestamps) {
                LocalDate d = ts.toLocalDate();
                for (int i = 0; i < weekStarts.size(); i++) {
                    LocalDate start = weekStarts.get(i);
                    LocalDate end = start.plusDays(6);
                    if (!d.isBefore(start) && !d.isAfter(end)) {
                        String key = "Week " + (i + 1);
                        weekBuckets.put(key, weekBuckets.get(key) + 1);
                        break;
                    }
                }
            }
            List<EnrollmentAnalyticsResponse> result = new ArrayList<>(weekBuckets.size());
            for (Map.Entry<String, Long> entry : weekBuckets.entrySet()) {
                result.add(new EnrollmentAnalyticsResponse(entry.getKey(), entry.getValue()));
            }
            return result;
        }

        YearMonth currentMonth = YearMonth.now();
        Map<YearMonth, Long> monthCounts = new LinkedHashMap<>();
        for (int i = 5; i >= 0; i--) {
            monthCounts.put(currentMonth.minusMonths(i), 0L);
        }
        for (LocalDateTime ts : timestamps) {
            YearMonth ym = YearMonth.from(ts);
            if (monthCounts.containsKey(ym)) {
                monthCounts.put(ym, monthCounts.get(ym) + 1);
            }
        }
        List<EnrollmentAnalyticsResponse> monthly = new ArrayList<>(monthCounts.size());
        for (Map.Entry<YearMonth, Long> entry : monthCounts.entrySet()) {
            String label = entry.getKey().getMonth().getDisplayName(TextStyle.SHORT, Locale.ENGLISH);
            monthly.add(new EnrollmentAnalyticsResponse(label, entry.getValue()));
        }
        return monthly;
    }
}
