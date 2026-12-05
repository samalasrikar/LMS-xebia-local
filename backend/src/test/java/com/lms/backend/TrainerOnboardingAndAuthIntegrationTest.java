package com.lms.backend;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lms.backend.batch.Batch;
import com.lms.backend.batch.BatchCourse;
import com.lms.backend.batch.BatchCourseRepository;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.enrolment.CourseEnrolmentRepository;
import com.lms.backend.enrolment.EnrolmentService;
import com.lms.backend.learning.category.Category;
import com.lms.backend.learning.category.CategoryRepository;
import com.lms.backend.learning.course.Course;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.security.AppUser;
import com.lms.backend.security.AppUserRepository;
import com.lms.backend.security.PasswordResetAuditRepository;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentRepository;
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
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;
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
        "spring.datasource.url=jdbc:h2:mem:lms_trainer_onboarding_test;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "app.security.seed-default-users=true",
        "app.security.seed-default-password=Xebia@2024",
        "app.security.jwt-secret=xebia-enterprise-lms-integration-test-secret-key-2026-secure-min-len",
        "app.security.temp-password-expiry-hours=48",
        "app.security.rate-limit.enabled=false",
        "app.storage.provider=local"
})
@SuppressWarnings("null")
class TrainerOnboardingAndAuthIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private CourseRepository courseRepository;
    @Autowired private BatchRepository batchRepository;
    @Autowired private BatchCourseRepository batchCourseRepository;
    @Autowired private CourseEnrolmentRepository courseEnrolmentRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private TrainerRepository trainerRepository;
    @Autowired private TrainerAssignmentRepository trainerAssignmentRepository;
    @Autowired private AppUserRepository appUserRepository;
    @Autowired private PasswordResetAuditRepository passwordResetAuditRepository;
    @Autowired private EnrolmentService enrolmentService;

    private Course assignedCourse;
    private Course unassignedCourse;
    private Batch assignedBatch;
    private Batch otherBatch;
    private Student assignedLearner;
    private Student otherLearner;

    @BeforeEach
    void setupCurriculumAndBatches() {
        trainerAssignmentRepository.deleteAll();
        passwordResetAuditRepository.deleteAll();
        courseEnrolmentRepository.deleteAll();
        batchCourseRepository.deleteAll();
        batchRepository.deleteAll();
        trainerRepository.deleteAll();
        appUserRepository.findAll().forEach(user -> {
            if (!"admin@xebia.com".equalsIgnoreCase(user.getEmail())) {
                appUserRepository.delete(user);
            }
        });
        studentRepository.deleteAll();
        courseRepository.deleteAll();
        categoryRepository.deleteAll();

        Category cat = new Category();
        cat.setName("Backend Engineering");
        cat.setStatus("Active");
        cat = categoryRepository.save(cat);

        assignedCourse = new Course();
        assignedCourse.setTitle("Spring Boot Microservices");
        assignedCourse.setCategory(cat);
        assignedCourse.setStatus("Published");
        assignedCourse.setActive(true);
        assignedCourse = courseRepository.save(assignedCourse);

        unassignedCourse = new Course();
        unassignedCourse.setTitle("Internal Admin Governance");
        unassignedCourse.setCategory(cat);
        unassignedCourse.setStatus("Published");
        unassignedCourse.setActive(true);
        unassignedCourse = courseRepository.save(unassignedCourse);

        String assignedLearnerId = "STU-BATCH-A1";
        assignedLearner = studentRepository.save(Student.builder()
                .id(assignedLearnerId)
                .name("Alice Batch Learner")
                .email("alice.batch@xebia.com")
                .phoneNumber("9988776655")
                .status("Active")
                .build());

        String otherLearnerId = "STU-BATCH-B1";
        otherLearner = studentRepository.save(Student.builder()
                .id(otherLearnerId)
                .name("Bob Other Learner")
                .email("bob.other@xebia.com")
                .phoneNumber("9988776644")
                .status("Active")
                .build());

        String assignedBatchId = "BT-TRN-01";
        Batch batchA = new Batch(assignedBatchId, "Java Cloud Cohort");
        batchA.setName("Java Cloud Cohort");
        batchA.setStatus("Active");
        batchA.setStudentIds(List.of(assignedLearnerId));
        assignedBatch = batchRepository.save(batchA);

        String otherBatchId = "BT-TRN-02";
        Batch batchB = new Batch(otherBatchId, "Unassigned Cohort");
        batchB.setName("Unassigned Cohort");
        batchB.setStatus("Active");
        batchB.setStudentIds(List.of(otherLearnerId));
        otherBatch = batchRepository.save(batchB);

        batchCourseRepository.save(BatchCourse.builder()
                .batchId(assignedBatchId)
                .courseId(assignedCourse.getId())
                .build());
        batchCourseRepository.save(BatchCourse.builder()
                .batchId(otherBatchId)
                .courseId(unassignedCourse.getId())
                .build());

        enrolmentService.assignBatchesToLearner(assignedLearnerId, List.of(assignedBatchId));
        enrolmentService.assignBatchesToLearner(otherLearnerId, List.of(otherBatchId));
    }

    private String login(String identifier, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", identifier,
                                "password", password
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode root = objectMapper.readTree(result.getResponse().getContentAsString());
        return root.path("data").path("token").asText();
    }

    @Test
    void trainerOnboardedWithPhoneInitialPasswordMustChangeOnFirstLoginAndIsStrictlyScoped() throws Exception {
        String adminToken = login("admin@xebia.com", "Xebia@2024");

        // Validation: missing phone or invalid phone rejected cleanly
        mockMvc.perform(post("/api/trainers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "No Phone Trainer",
                                "email", "nophone@xebia.com"
                        ))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/trainers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Bad Phone Trainer",
                                "email", "badphone@xebia.com",
                                "phoneNumber", "12345"
                        ))))
                .andExpect(status().isBadRequest());

        // Create trainer independently with +91 prefix (must start with 0 batches, 0 courses, 0 assignments)
        MvcResult createResult = mockMvc.perform(post("/api/trainers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Demo Trainer",
                                "email", "demo.trainer@xebia.com",
                                "phoneNumber", "+91 98765-43210",
                                "specialization", "Cloud Native Java",
                                "batchIds", List.of(assignedBatch.getId())
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.phoneNumber").value("9876543210"))
                .andExpect(jsonPath("$.data.systemRole").value("TRAINER"))
                .andExpect(jsonPath("$.data.role").value("Trainer"))
                .andExpect(jsonPath("$.data.specialization").value("Cloud Native Java"))
                .andExpect(jsonPath("$.data.active").value(true))
                .andExpect(jsonPath("$.data.mustChangePassword").value(true))
                .andExpect(jsonPath("$.data.passwordSetupStatus").value("PENDING_FIRST_LOGIN"))
                .andExpect(jsonPath("$.data.canEditCourseContent").value(false))
                .andExpect(jsonPath("$.data.courses").value(0))
                .andExpect(jsonPath("$.data.learners").value(0))
                .andExpect(jsonPath("$.data.assignmentsCount").value(0))
                .andExpect(jsonPath("$.data.batches", hasSize(0)))
                .andExpect(jsonPath("$.data.assignedCourses", hasSize(0)))
                .andReturn();

        String trainerId = objectMapper.readTree(createResult.getResponse().getContentAsString())
                .path("data").path("id").asText();

        // Admin explicitly binds (trainerId, assignedBatch, assignedCourse)
        mockMvc.perform(put("/api/trainers/" + trainerId + "/assignments/batch/" + assignedBatch.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "courseIds", List.of(assignedCourse.getId())
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalAssignmentsCount").value(1));

        mockMvc.perform(get("/api/trainers/" + trainerId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.courses").value(1))
                .andExpect(jsonPath("$.data.learners").value(1))
                .andExpect(jsonPath("$.data.batches", hasSize(1)))
                .andExpect(jsonPath("$.data.batches[0].id").value(assignedBatch.getId()))
                .andExpect(jsonPath("$.data.assignedCourses", hasSize(1)))
                .andExpect(jsonPath("$.data.assignedCourses[0].id").value(assignedCourse.getId()));

        // Duplicate email or mobile conflicts (409)
        mockMvc.perform(post("/api/trainers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Dup Email",
                                "email", "DEMO.TRAINER@xebia.com",
                                "phoneNumber", "9123456789"
                        ))))
                .andExpect(status().isConflict());

        mockMvc.perform(post("/api/trainers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Dup Phone",
                                "email", "unique.trainer@xebia.com",
                                "phoneNumber", "9876543210"
                        ))))
                .andExpect(status().isConflict());

        // First login succeeds with email OR normalized mobile using initial 10-digit phone password
        MvcResult firstLoginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "9876543210",
                                "password", "9876543210"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.role").value("trainer"))
                .andExpect(jsonPath("$.data.user.homeRoute").value("/trainer"))
                .andExpect(jsonPath("$.data.user.mustChangePassword").value(true))
                .andExpect(jsonPath("$.data.user.passwordChangedAt").value(nullValue()))
                .andReturn();
        String restrictedToken = objectMapper.readTree(firstLoginRes.getResponse().getContentAsString())
                .path("data").path("token").asText();

        // While mustChangePassword=true, protected APIs are blocked with 403
        mockMvc.perform(get("/api/batches")
                        .header("Authorization", "Bearer " + restrictedToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message", containsString("Password change required")));

        mockMvc.perform(get("/api/courses")
                        .header("Authorization", "Bearer " + restrictedToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + restrictedToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mustChangePassword").value(true));

        // Reject weak password (<12 chars), letters-only password (no digit), and mismatched confirmation
        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + restrictedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", "9876543210",
                                "newPassword", "Short123",
                                "confirmPassword", "Short123"
                        ))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + restrictedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", "9876543210",
                                "newPassword", "LettersOnlyPassword!",
                                "confirmPassword", "LettersOnlyPassword!"
                        ))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + restrictedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", "9876543210",
                                "newPassword", "Trainer@2026Strong!",
                                "confirmPassword", "Mismatch@2026Strong!"
                        ))))
                .andExpect(status().isBadRequest());

        // Valid permanent password change unlocks Trainer portal and rotates tokenVersion
        MvcResult changePwdRes = mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + restrictedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", "9876543210",
                                "newPassword", "Trainer@2026Strong!",
                                "confirmPassword", "Trainer@2026Strong!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.mustChangePassword").value(false))
                .andExpect(jsonPath("$.data.user.passwordChangedAt").value(notNullValue()))
                .andExpect(jsonPath("$.data.user.homeRoute").value("/trainer"))
                .andReturn();
        String fullToken = objectMapper.readTree(changePwdRes.getResponse().getContentAsString())
                .path("data").path("token").asText();
        assertNotEquals(restrictedToken, fullToken);

        // Old token invalidated immediately, and new /me reflects persisted passwordChangedAt
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + restrictedToken))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + fullToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.passwordChangedAt").value(notNullValue()));

        // Regular active user cannot bypass currentPassword verification on /api/auth/change-password
        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + fullToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "newPassword", "BypassAttempt@2026!",
                                "confirmPassword", "BypassAttempt@2026!"
                        ))))
                .andExpect(status().isBadRequest());

        // Trainer sees only assigned batch, assigned course, and learners in assigned batch
        mockMvc.perform(get("/api/batches")
                        .header("Authorization", "Bearer " + fullToken)
                        .param("all", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].id", hasItem(assignedBatch.getId())))
                .andExpect(jsonPath("$.data[*].id", not(hasItem(otherBatch.getId()))));

        mockMvc.perform(get("/api/courses")
                        .header("Authorization", "Bearer " + fullToken)
                        .param("all", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].title", hasItem("Spring Boot Microservices")))
                .andExpect(jsonPath("$.data[*].title", not(hasItem("Internal Admin Governance"))));

        mockMvc.perform(get("/api/students")
                        .header("Authorization", "Bearer " + fullToken)
                        .param("all", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].id", hasItem(assignedLearner.getId())))
                .andExpect(jsonPath("$.data[*].id", not(hasItem(otherLearner.getId()))));

        // Trainer cannot access Admin user-management or audit endpoints
        mockMvc.perform(post("/api/trainers")
                        .header("Authorization", "Bearer " + fullToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Blocked Trainer",
                                "email", "blocked@xebia.com",
                                "phoneNumber", "9111111111"
                        ))))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/trainers/" + trainerId + "/password-reset-audits")
                        .header("Authorization", "Bearer " + fullToken))
                .andExpect(status().isForbidden());

        // Admin profile reflects COMPLETED password setup
        mockMvc.perform(get("/api/trainers/" + trainerId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mustChangePassword").value(false))
                .andExpect(jsonPath("$.data.passwordSetupStatus").value("COMPLETED"));
    }

    @Test
    void adminPhoneEditPreservesPasswordAndResetOrDeactivateWorksAcrossTrainerLifecycle() throws Exception {
        String adminToken = login("admin@xebia.com", "Xebia@2024");

        MvcResult createResult = mockMvc.perform(post("/api/trainers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Lifecycle Trainer",
                                "email", "lifecycle.trainer@xebia.com",
                                "phoneNumber", "9811122233",
                                "specialization", "DevOps"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String trainerId = objectMapper.readTree(createResult.getResponse().getContentAsString())
                .path("data").path("id").asText();

        // Complete initial password change
        String restrictedToken = login("lifecycle.trainer@xebia.com", "9811122233");
        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + restrictedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", "9811122233",
                                "newPassword", "PermanentTrainer#2026",
                                "confirmPassword", "PermanentTrainer#2026"
                        ))))
                .andExpect(status().isOk());

        // Admin updates phone number independently; password MUST remain unchanged
        mockMvc.perform(put("/api/trainers/" + trainerId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Lifecycle Trainer Updated",
                                "email", "lifecycle.trainer@xebia.com",
                                "phoneNumber", "9822233344",
                                "specialization", "Kubernetes & DevOps"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.phoneNumber").value("9822233344"))
                .andExpect(jsonPath("$.data.mustChangePassword").value(false))
                .andExpect(jsonPath("$.data.batches", hasSize(0)));

        // Admin binds explicit teaching assignment
        mockMvc.perform(put("/api/trainers/" + trainerId + "/assignments/batch/" + assignedBatch.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "courseIds", List.of(assignedCourse.getId())
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/trainers/" + trainerId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.batches[0].id").value(assignedBatch.getId()));

        String trainerToken = login("9822233344", "PermanentTrainer#2026");

        // Admin resets temporary password -> invalidates active JWT and creates audit entry
        MvcResult resetRes = mockMvc.perform(post("/api/trainers/" + trainerId + "/reset-password")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.temporaryPassword").isNotEmpty())
                .andReturn();
        String tempPassword = objectMapper.readTree(resetRes.getResponse().getContentAsString())
                .path("data").path("temporaryPassword").asText();

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + trainerToken))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/trainers/" + trainerId + "/password-reset-audits")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].action").value("ADMIN_TEMP_PASSWORD_RESET"));

        // Trainer logs in using generated temp password and must change again
        MvcResult tempLoginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "lifecycle.trainer@xebia.com",
                                "password", tempPassword
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.mustChangePassword").value(true))
                .andExpect(jsonPath("$.data.user.passwordChangedAt").value(notNullValue()))
                .andReturn();
        String tempToken = objectMapper.readTree(tempLoginRes.getResponse().getContentAsString())
                .path("data").path("token").asText();

        MvcResult changeAgainRes = mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + tempToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", tempPassword,
                                "newPassword", "SecondPermanent#2026",
                                "confirmPassword", "SecondPermanent#2026"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String postResetToken = objectMapper.readTree(changeAgainRes.getResponse().getContentAsString())
                .path("data").path("token").asText();

        // Admin deactivates trainer -> active JWT rejected and login refused
        mockMvc.perform(patch("/api/trainers/" + trainerId + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("active", false))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.active").value(false))
                .andExpect(jsonPath("$.data.status").value("Inactive"));

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + postResetToken))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "lifecycle.trainer@xebia.com",
                                "password", "SecondPermanent#2026"
                        ))))
                .andExpect(status().isUnauthorized());

        // Reactivate -> login works cleanly without forcing an unnecessary password change
        mockMvc.perform(patch("/api/trainers/" + trainerId + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("active", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.active").value(true));

        String reactivatedToken = login("lifecycle.trainer@xebia.com", "SecondPermanent#2026");
        assertFalse(reactivatedToken.isBlank());
        assertEquals("COMPLETED",
                objectMapper.readTree(mockMvc.perform(get("/api/trainers/" + trainerId)
                                        .header("Authorization", "Bearer " + adminToken))
                                .andReturn().getResponse().getContentAsString())
                        .path("data").path("passwordSetupStatus").asText());

        // Expired temporary password check
        MvcResult expiredResetRes = mockMvc.perform(post("/api/trainers/" + trainerId + "/reset-password")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        String expiredTempPwd = objectMapper.readTree(expiredResetRes.getResponse().getContentAsString())
                .path("data").path("temporaryPassword").asText();
        AppUser trainerAccount = appUserRepository.findById(trainerId).orElseThrow();
        trainerAccount.setTempPasswordExpiresAt(LocalDateTime.now().minusHours(1));
        appUserRepository.save(trainerAccount);

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "lifecycle.trainer@xebia.com",
                                "password", expiredTempPwd
                        ))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message", containsString("expired")));

        mockMvc.perform(get("/api/trainers/" + trainerId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.passwordSetupStatus").value("EXPIRED"));

        assertTrue(appUserRepository.findById(trainerId).orElseThrow().isMustChangePassword());
    }

    @Test
    void legacyTrainerWithoutAppUserRecoversSafelyViaPasswordResetPreservingIdAndBatches() throws Exception {
        String adminToken = login("admin@xebia.com", "Xebia@2024");

        // Simulate a legacy admin-created trainer profile persisted before AppUser provisioning existed
        String legacyTrainerId = "t_1796303816527";
        Trainer legacyTrainer = new Trainer();
        legacyTrainer.setId(legacyTrainerId);
        legacyTrainer.setName("Legacy Trainer Profile");
        legacyTrainer.setEmail("legacy.trainer@xebia.com");
        legacyTrainer.setPhoneNumber("8008076124");
        legacyTrainer.setSpecialization("Architecture");
        legacyTrainer.setRole("Trainer");
        legacyTrainer.setDept("Engineering");
        legacyTrainer.setStatus("Active");
        legacyTrainer.setCourses(0);
        legacyTrainer.setLearners(0);
        legacyTrainer.setRating(0.0);
        trainerRepository.saveAndFlush(legacyTrainer);

        trainerAssignmentRepository.save(TrainerAssignment.builder()
                .trainerId(legacyTrainerId)
                .batchId(assignedBatch.getId())
                .courseId(assignedCourse.getId())
                .assignedBy("admin@xebia.com")
                .build());

        assertFalse(appUserRepository.findById(legacyTrainerId).isPresent());

        mockMvc.perform(get("/api/trainers/" + legacyTrainerId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.passwordSetupStatus").value("NO_LOGIN"))
                .andExpect(jsonPath("$.data.batches", hasSize(1)))
                .andExpect(jsonPath("$.data.courses").value(1));

        // Direct login fails until provisioned cleanly
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "legacy.trainer@xebia.com",
                                "password", "8008076124"
                        ))))
                .andExpect(status().isUnauthorized());

        // Admin provisions missing AppUser via secure reset-password workflow, preserving exact trainer ID & batches
        MvcResult provisionRes = mockMvc.perform(post("/api/trainers/" + legacyTrainerId + "/reset-password")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.userId").value(legacyTrainerId))
                .andExpect(jsonPath("$.data.email").value("legacy.trainer@xebia.com"))
                .andExpect(jsonPath("$.data.temporaryPassword").isNotEmpty())
                .andReturn();
        String tempPassword = objectMapper.readTree(provisionRes.getResponse().getContentAsString())
                .path("data").path("temporaryPassword").asText();

        assertEquals(legacyTrainerId, appUserRepository.findByEmailIgnoreCase("legacy.trainer@xebia.com")
                .orElseThrow().getId());
        assertEquals("TRAINER", appUserRepository.findById(legacyTrainerId).orElseThrow().getRole());

        mockMvc.perform(get("/api/trainers/" + legacyTrainerId + "/password-reset-audits")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].action").value("ADMIN_LEGACY_ACCOUNT_RECOVERY"));

        // Authenticate using normalized mobile number + one-time temporary password
        MvcResult firstLoginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "+91 8008076124",
                                "password", tempPassword
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.role").value("trainer"))
                .andExpect(jsonPath("$.data.user.homeRoute").value("/trainer"))
                .andExpect(jsonPath("$.data.user.mustChangePassword").value(true))
                .andExpect(jsonPath("$.data.user.passwordChangedAt").value(nullValue()))
                .andReturn();
        String tempJwt = objectMapper.readTree(firstLoginRes.getResponse().getContentAsString())
                .path("data").path("token").asText();

        // Set permanent password
        MvcResult pwdChangeRes = mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + tempJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", tempPassword,
                                "newPassword", "LegacyRecovered#2026",
                                "confirmPassword", "LegacyRecovered#2026"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.mustChangePassword").value(false))
                .andExpect(jsonPath("$.data.user.homeRoute").value("/trainer"))
                .andReturn();
        String fullJwt = objectMapper.readTree(pwdChangeRes.getResponse().getContentAsString())
                .path("data").path("token").asText();

        // Preserved batch, course, and learner scoping works immediately
        mockMvc.perform(get("/api/batches")
                        .header("Authorization", "Bearer " + fullJwt)
                        .param("all", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].id", hasItem(assignedBatch.getId())))
                .andExpect(jsonPath("$.data[*].id", not(hasItem(otherBatch.getId()))));

        mockMvc.perform(get("/api/students")
                        .header("Authorization", "Bearer " + fullJwt)
                        .param("all", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].id", hasItem(assignedLearner.getId())))
                .andExpect(jsonPath("$.data[*].id", not(hasItem(otherLearner.getId()))));
    }

    @Test
    void adminDeleteTrainerUnassignsBatchesAndRemovesLoginWhileNonAdminsAreForbidden() throws Exception {
        String adminToken = login("admin@xebia.com", "Xebia@2024");

        MvcResult createRes = mockMvc.perform(post("/api/trainers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Deletable Trainer",
                                "email", "deletable.trainer@xebia.com",
                                "phoneNumber", "9876543219",
                                "specialization", "Testing"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String trainerId = objectMapper.readTree(createRes.getResponse().getContentAsString())
                .path("data").path("id").asText();

        mockMvc.perform(put("/api/trainers/" + trainerId + "/assignments/batch/" + assignedBatch.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "courseIds", List.of(assignedCourse.getId())
                        ))))
                .andExpect(status().isOk());

        String trainerRestrictedJwt = login("deletable.trainer@xebia.com", "9876543219");
        MvcResult changePwdRes = mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + trainerRestrictedJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", "9876543219",
                                "newPassword", "DeletableTrainer#2026",
                                "confirmPassword", "DeletableTrainer#2026"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String trainerJwt = objectMapper.readTree(changePwdRes.getResponse().getContentAsString())
                .path("data").path("token").asText();

        // Trainers cannot delete trainers (403)
        mockMvc.perform(delete("/api/trainers/" + trainerId)
                        .header("Authorization", "Bearer " + trainerJwt))
                .andExpect(status().isForbidden());

        // Admin deletes trainer -> unassigns batch cleanly (batch preserved), removes trainer & linked AppUser
        mockMvc.perform(delete("/api/trainers/" + trainerId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").value(true));

        assertFalse(trainerRepository.findById(trainerId).isPresent());
        assertFalse(appUserRepository.findByEmailIgnoreCase("deletable.trainer@xebia.com").isPresent());
        assertEquals(0, trainerAssignmentRepository.findByTrainerIdAndActiveTrue(trainerId).size());

        Batch updatedBatch = batchRepository.findById("BT-TRN-01").orElseThrow();
        assertEquals(null, updatedBatch.getTrainerId());
        assertEquals(null, updatedBatch.getInstructor());

        // Removed trainer can no longer authenticate or use existing JWT
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + trainerJwt))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "deletable.trainer@xebia.com",
                                "password", "DeletableTrainer#2026"
                        ))))
                .andExpect(status().isUnauthorized());

        // Subsequent delete returns 404
        mockMvc.perform(delete("/api/trainers/" + trainerId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNotFound());
    }
}
