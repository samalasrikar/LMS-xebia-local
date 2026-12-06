package com.lms.backend;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lms.backend.batch.Batch;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.enrolment.CourseEnrolment;
import com.lms.backend.enrolment.CourseEnrolmentRepository;
import com.lms.backend.enrolment.EnrolmentService;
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
import com.lms.backend.progress.LessonProgress;
import com.lms.backend.progress.LessonProgressRepository;
import com.lms.backend.quiz.QuizAttempt;
import com.lms.backend.quiz.QuizAttemptRepository;
import com.lms.backend.submission.Submission;
import com.lms.backend.submission.SubmissionRepository;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.security.AppUser;
import com.lms.backend.security.AppUserRepository;
import com.lms.backend.security.PasswordResetAuditRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:lms_onboarding_test;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "app.security.seed-default-users=true",
        "app.security.seed-default-password=Xebia@2024",
        "app.security.login-rate-limit.max-attempts=4",
        "app.storage.provider=local"
})
@SuppressWarnings("null")
public class LearnerOnboardingAndEnrolmentIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private AppUserRepository appUserRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private PasswordResetAuditRepository passwordResetAuditRepository;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private CourseRepository courseRepository;
    @Autowired private BatchRepository batchRepository;
    @Autowired private CourseEnrolmentRepository courseEnrolmentRepository;
    @Autowired private EnrolmentService enrolmentService;
    @Autowired private ModuleRepository moduleRepository;
    @Autowired private SubModuleRepository subModuleRepository;
    @Autowired private ContentRepository contentRepository;
    @Autowired private LessonProgressRepository lessonProgressRepository;
    @Autowired private SubmissionRepository submissionRepository;
    @Autowired private QuizAttemptRepository quizAttemptRepository;
    @Value("${app.upload.dir:uploads}") private String uploadDir;

    private String adminToken;

    @BeforeEach
    void authenticateAdmin() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "admin@xebia.com",
                                "password", "Xebia@2024"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        this.adminToken = json.path("data").path("token").asText();
    }

    @Test
    void learnerOnboardingEnforcesPasswordSetupAuditResetStatusAndRateLimits() throws Exception {
        MvcResult createRes = mockMvc.perform(post("/api/students")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Aarav Sharma",
                                "email", "aarav.onboard@xebia.com",
                                "phoneNumber", "+91 98765-43210",
                                "department", "Cloud Engineering"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.phoneNumber").value("9876543210"))
                .andExpect(jsonPath("$.data.mustChangePassword").value(true))
                .andExpect(jsonPath("$.data.passwordSetupStatus").value("PENDING_FIRST_LOGIN"))
                .andReturn();

        String learnerId = objectMapper.readTree(createRes.getResponse().getContentAsString())
                .path("data").path("id").asText();

        // First login succeeds with normalized mobile number and flags mandatory password change
        MvcResult firstLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "9876543210",
                                "password", "9876543210"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.mustChangePassword").value(true))
                .andReturn();
        String restrictedToken = objectMapper.readTree(firstLogin.getResponse().getContentAsString())
                .path("data").path("token").asText();

        // Restricted token cannot access general LMS routes before changing password
        mockMvc.perform(get("/api/student/assignments")
                        .header("Authorization", "Bearer " + restrictedToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message", containsString("Password change required")));

        // Auth/me and logout still work
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + restrictedToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mustChangePassword").value(true));

        // Weak password is rejected
        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + restrictedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "newPassword", "short1",
                                "confirmPassword", "short1"
                        ))))
                .andExpect(status().isBadRequest());

        // Strong password change unlocks access and revokes prior restricted token
        MvcResult changeRes = mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + restrictedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "newPassword", "AaravSecure@2026",
                                "confirmPassword", "AaravSecure@2026"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.mustChangePassword").value(false))
                .andReturn();
        String fullToken = objectMapper.readTree(changeRes.getResponse().getContentAsString())
                .path("data").path("token").asText();
        assertNotEquals(restrictedToken, fullToken);

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + restrictedToken))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/student/grades")
                        .header("Authorization", "Bearer " + fullToken))
                .andExpect(status().isOk());

        // Editing learner phone number must not reset or overwrite configured password
        mockMvc.perform(put("/api/students/" + learnerId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Aarav Sharma",
                                "email", "aarav.onboard@xebia.com",
                                "phoneNumber", "9123456789",
                                "department", "Platform Engineering"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.phoneNumber").value("9123456789"))
                .andExpect(jsonPath("$.data.mustChangePassword").value(false));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "aarav.onboard@xebia.com",
                                "password", "AaravSecure@2026"
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "+91 9123456789",
                                "password", "AaravSecure@2026"
                        ))))
                .andExpect(status().isOk());

        // Admin reset generates one-time temp password, logs audit, and revokes fullToken
        MvcResult resetRes = mockMvc.perform(post("/api/students/" + learnerId + "/reset-password")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.temporaryPassword").isNotEmpty())
                .andReturn();
        String tempPwd = objectMapper.readTree(resetRes.getResponse().getContentAsString())
                .path("data").path("temporaryPassword").asText();

        assertEquals(1, passwordResetAuditRepository.findByTargetUserIdOrderByCreatedAtDesc(learnerId).size());

        mockMvc.perform(get("/api/student/grades")
                        .header("Authorization", "Bearer " + fullToken))
                .andExpect(status().isUnauthorized());

        // Expired temporary password cannot be used to log in
        AppUser learnerUser = appUserRepository.findById(learnerId).orElseThrow();
        learnerUser.setTempPasswordExpiresAt(LocalDateTime.now().minusMinutes(5));
        appUserRepository.save(learnerUser);

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "aarav.onboard@xebia.com",
                                "password", tempPwd
                        ))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message", containsString("expired")));

        // Refresh reset and verify deactivation blocks both existing tokens and login
        MvcResult resetAgain = mockMvc.perform(post("/api/students/" + learnerId + "/reset-password")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        String freshTempPwd = objectMapper.readTree(resetAgain.getResponse().getContentAsString())
                .path("data").path("temporaryPassword").asText();

        MvcResult resetLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "aarav.onboard@xebia.com",
                                "password", freshTempPwd
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String resetToken = objectMapper.readTree(resetLogin.getResponse().getContentAsString())
                .path("data").path("token").asText();

        mockMvc.perform(patch("/api/students/" + learnerId + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("active", false))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.active").value(false));

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + resetToken))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "aarav.onboard@xebia.com",
                                "password", freshTempPwd
                        ))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Account is disabled"));

        // Rate limiting rejects excessive consecutive failures
        String rateLimitEmail = "ratelimit.test@xebia.com";
        for (int i = 0; i < 4; i++) {
            mockMvc.perform(post("/api/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "email", rateLimitEmail,
                                    "password", "WrongPass@1"
                            ))))
                    .andExpect(status().isUnauthorized());
        }
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", rateLimitEmail,
                                "password", "WrongPass@1"
                        ))))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void enrolmentSyncHandlesBatchPlusDirectDeduplicationAndPreservesProgress() throws Exception {
        Category cat = new Category();
        cat.setName("Cloud Systems");
        cat.setStatus("Active");
        cat = categoryRepository.save(cat);

        Course springCourse = new Course();
        springCourse.setTitle("Spring Boot Microservices");
        springCourse.setCategory(cat);
        springCourse.setStatus("Published");
        springCourse.setActive(true);
        springCourse = courseRepository.save(springCourse);

        Course k8sCourse = new Course();
        k8sCourse.setTitle("Kubernetes Architecture");
        k8sCourse.setCategory(cat);
        k8sCourse.setStatus("Published");
        k8sCourse.setActive(true);
        k8sCourse = courseRepository.save(k8sCourse);

        MvcResult res = mockMvc.perform(post("/api/students")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Meera Nair",
                                "email", "meera.nair@xebia.com",
                                "phoneNumber", "9898989898",
                                "courseIds", List.of(springCourse.getId())
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.assignedCourses", hasSize(1)))
                .andReturn();

        String learnerId = objectMapper.readTree(res.getResponse().getContentAsString())
                .path("data").path("id").asText();

        Batch batch = new Batch();
        batch.setId("BT-SYNC-1");
        batch.setName("Batch Cloud Alpha");
        batch.setCourse("Spring Boot Microservices, Kubernetes Architecture");
        batch.setCapacity(25);
        batch.setEnrolled(1);
        batch.setStatus("Active");
        batch.setStudentIds(List.of(learnerId));
        batchRepository.save(batch);

        enrolmentService.setBatchCoursesAndSync(
                "BT-SYNC-1",
                List.of(springCourse.getId(), k8sCourse.getId()),
                List.of(),
                List.of(learnerId)
        );

        // Overlapping direct + batch assignment on Spring Boot must not duplicate rows
        List<CourseEnrolment> active = courseEnrolmentRepository.findByLearnerIdAndActiveTrue(learnerId);
        assertEquals(2, active.size());

        // Simulate progress on Kubernetes course
        CourseEnrolment k8sEnrol = courseEnrolmentRepository
                .findByLearnerIdAndCourseId(learnerId, k8sCourse.getId())
                .orElseThrow();
        k8sEnrol.setProgressPercent(60);
        k8sEnrol.setStatus(CourseEnrolment.STATUS_IN_PROGRESS);
        courseEnrolmentRepository.save(k8sEnrol);

        // Removing learner from batch revokes batch-only course (Kubernetes) but preserves direct course (Spring Boot) and progress
        enrolmentService.assignBatchesToLearner(learnerId, List.of());

        assertTrue(courseEnrolmentRepository.findByLearnerIdAndCourseId(learnerId, springCourse.getId())
                .orElseThrow().isActive());
        CourseEnrolment k8sAfterRemoval = courseEnrolmentRepository
                .findByLearnerIdAndCourseId(learnerId, k8sCourse.getId())
                .orElseThrow();
        assertFalse(k8sAfterRemoval.isActive());
        assertEquals(60, k8sAfterRemoval.getProgressPercent());

        // Re-adding batch restores active access with preserved 60% progress
        enrolmentService.assignBatchesToLearner(learnerId, List.of("BT-SYNC-1"));
        CourseEnrolment k8sRestored = courseEnrolmentRepository
                .findByLearnerIdAndCourseId(learnerId, k8sCourse.getId())
                .orElseThrow();
        assertTrue(k8sRestored.isActive());
        assertEquals(60, k8sRestored.getProgressPercent());
    }

    @Test
    void studentWorkspaceTracksLessonProgressAndProtectsMediaAndTrainerCannotMutateBatches() throws Exception {
        Category cat = new Category();
        cat.setName("DevOps Track");
        cat.setStatus("Active");
        cat = categoryRepository.save(cat);

        Course dockerCourse = new Course();
        dockerCourse.setTitle("Docker Deep Dive");
        dockerCourse.setCategory(cat);
        dockerCourse.setStatus("Published");
        dockerCourse.setActive(true);
        dockerCourse = courseRepository.save(dockerCourse);

        Course secretCourse = new Course();
        secretCourse.setTitle("Unassigned Kafka Course");
        secretCourse.setCategory(cat);
        secretCourse.setStatus("Published");
        secretCourse.setActive(true);
        secretCourse = courseRepository.save(secretCourse);

        Module mod1 = new Module();
        mod1.setTitle("Container Fundamentals");
        mod1.setCourse(dockerCourse);
        mod1.setSortOrder(1);
        mod1 = moduleRepository.save(mod1);

        SubModule sub1 = new SubModule();
        sub1.setTitle("Images and Layers");
        sub1.setModule(mod1);
        sub1.setSortOrder(1);
        sub1 = subModuleRepository.save(sub1);

        SubModule sub2 = new SubModule();
        sub2.setTitle("Compose Networks");
        sub2.setModule(mod1);
        sub2.setSortOrder(2);
        sub2 = subModuleRepository.save(sub2);

        Module secretMod = new Module();
        secretMod.setTitle("Kafka Internals");
        secretMod.setCourse(secretCourse);
        secretMod = moduleRepository.save(secretMod);

        SubModule secretSub = new SubModule();
        secretSub.setTitle("Brokers");
        secretSub.setModule(secretMod);
        secretSub = subModuleRepository.save(secretSub);

        String secretFilename = "secret-lesson-test.txt";
        Path uploadRoot = Paths.get(uploadDir).toAbsolutePath().normalize();
        Files.createDirectories(uploadRoot);
        Files.writeString(uploadRoot.resolve(secretFilename), "Protected lesson material");

        Content secretContent = new Content();
        secretContent.setTitle("Broker Notes");
        secretContent.setBlockType("pdf");
        secretContent.setPdfUrl("/uploads/" + secretFilename);
        secretContent.setSubModule(secretSub);
        contentRepository.save(secretContent);

        try {
            // Create learner enrolled ONLY in dockerCourse
            MvcResult createRes = mockMvc.perform(post("/api/students")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "name", "Rohan Kulkarni",
                                    "email", "rohan.progress@xebia.com",
                                    "phoneNumber", "9765432109",
                                    "courseIds", List.of(dockerCourse.getId())
                            ))))
                    .andExpect(status().isCreated())
                    .andReturn();
            String learnerId = objectMapper.readTree(createRes.getResponse().getContentAsString())
                    .path("data").path("id").asText();

            // First login -> change password -> get full token
            String tempToken = objectMapper.readTree(mockMvc.perform(post("/api/auth/login")
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(objectMapper.writeValueAsString(Map.of(
                                            "email", "rohan.progress@xebia.com",
                                            "password", "9765432109"
                                    ))))
                            .andExpect(status().isOk())
                            .andReturn().getResponse().getContentAsString())
                    .path("data").path("token").asText();

            String studentJwt = objectMapper.readTree(mockMvc.perform(post("/api/auth/change-password")
                                    .header("Authorization", "Bearer " + tempToken)
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(objectMapper.writeValueAsString(Map.of(
                                            "newPassword", "RohanStrong#2026",
                                            "confirmPassword", "RohanStrong#2026"
                                    ))))
                            .andExpect(status().isOk())
                            .andReturn().getResponse().getContentAsString())
                    .path("data").path("token").asText();

            // Unenrolled course workspace & lesson media are forbidden
            mockMvc.perform(get("/api/student/courses/" + secretCourse.getId() + "/workspace")
                            .header("Authorization", "Bearer " + studentJwt))
                    .andExpect(status().isForbidden());

            mockMvc.perform(get("/uploads/" + secretFilename))
                    .andExpect(status().isUnauthorized());

            mockMvc.perform(get("/uploads/" + secretFilename)
                            .header("Authorization", "Bearer " + studentJwt))
                    .andExpect(status().isForbidden());

            mockMvc.perform(get("/api/files/" + secretFilename)
                            .header("Authorization", "Bearer " + adminToken))
                    .andExpect(status().isOk());

            // Access lesson 1 -> promotes NOT_STARTED to IN_PROGRESS
            mockMvc.perform(post("/api/student/lessons/" + sub1.getId() + "/access")
                            .header("Authorization", "Bearer " + studentJwt))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.enrolmentStatus").value("IN_PROGRESS"));

            // Complete lesson 1 of 2 -> 50% IN_PROGRESS
            mockMvc.perform(post("/api/student/lessons/" + sub1.getId() + "/complete")
                            .header("Authorization", "Bearer " + studentJwt))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.completedLessons").value(1))
                    .andExpect(jsonPath("$.data.totalLessons").value(2))
                    .andExpect(jsonPath("$.data.progressPercent").value(50))
                    .andExpect(jsonPath("$.data.enrolmentStatus").value("IN_PROGRESS"));

            // Idempotent re-completion stays 50% and 1 lesson
            mockMvc.perform(post("/api/student/lessons/" + sub1.getId() + "/complete")
                            .header("Authorization", "Bearer " + studentJwt))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.completedLessons").value(1))
                    .andExpect(jsonPath("$.data.progressPercent").value(50));

            // Complete lesson 2 of 2 -> 100% COMPLETED
            mockMvc.perform(post("/api/student/lessons/" + sub2.getId() + "/complete")
                            .header("Authorization", "Bearer " + studentJwt))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.completedLessons").value(2))
                    .andExpect(jsonPath("$.data.progressPercent").value(100))
                    .andExpect(jsonPath("$.data.enrolmentStatus").value("COMPLETED"));

            // Dashboard reflects 1 enrolled, 1 completed, 100% overall progress
            mockMvc.perform(get("/api/student/dashboard")
                            .header("Authorization", "Bearer " + studentJwt))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.summary.enrolledCoursesCount").value(1))
                    .andExpect(jsonPath("$.data.summary.completedCoursesCount").value(1))
                    .andExpect(jsonPath("$.data.summary.overallProgressPercent").value(100));

            // Trainer cannot mutate batches (403)
            String trainerJwt = objectMapper.readTree(mockMvc.perform(post("/api/auth/login")
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(objectMapper.writeValueAsString(Map.of(
                                            "email", "trainer@xebia.com",
                                            "password", "Xebia@2024"
                                    ))))
                            .andExpect(status().isOk())
                            .andReturn().getResponse().getContentAsString())
                    .path("data").path("token").asText();

            mockMvc.perform(post("/api/batches")
                            .header("Authorization", "Bearer " + trainerJwt)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "name", "Trainer Created Batch"
                            ))))
                    .andExpect(status().isForbidden());

            assertEquals(100, courseEnrolmentRepository.findByLearnerIdAndCourseId(learnerId, dockerCourse.getId())
                    .orElseThrow().getProgressPercent());
        } finally {
            Files.deleteIfExists(uploadRoot.resolve(secretFilename));
        }
    }

    @Test
    void legacyLearnerWithoutAppUserRecoversSafelyViaPasswordReset() throws Exception {
        Student legacyStudent = Student.builder()
                .id("s_legacy_001")
                .name("Legacy Learner")
                .email("legacy.learner@xebia.com")
                .phoneNumber("9876598765")
                .department("Engineering")
                .status("Active")
                .progress(0)
                .gpa(0.0)
                .studyStreak(0)
                .build();
        studentRepository.saveAndFlush(legacyStudent);

        mockMvc.perform(get("/api/students/" + legacyStudent.getId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.passwordSetupStatus").value("NO_LOGIN"));

        MvcResult resetRes = mockMvc.perform(post("/api/students/" + legacyStudent.getId() + "/reset-password")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.userId").value(legacyStudent.getId()))
                .andExpect(jsonPath("$.data.temporaryPassword").isNotEmpty())
                .andReturn();
        String tempPwd = objectMapper.readTree(resetRes.getResponse().getContentAsString())
                .path("data").path("temporaryPassword").asText();

        MvcResult loginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "legacy.learner@xebia.com",
                                "password", tempPwd
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.role").value("student"))
                .andExpect(jsonPath("$.data.user.mustChangePassword").value(true))
                .andReturn();

        assertFalse(objectMapper.readTree(loginRes.getResponse().getContentAsString())
                .path("data").path("token").asText().isBlank());
    }

    @Test
    void deleteLearnerRemovesMembershipsProgressSubmissionsAttemptsAndRevokesAuth() throws Exception {
        Category cat = new Category();
        cat.setName("Delete Flow Track");
        cat.setStatus("Active");
        cat = categoryRepository.save(cat);

        Course course = new Course();
        course.setTitle("Learner Delete Course");
        course.setCategory(cat);
        course.setStatus("Published");
        course.setActive(true);
        course = courseRepository.save(course);

        Batch batch = new Batch();
        batch.setId("BT-DEL-TEST");
        batch.setName("Delete Verify Batch");
        batch.setStatus("Active");
        batch.setCapacity(20);
        batch.setEnrolled(0);
        batchRepository.save(batch);
        enrolmentService.setBatchCoursesAndSync("BT-DEL-TEST", List.of(course.getId()), List.of(), List.of());

        // Onboard dedicated test learner attached to batch
        MvcResult createRes = mockMvc.perform(post("/api/students")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Dedicated Delete Learner",
                                "email", "delete.me.learner@xebia.com",
                                "phoneNumber", "9899001122",
                                "department", "Engineering",
                                "batchIds", List.of("BT-DEL-TEST")
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String learnerId = objectMapper.readTree(createRes.getResponse().getContentAsString())
                .path("data").path("id").asText();

        // Log in as test learner (first-login password change) to acquire valid active JWT
        MvcResult tempLoginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "delete.me.learner@xebia.com",
                                "password", "9899001122"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String tempJwt = objectMapper.readTree(tempLoginRes.getResponse().getContentAsString())
                .path("data").path("token").asText();

        MvcResult changeRes = mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + tempJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", "9899001122",
                                "newPassword", "DeletePass#2026",
                                "confirmPassword", "DeletePass#2026"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String learnerJwt = objectMapper.readTree(changeRes.getResponse().getContentAsString())
                .path("data").path("token").asText();

        // Record learning activity: lesson progress, quiz attempt, submission
        lessonProgressRepository.save(LessonProgress.builder()
                .learnerId(learnerId)
                .courseId(course.getId())
                .subModuleId(999L)
                .completed(true)
                .lastAccessedAt(LocalDateTime.now())
                .build());

        QuizAttempt attempt = new QuizAttempt();
        attempt.setId("ATT-DEL-1");
        attempt.setQuizId("QZ-DEL-1");
        attempt.setStudentId(learnerId);
        attempt.setStudentName("Dedicated Delete Learner");
        attempt.setScore(5);
        attempt.setPercentage(100);
        attempt.setStatus("Pass");
        quizAttemptRepository.save(attempt);

        Submission sub = new Submission();
        sub.setId("SUB-DEL-1");
        sub.setStudentId(learnerId);
        sub.setStudentName("Dedicated Delete Learner");
        sub.setStatus("Submitted");
        submissionRepository.save(sub);

        assertEquals(1, batchRepository.findById("BT-DEL-TEST").orElseThrow().getEnrolled());

        // Non-admin (learner themselves & trainer) cannot delete learners -> 403
        mockMvc.perform(delete("/api/students/" + learnerId)
                        .header("Authorization", "Bearer " + learnerJwt))
                .andExpect(status().isForbidden());

        String trainerJwt = objectMapper.readTree(mockMvc.perform(post("/api/auth/login")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                        "email", "trainer@xebia.com",
                                        "password", "Xebia@2024"
                                ))))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString())
                .path("data").path("token").asText();

        mockMvc.perform(delete("/api/students/" + learnerId)
                        .header("Authorization", "Bearer " + trainerJwt))
                .andExpect(status().isForbidden());

        // Admin deletes learner -> 200 OK
        mockMvc.perform(delete("/api/students/" + learnerId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").value(true));

        // Deleted learner immediately vanishes from listings, batches, enrolments, progress, attempts, submissions & auth
        assertTrue(studentRepository.findById(learnerId).isEmpty());
        assertTrue(appUserRepository.findByEmailIgnoreCase("delete.me.learner@xebia.com").isEmpty());
        assertTrue(courseEnrolmentRepository.findByLearnerIdIn(List.of(learnerId)).isEmpty());
        assertTrue(lessonProgressRepository.findByLearnerIdIn(List.of(learnerId)).isEmpty());
        assertTrue(submissionRepository.findByStudentIdIn(List.of(learnerId)).isEmpty());
        assertTrue(quizAttemptRepository.findByStudentIdIn(List.of(learnerId)).isEmpty());

        Batch updatedBatch = batchRepository.findById("BT-DEL-TEST").orElseThrow();
        assertEquals(0, updatedBatch.getEnrolled());
        assertTrue(batchRepository.findBatchSummariesByStudentIdIn(List.of(learnerId)).isEmpty());
        assertTrue(batchRepository.findBatchStudentPairsByBatchIdIn(List.of("BT-DEL-TEST"))
                .stream()
                .noneMatch(row -> row.length >= 2 && learnerId.equals(row[1])));

        // Previously issued JWT & login attempts fail authentication
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + learnerJwt))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "delete.me.learner@xebia.com",
                                "password", "DeletePass#2026"
                        ))))
                .andExpect(status().isUnauthorized());
    }
}
