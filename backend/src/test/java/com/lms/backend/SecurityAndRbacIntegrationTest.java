package com.lms.backend;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lms.backend.assessment.Assessment;
import com.lms.backend.assessment.AssessmentRepository;
import com.lms.backend.batch.Batch;
import com.lms.backend.batch.BatchCourse;
import com.lms.backend.batch.BatchCourseRepository;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.enrolment.CourseEnrolment;
import com.lms.backend.enrolment.CourseEnrolmentRepository;
import com.lms.backend.event.Event;
import com.lms.backend.event.EventRepository;
import com.lms.backend.learning.category.Category;
import com.lms.backend.learning.category.CategoryRepository;
import com.lms.backend.learning.content.Content;
import com.lms.backend.learning.content.ContentRepository;
import com.lms.backend.learning.course.Course;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.learning.module.Module;
import com.lms.backend.learning.module.ModuleRepository;
import com.lms.backend.learning.submodule.SubModule;
import com.lms.backend.learning.submodule.SubModuleRepository;
import com.lms.backend.notification.Notification;
import com.lms.backend.notification.NotificationRepository;
import com.lms.backend.quiz.QuizAttempt;
import com.lms.backend.quiz.QuizAttemptRepository;
import com.lms.backend.security.AppUser;
import com.lms.backend.security.AppUserRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.student.certificate.Certificate;
import com.lms.backend.student.certificate.CertificateRepository;
import com.lms.backend.student.grade.Grade;
import com.lms.backend.student.grade.GradeRepository;
import com.lms.backend.student.resource.Resource;
import com.lms.backend.student.resource.ResourceRepository;
import com.lms.backend.trainer.Trainer;
import com.lms.backend.trainer.TrainerAssignment;
import com.lms.backend.trainer.TrainerAssignmentRepository;
import com.lms.backend.trainer.TrainerRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:lms_security_test;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "app.security.seed-default-users=true",
        "app.security.seed-default-password=Xebia@2024",
        "app.storage.provider=local"
})
@SuppressWarnings("null")
public class SecurityAndRbacIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;

    @Autowired private AppUserRepository appUserRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private QuizAttemptRepository quizAttemptRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private TrainerRepository trainerRepository;
    @Autowired private BatchRepository batchRepository;
    @Autowired private BatchCourseRepository batchCourseRepository;
    @Autowired private AssessmentRepository assessmentRepository;
    @Autowired private EventRepository eventRepository;
    @Autowired private NotificationRepository notificationRepository;
    @Autowired private GradeRepository gradeRepository;
    @Autowired private CertificateRepository certificateRepository;
    @Autowired private ResourceRepository resourceRepository;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private CourseEnrolmentRepository courseEnrolmentRepository;
    @Autowired private CourseRepository courseRepository;
    @Autowired private ModuleRepository moduleRepository;
    @Autowired private SubModuleRepository subModuleRepository;
    @Autowired private ContentRepository contentRepository;
    @Autowired private TrainerAssignmentRepository trainerAssignmentRepository;

    private String adminToken;
    private String trainerToken;
    private String studentToken;

    @BeforeEach
    void setupData() throws Exception {
        trainerAssignmentRepository.deleteAll();
        batchCourseRepository.deleteAll();
        contentRepository.deleteAll();
        subModuleRepository.deleteAll();
        moduleRepository.deleteAll();
        courseEnrolmentRepository.deleteAll();
        courseRepository.deleteAll();
        categoryRepository.deleteAll();
        gradeRepository.deleteAll();
        certificateRepository.deleteAll();
        resourceRepository.deleteAll();
        assessmentRepository.deleteAll();
        batchRepository.deleteAll();
        eventRepository.deleteAll();
        trainerRepository.deleteAll();
        studentRepository.deleteAll();

        adminToken = loginAndGetToken("admin@xebia.com", "Xebia@2024");
        trainerToken = loginAndGetToken("trainer@xebia.com", "Xebia@2024");
        studentToken = loginAndGetToken("student@xebia.com", "Xebia@2024");

        Student s4 = Student.builder()
                .id("s4").name("Alex Johnson").email("student@xebia.com")
                .department("Engineering").gpa(3.8).studyStreak(14).status("Active").progress(90).build();
        Student s99 = Student.builder()
                .id("s99").name("Other Learner").email("other@xebia.com")
                .department("Design").gpa(3.2).studyStreak(4).status("Active").progress(70).build();
        studentRepository.saveAll(List.of(s4, s99));

        Trainer t1 = new Trainer("t1", "Lead Instructor", "trainer@xebia.com", "Senior Trainer", "Engineering", 2, 20, 4.8, "Active", null);
        Trainer t2 = new Trainer("t2", "Inactive Trainer", "inactive@xebia.com", "Trainer", "Design", 1, 5, 4.0, "Inactive", null);
        trainerRepository.saveAll(List.of(t1, t2));

        Batch b1 = new Batch("BT-1", "Cohort Alpha");
        b1.setCourse("Spring Boot");
        b1.setInstructor("Lead Instructor");
        b1.setStatus("Active");
        b1.setStudentIds(List.of("s4"));
        Batch b2 = new Batch("BT-2", "Cohort Beta");
        b2.setCourse("UI Design");
        b2.setInstructor("Other Trainer");
        b2.setStatus("Active");
        b2.setStudentIds(List.of("s99"));
        batchRepository.saveAll(List.of(b1, b2));
    }

    private String loginAndGetToken(String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", email, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode root = objectMapper.readTree(res.getResponse().getContentAsString());
        return root.path("data").path("token").asText();
    }

    @Test
    void unauthenticatedRequestsAreRejectedWith401() throws Exception {
        mockMvc.perform(get("/api/batches"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/notifications"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void authLoginRejectsWrongPasswordAndMeReturnsCurrentUser() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", "student@xebia.com", "password", "wrong"))))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value("s4"))
                .andExpect(jsonPath("$.data.role").value("student"));
    }

    @Test
    void notificationsIgnoreSpoofedParamsForNonAdminsAndVerifyOwnership() throws Exception {
        Notification trainerNotif = notificationRepository.save(Notification.builder()
                .id("n_trainer_only")
                .recipientId("t1")
                .recipientRole("trainer")
                .category("system")
                .icon("Megaphone")
                .title("Trainer Secret")
                .description("Only for t1")
                .isRead(false)
                .createdAt(LocalDateTime.now())
                .build());

        // Even if student passes role=trainer&userId=t1, server scopes to authenticated s4/student
        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + studentToken)
                        .param("role", "trainer")
                        .param("userId", "t1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[*].id", not(hasItem("n_trainer_only"))));

        // Student cannot mark trainer's notification as read
        mockMvc.perform(put("/api/notifications/" + trainerNotif.getId() + "/read")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void eventCreateUpdateDeleteRestrictedToAdminAndTrainer() throws Exception {
        Event event = new Event();
        event.setId("e_test_1");
        event.setTitle("Spring Security Workshop");
        event.setDescription("Deep dive");
        event.setRegistrationDeadline(LocalDateTime.now().plusDays(5));

        mockMvc.perform(post("/api/events")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(event)))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/events")
                        .header("Authorization", "Bearer " + trainerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(event)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.createdBy").value("t1"));

        mockMvc.perform(put("/api/events/e_test_1")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("title", "Hacked"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/events/e_test_1/my-registration")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.registered").value(false));

        mockMvc.perform(get("/api/events/e_test_1/registrations")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/events/e_test_1/register")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("studentId", "s99"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/events/e_test_1/register")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.studentId").value("s4"));

        mockMvc.perform(get("/api/events/e_test_1/my-registration")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.registered").value(true));

        mockMvc.perform(delete("/api/events/e_test_1")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
    }

    @Test
    void batchesStudentsAndTrainersAreFilteredByRole() throws Exception {
        Category cat = new Category();
        cat.setName("Backend Security");
        cat.setStatus("Active");
        cat.setVisibleCatalog(true);
        cat = categoryRepository.save(cat);

        Course springCourse = new Course();
        springCourse.setTitle("Spring Boot");
        springCourse.setStatus("Published");
        springCourse.setActive(true);
        springCourse.setCategory(cat);
        springCourse = courseRepository.save(springCourse);

        Course designCourse = new Course();
        designCourse.setTitle("UI Design");
        designCourse.setStatus("Published");
        designCourse.setActive(true);
        designCourse.setCategory(cat);
        designCourse = courseRepository.save(designCourse);

        batchCourseRepository.save(BatchCourse.builder().batchId("BT-1").courseId(springCourse.getId()).build());
        batchCourseRepository.save(BatchCourse.builder().batchId("BT-2").courseId(designCourse.getId()).build());

        courseEnrolmentRepository.save(CourseEnrolment.builder()
                .learnerId("s4").courseId(springCourse.getId()).active(true).build());
        courseEnrolmentRepository.save(CourseEnrolment.builder()
                .learnerId("s99").courseId(designCourse.getId()).active(true).build());

        trainerAssignmentRepository.save(TrainerAssignment.builder()
                .trainerId("t1")
                .batchId("BT-1")
                .courseId(springCourse.getId())
                .assignedBy("admin@xebia.com")
                .build());

        // Trainer only sees BT-1 via explicit TrainerAssignment, not BT-2
        mockMvc.perform(get("/api/batches")
                        .header("Authorization", "Bearer " + trainerToken)
                        .param("all", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].id").value("BT-1"));

        // Student only sees enrolled batch BT-1 (both paginated and all) and cannot access BT-2
        mockMvc.perform(get("/api/batches")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.content[0].id").value("BT-1"));

        mockMvc.perform(get("/api/batches/BT-2")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        // Trainer only sees students in their batch (s4), not s99
        mockMvc.perform(get("/api/students")
                        .header("Authorization", "Bearer " + trainerToken)
                        .param("all", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].id").value("s4"));

        // Student cannot access s99 directly
        mockMvc.perform(get("/api/students/s99")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        // Student only sees Active trainers
        mockMvc.perform(get("/api/trainers")
                        .header("Authorization", "Bearer " + studentToken)
                        .param("all", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].id").value("t1"));
    }

    @Test
    void managerRoleIsRemovedAndAssessmentsHonorRbacAndComputeRealStats() throws Exception {
        // Legacy manager credentials/role must never be accepted or seeded
        AppUser legacyManager = AppUser.builder()
                .id("m_legacy")
                .name("Legacy Manager")
                .email("legacy.manager@xebia.com")
                .password(passwordEncoder.encode("Xebia@2024"))
                .role("MANAGER")
                .active(true)
                .build();
        appUserRepository.save(legacyManager);
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "legacy.manager@xebia.com",
                                "password", "Xebia@2024"
                        ))))
                .andExpect(status().isUnauthorized());
        appUserRepository.deleteById("m_legacy");

        mockMvc.perform(get("/api/approval-requests")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().is4xxClientError());

        // Assessments: 1 Active (80%), 1 Draft (60%) -> Student sees only Active and avgPassScore 80.0; Admin sees both and avgPassScore 70.0
        assessmentRepository.save(new Assessment("Java Quiz", "Spring Boot", 20, "30m", "80%", "Active"));
        assessmentRepository.save(new Assessment("Draft Quiz", "Spring Boot", 10, "15m", "60%", "Draft"));

        mockMvc.perform(get("/api/assessments")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.content[0].name").value("Java Quiz"));

        mockMvc.perform(get("/api/assessments/stats")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalAssessments").value(2))
                .andExpect(jsonPath("$.data.avgPassScore").value(70.0));
    }

    @Test
    void curriculumAndStudentRecordsFilterDraftsAndEnforceOwnership() throws Exception {
        Category cat = new Category();
        cat.setName("Cloud");
        cat.setStatus("Active");
        cat.setVisibleCatalog(true);
        cat = categoryRepository.save(cat);

        Course pubCourse = new Course();
        pubCourse.setTitle("Published Course");
        pubCourse.setStatus("Published");
        pubCourse.setCategory(cat);
        pubCourse = courseRepository.save(pubCourse);

        Course unenrolledCourse = new Course();
        unenrolledCourse.setTitle("Unenrolled Published Course");
        unenrolledCourse.setStatus("Published");
        unenrolledCourse.setCategory(cat);
        unenrolledCourse = courseRepository.save(unenrolledCourse);

        courseEnrolmentRepository.save(CourseEnrolment.builder()
                .learnerId("s4")
                .courseId(pubCourse.getId())
                .directAssigned(true)
                .active(true)
                .build());

        Course draftCourse = new Course();
        draftCourse.setTitle("Draft Course");
        draftCourse.setStatus("Draft");
        draftCourse.setCategory(cat);
        draftCourse = courseRepository.save(draftCourse);

        Module pubMod = new Module();
        pubMod.setTitle("Pub Mod");
        pubMod.setCourse(pubCourse);
        pubMod = moduleRepository.save(pubMod);

        Module unenrolledMod = new Module();
        unenrolledMod.setTitle("Unenrolled Mod");
        unenrolledMod.setCourse(unenrolledCourse);
        moduleRepository.save(unenrolledMod);

        Module draftMod = new Module();
        draftMod.setTitle("Draft Mod");
        draftMod.setCourse(draftCourse);
        draftMod = moduleRepository.save(draftMod);

        SubModule pubSub = new SubModule();
        pubSub.setTitle("Pub Sub");
        pubSub.setModule(pubMod);
        pubSub = subModuleRepository.save(pubSub);

        SubModule draftSub = new SubModule();
        draftSub.setTitle("Draft Sub");
        draftSub.setModule(draftMod);
        draftSub = subModuleRepository.save(draftSub);

        Content pubContent = new Content();
        pubContent.setTitle("Pub Lesson");
        pubContent.setSubModule(pubSub);
        contentRepository.save(pubContent);

        Content draftContent = new Content();
        draftContent.setTitle("Draft Lesson");
        draftContent.setSubModule(draftSub);
        contentRepository.save(draftContent);

        // Student sees only enrolled published courses & curriculum
        mockMvc.perform(get("/api/courses").header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].title").value("Published Course"));

        mockMvc.perform(get("/api/courses/" + unenrolledCourse.getId())
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/modules").header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].title").value("Pub Mod"));

        mockMvc.perform(get("/api/modules")
                        .param("courseId", String.valueOf(unenrolledCourse.getId()))
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/submodules").header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].title").value("Pub Sub"));

        mockMvc.perform(get("/api/contents").header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].title").value("Pub Lesson"));

        // Trainer cannot edit global curriculum and only sees courses assigned to Trainer's batches
        mockMvc.perform(post("/api/courses")
                        .header("Authorization", "Bearer " + trainerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Unauthorized Course",
                                "categoryId", cat.getId()
                        ))))
                .andExpect(status().isForbidden());

        // Grades, certificates, resources, student analytics
        gradeRepository.save(new Grade("s4", "Published Course", "Lead Instructor", "A", 92, "Semester 1", "2025-2026", "Completed"));
        gradeRepository.save(new Grade("s99", "Other Course", "Other Trainer", "B", 80, "Semester 1", "2025-2026", "Completed"));
        certificateRepository.save(new Certificate("LL-40001", "s4", "Cloud Pro", "Oct 10, 2025", "Course Completion", List.of("Cloud")));
        certificateRepository.save(new Certificate("LL-40099", "s99", "Other Cert", "Oct 10, 2025", "Course Completion", List.of("Design")));

        Resource pubRes = new Resource("Public PDF", "Published Course", "M1", "Lead Instructor", "1MB", "PDF", "2026-01-01", "2026-01-01", 3, "Notes", true);
        Resource draftRes = new Resource("Draft PDF", "Draft Course", "M1", "Lead Instructor", "1MB", "PDF", "2026-01-01", "2026-01-01", 0, "Secret", true);
        draftRes.setStatus("Draft");
        resourceRepository.saveAll(List.of(pubRes, draftRes));

        // Even if student passes studentId=s99, endpoint forbids accessing another student's records
        mockMvc.perform(get("/api/grades")
                        .header("Authorization", "Bearer " + studentToken)
                        .param("studentId", "s99"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/student/analytics")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.kpis.gpa").value(4.0))
                .andExpect(jsonPath("$.data.kpis.credits").doesNotExist())
                .andExpect(jsonPath("$.data.marksData[0].score").value(92));

        mockMvc.perform(get("/api/certificates")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.content[0].id").value("LL-40001"));

        mockMvc.perform(get("/api/resources")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.content[0].title").value("Public PDF"));
    }

    @Test
    void trainerCannotModifyOrDeleteOtherUsersEvents() throws Exception {
        Event adminEvent = new Event();
        adminEvent.setId("e_admin_owned");
        adminEvent.setTitle("Admin Summit");
        adminEvent.setCreatedBy("a1");
        adminEvent.setCreatedAt(LocalDateTime.now());
        eventRepository.save(adminEvent);

        mockMvc.perform(put("/api/events/e_admin_owned")
                        .header("Authorization", "Bearer " + trainerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("title", "Hijacked"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/events/e_admin_owned")
                        .header("Authorization", "Bearer " + trainerToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void submissionsAndQuizResultsEndpointsBlockStudentsAndAuthContextRejectsAnonymous() throws Exception {
        mockMvc.perform(get("/api/submissions")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/submissions/stats")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/quizzes/quiz-1/results")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/submissions")
                        .header("Authorization", "Bearer " + trainerToken))
                .andExpect(status().isOk());

        try {
            SecurityContextHolder.getContext().setAuthentication(
                    new AnonymousAuthenticationToken("key", "anonymousUser", List.of(new SimpleGrantedAuthority("ROLE_ANONYMOUS"))));
            assertThrows(AccessDeniedException.class, () -> AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN"));

            User multiRoleUser = new User("multi", "pw", List.of(
                    new SimpleGrantedAuthority("ROLE_USER"),
                    new SimpleGrantedAuthority("ROLE_TRAINER")
            ));
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(multiRoleUser, null, multiRoleUser.getAuthorities()));
            assertTrue(AuthContextUtils.hasRole("TRAINER"));
            assertTrue(AuthContextUtils.hasAnyRole("ADMIN", "TRAINER"));

            User rolelessUser = new User("plain", "pw", List.of());
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(rolelessUser, null, rolelessUser.getAuthorities()));
            assertFalse(AuthContextUtils.isStudent());
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test
    void registerReusesExistingStudentProfileByEmailAndNotificationValidationWorks() throws Exception {
        Student preCreated = Student.builder()
                .id("s_preexisting")
                .name("Pre Created")
                .email("precreated@xebia.com")
                .department("QA")
                .status("Active")
                .build();
        studentRepository.save(preCreated);

        // Public self-registration endpoint is disabled in admin-controlled LMS
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Pre Created",
                                "email", "PreCreated@xebia.com",
                                "password", "Secret@123"
                        ))))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/students")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Pre Created",
                                "email", "PreCreated@xebia.com",
                                "phoneNumber", "9876501234"
                        ))))
                .andExpect(status().isConflict());

        studentRepository.deleteById("s_preexisting");

        AppUser disabledUser = AppUser.builder()
                .id("u_disabled")
                .name("Disabled User")
                .email("disabled@xebia.com")
                .password(passwordEncoder.encode("Secret@123"))
                .role("STUDENT")
                .active(false)
                .build();
        appUserRepository.save(disabledUser);

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "disabled@xebia.com",
                                "password", "Secret@123"
                        ))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Account is disabled"));
        appUserRepository.deleteById("u_disabled");

        // Notification validation & 404 consistency
        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + studentToken)
                        .param("page", "-1"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(put("/api/notifications/nonexistent_id/read")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false));

        mockMvc.perform(post("/api/notifications")
                        .header("Authorization", "Bearer " + trainerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "recipientId", "s4",
                                "recipientRole", "invalid_role",
                                "category", "reminder",
                                "title", "Test"
                        ))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void studentAnalyticsParsesQuizDatesAndDoesNotLeakStaffProfiles() throws Exception {
        quizAttemptRepository.deleteAll();
        QuizAttempt attempt = new QuizAttempt();
        attempt.setId("att_current_month");
        attempt.setQuizId("q_1");
        attempt.setStudentId("s4");
        attempt.setStudentName("Alex Johnson");
        attempt.setCourse("Spring Security");
        attempt.setScore(9);
        attempt.setPercentage(90);
        attempt.setAttemptDate(LocalDate.now().format(DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.US)));
        attempt.setStatus("Pass");
        quizAttemptRepository.save(attempt);

        mockMvc.perform(get("/api/student/analytics")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.trendData[5].performance").value(90));

        // Staff calling without studentId must receive 400 instead of reading staff user ID
        mockMvc.perform(get("/api/student/analytics")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());

        // Staff querying unknown studentId must not leak caller's own name ("Super Admin")
        mockMvc.perform(get("/api/student/analytics")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("studentId", "unknown_student_xyz"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.insights.performanceText", not(containsString("Super Admin"))));

        // Creating a student must not fabricate GPA 3.8 or streak 14 and must enforce unique email
        mockMvc.perform(post("/api/students")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "New Learner",
                                "email", "new.learner@xebia.com",
                                "phoneNumber", "9876543210"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.gpa").value(0.0))
                .andExpect(jsonPath("$.data.studyStreak").value(0))
                .andExpect(jsonPath("$.data.mustChangePassword").value(true));

        mockMvc.perform(post("/api/students")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Duplicate Learner",
                                "email", "NEW.LEARNER@xebia.com",
                                "phoneNumber", "9876543211"
                        ))))
                .andExpect(status().isConflict());
    }

    @Test
    void courseEndpointsReturnAccurateLearnerAndModuleCounts() throws Exception {
        Category cat = new Category();
        cat.setName("Backend Architecture");
        cat.setStatus("Active");
        cat.setVisibleCatalog(true);
        cat = categoryRepository.save(cat);

        MvcResult createResult = mockMvc.perform(post("/api/courses")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Distributed Systems Architecture",
                                "description", "Core patterns for resilient distributed systems",
                                "categoryId", cat.getId(),
                                "status", "Published"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.learners").value(0))
                .andExpect(jsonPath("$.data.modulesCount").value(0))
                .andReturn();

        long courseId = objectMapper.readTree(createResult.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        mockMvc.perform(get("/api/courses/" + courseId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.learners").value(0))
                .andExpect(jsonPath("$.data.modulesCount").value(0));

        mockMvc.perform(get("/api/courses")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id==" + courseId + ")].learners").value(contains(0)))
                .andExpect(jsonPath("$.data[?(@.id==" + courseId + ")].modulesCount").value(contains(0)));

        mockMvc.perform(get("/api/dashboard/recent-courses")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id==" + courseId + ")].learners").value(contains(0)))
                .andExpect(jsonPath("$.data[?(@.id==" + courseId + ")].modulesCount").value(contains(0)));

        // Enroll students via both Student.course (mixed case + whitespace) and Batch.studentIds with overlap ("s99")
        Student s99 = studentRepository.findById("s99").orElseThrow();
        s99.setCourse("  distributed systems architecture  ");
        studentRepository.save(s99);

        Batch distBatch = new Batch("BT-DIST", "Distributed Cohort");
        distBatch.setCourse("Distributed Systems Architecture");
        distBatch.setStatus("Active");
        distBatch.setStudentIds(List.of("s4", "s99"));
        batchRepository.save(distBatch);

        Course savedCourse = courseRepository.findById(courseId).orElseThrow();
        Module m1 = new Module();
        m1.setTitle("Module 1");
        m1.setSortOrder(1);
        m1.setCourse(savedCourse);
        Module m2 = new Module();
        m2.setTitle("Module 2");
        m2.setSortOrder(2);
        m2.setCourse(savedCourse);
        moduleRepository.saveAll(List.of(m1, m2));

        mockMvc.perform(get("/api/courses/" + courseId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.learners").value(2))
                .andExpect(jsonPath("$.data.modulesCount").value(2));

        mockMvc.perform(get("/api/courses")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id==" + courseId + ")].learners").value(contains(2)))
                .andExpect(jsonPath("$.data[?(@.id==" + courseId + ")].modulesCount").value(contains(2)));

        mockMvc.perform(get("/api/dashboard/recent-courses")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id==" + courseId + ")].learners").value(contains(2)))
                .andExpect(jsonPath("$.data[?(@.id==" + courseId + ")].modulesCount").value(contains(2)));
    }

    @Test
    void courseFlagsDuplicateTimestampsVisibilityAndCategorySeoRemoval() throws Exception {
        MvcResult catRes = mockMvc.perform(multipart("/api/categories")
                        .param("name", "Enterprise Architecture")
                        .param("description", "Enterprise domain")
                        .param("status", "Active")
                        .param("publishState", "Published")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data", not(hasKey("metaTitle"))))
                .andExpect(jsonPath("$.data", not(hasKey("metaDesc"))))
                .andExpect(jsonPath("$.data", not(hasKey("focusKeyword"))))
                .andReturn();

        long categoryId = objectMapper.readTree(catRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        MvcResult createCourseRes = mockMvc.perform(post("/api/courses")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Verification Course",
                                "description", "Verifying module and flag accuracy",
                                "difficulty", "Intermediate",
                                "duration", "12 Hours",
                                "categoryId", categoryId,
                                "status", "Published"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.active").value(true))
                .andExpect(jsonPath("$.data.featured").value(false))
                .andExpect(jsonPath("$.data.rating").value(nullValue()))
                .andExpect(jsonPath("$.data.createdAt").isNotEmpty())
                .andExpect(jsonPath("$.data.updatedAt").isNotEmpty())
                .andExpect(jsonPath("$.data.modulesCount").value(0))
                .andExpect(jsonPath("$.data.learners").value(0))
                .andReturn();

        long courseId = objectMapper.readTree(createCourseRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        // Enroll student s4 in courseId so visibility flags can be verified under enrolment gating
        courseEnrolmentRepository.save(CourseEnrolment.builder()
                .learnerId("s4")
                .courseId(courseId)
                .directAssigned(true)
                .active(true)
                .build());

        // Toggle featured=true and active=false; student should not see inactive course even when enrolled
        mockMvc.perform(patch("/api/courses/" + courseId + "/flags")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "featured", true,
                                "active", false
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.featured").value(true))
                .andExpect(jsonPath("$.data.active").value(false));

        mockMvc.perform(get("/api/courses")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id==" + courseId + ")]", empty()));

        // Reactivate course; student now sees it
        mockMvc.perform(patch("/api/courses/" + courseId + "/flags")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("active", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.active").value(true))
                .andExpect(jsonPath("$.data.featured").value(true));

        mockMvc.perform(get("/api/courses")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id==" + courseId + ")]", hasSize(1)));

        // Add 1 module with 2 submodules via HTTP endpoints; modulesCount must equal 1 (not 2 or 3)
        MvcResult modRes = mockMvc.perform(post("/api/modules")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Core Module",
                                "description", "Module 1",
                                "courseId", courseId
                        ))))
                .andExpect(status().isCreated())
                .andReturn();

        long moduleId = objectMapper.readTree(modRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        mockMvc.perform(post("/api/submodules")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Submodule 1",
                                "description", "Lesson 1",
                                "moduleId", moduleId
                        ))))
                .andExpect(status().isCreated());

        MvcResult sub2Res = mockMvc.perform(post("/api/submodules")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Submodule 2",
                                "description", "Lesson 2",
                                "moduleId", moduleId
                        ))))
                .andExpect(status().isCreated())
                .andReturn();

        long sub2Id = objectMapper.readTree(sub2Res.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        mockMvc.perform(post("/api/contents")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Lesson Content",
                                "subModuleId", sub2Id,
                                "blockType", "paragraph",
                                "content", "Detailed body"
                        ))))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/courses/" + courseId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.modulesCount").value(1))
                .andExpect(jsonPath("$.data.learners").value(1));

        // Editing via PUT without flags preserves existing active=true and featured=true
        mockMvc.perform(put("/api/courses/" + courseId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Verification Course",
                                "description", "Updated description",
                                "difficulty", "Intermediate",
                                "duration", "12 Hours",
                                "categoryId", categoryId,
                                "status", "Published"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.active").value(true))
                .andExpect(jsonPath("$.data.featured").value(true));

        // Duplicating deep-copies modules/submodules/content cleanly with status=Draft, featured=false, learners=0
        MvcResult dup1Res = mockMvc.perform(post("/api/courses/" + courseId + "/duplicate")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.title").value("Verification Course (Copy)"))
                .andExpect(jsonPath("$.data.status").value("Draft"))
                .andExpect(jsonPath("$.data.featured").value(false))
                .andExpect(jsonPath("$.data.active").value(true))
                .andExpect(jsonPath("$.data.modulesCount").value(1))
                .andExpect(jsonPath("$.data.learners").value(0))
                .andReturn();

        long dup1Id = objectMapper.readTree(dup1Res.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        mockMvc.perform(get("/api/modules")
                        .param("courseId", String.valueOf(dup1Id))
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].title").value("Core Module"));

        // Second duplicate produces unique "(Copy 2)" without 409 conflict
        mockMvc.perform(post("/api/courses/" + courseId + "/duplicate")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.title").value("Verification Course (Copy 2)"))
                .andExpect(jsonPath("$.data.modulesCount").value(1));
    }
}
