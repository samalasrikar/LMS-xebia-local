package com.lms.backend;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lms.backend.assignment.AssignmentRepository;
import com.lms.backend.batch.BatchCourseRepository;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.enrolment.CourseEnrolment;
import com.lms.backend.enrolment.CourseEnrolmentRepository;
import com.lms.backend.learning.category.Category;
import com.lms.backend.learning.category.CategoryRepository;
import com.lms.backend.learning.content.ContentRepository;
import com.lms.backend.learning.course.Course;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.learning.module.ModuleRepository;
import com.lms.backend.learning.submodule.SubModuleRepository;
import com.lms.backend.security.AppUserRepository;
import com.lms.backend.security.PasswordResetAuditRepository;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentRepository;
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

import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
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
        "spring.datasource.url=jdbc:h2:mem:lms_trainer_assignment_arch_test;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "app.security.seed-default-users=true",
        "app.security.seed-default-password=Xebia@2024",
        "app.security.jwt-secret=xebia-enterprise-lms-integration-test-secret-key-2026-secure-min-len",
        "app.security.rate-limit.enabled=false",
        "app.storage.provider=local"
})
@SuppressWarnings("null")
class TrainerBatchCourseAssignmentIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private CourseRepository courseRepository;
    @Autowired private ModuleRepository moduleRepository;
    @Autowired private SubModuleRepository subModuleRepository;
    @Autowired private ContentRepository contentRepository;
    @Autowired private AssignmentRepository assignmentRepository;
    @Autowired private BatchRepository batchRepository;
    @Autowired private BatchCourseRepository batchCourseRepository;
    @Autowired private CourseEnrolmentRepository courseEnrolmentRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private TrainerRepository trainerRepository;
    @Autowired private TrainerAssignmentRepository trainerAssignmentRepository;
    @Autowired private PasswordResetAuditRepository passwordResetAuditRepository;
    @Autowired private AppUserRepository appUserRepository;

    private String adminToken;
    private Course course1;
    private Course course2;
    private Course course3;
    private Course course4;
    private Student learnerShared;
    private Student learnerCourse2Only;
    private Student learnerBatchBOnly;

    @BeforeEach
    void setupFixture() throws Exception {
        assignmentRepository.deleteAll();
        contentRepository.deleteAll();
        subModuleRepository.deleteAll();
        moduleRepository.deleteAll();
        trainerAssignmentRepository.deleteAll();
        passwordResetAuditRepository.deleteAll();
        courseEnrolmentRepository.deleteAll();
        batchCourseRepository.deleteAll();
        batchRepository.deleteAll();
        trainerRepository.deleteAll();
        appUserRepository.findAll().forEach(u -> {
            if (!"admin@xebia.com".equalsIgnoreCase(u.getEmail())) {
                appUserRepository.delete(u);
            }
        });
        studentRepository.deleteAll();
        courseRepository.deleteAll();
        categoryRepository.deleteAll();

        adminToken = login("admin@xebia.com", "Xebia@2024");

        Category category = new Category();
        category.setName("Enterprise Cloud");
        category.setStatus("Active");
        category.setVisibleCatalog(true);
        category = categoryRepository.save(category);

        course1 = saveCourse("Java & Spring Boot", category);
        course2 = saveCourse("React & TypeScript", category);
        course3 = saveCourse("Kubernetes & DevOps", category);
        course4 = saveCourse("System Design", category);

        learnerShared = saveStudent("STU-SHARED", "Shared Learner", "shared.learner@xebia.com", "9810000001");
        learnerCourse2Only = saveStudent("STU-C2ONLY", "React Only Learner", "react.only@xebia.com", "9810000002");
        learnerBatchBOnly = saveStudent("STU-BATCHB", "DevOps Batch B Learner", "batchb.only@xebia.com", "9810000003");
    }

    private Course saveCourse(String title, Category category) {
        Course course = new Course();
        course.setTitle(title);
        course.setCategory(category);
        course.setStatus("Published");
        course.setActive(true);
        return courseRepository.save(course);
    }

    private Student saveStudent(String id, String name, String email, String phone) {
        return studentRepository.save(Student.builder()
                .id(id)
                .name(name)
                .email(email)
                .phoneNumber(phone)
                .status("Active")
                .build());
    }

    private String onboardAndActivateTrainer(String name, String email, String phone) throws Exception {
        MvcResult createRes = mockMvc.perform(post("/api/trainers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", name,
                                "email", email,
                                "phoneNumber", phone,
                                "specialization", "Engineering"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.batches", hasSize(0)))
                .andExpect(jsonPath("$.data.assignedCourses", hasSize(0)))
                .andExpect(jsonPath("$.data.assignmentsCount").value(0))
                .andExpect(jsonPath("$.data.canEditCourseContent").value(false))
                .andReturn();

        return objectMapper.readTree(createRes.getResponse().getContentAsString())
                .path("data").path("id").asText();
    }

    private String loginWithPasswordChange(String email, String initialPhone, String permanentPassword) throws Exception {
        String restrictedJwt = login(email, initialPhone);
        MvcResult changeRes = mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + restrictedJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", initialPhone,
                                "newPassword", permanentPassword,
                                "confirmPassword", permanentPassword
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(changeRes.getResponse().getContentAsString())
                .path("data").path("token").asText();
    }

    private String login(String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", password
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString())
                .path("data").path("token").asText();
    }

    @Test
    void trainerBatchCourseIsolationCoTrainersAndCourseRemovalProtection() throws Exception {
        // 1. Onboard Trainers independently (0 batches, 0 courses, 0 assignments by default)
        String trainerAId = onboardAndActivateTrainer("Trainer Alpha", "trainer.a@xebia.com", "9820000001");
        String trainerBId = onboardAndActivateTrainer("Trainer Beta", "trainer.b@xebia.com", "9820000002");
        String trainerCId = onboardAndActivateTrainer("Trainer Gamma", "trainer.c@xebia.com", "9820000003");

        String trainerAJwt = loginWithPasswordChange("trainer.a@xebia.com", "9820000001", "TrainerAlpha#2026");
        String trainerBJwt = loginWithPasswordChange("trainer.b@xebia.com", "9820000002", "TrainerBeta#2026");

        // 2. Create Batch A (Course 1, Course 2) and Batch B (Course 1, Course 3) independently of single trainer
        mockMvc.perform(post("/api/batches")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "id", "BT-ALPHA",
                                "name", "Batch A",
                                "status", "Active",
                                "courseIds", List.of(course1.getId(), course2.getId()),
                                "studentIds", List.of(learnerShared.getId(), learnerCourse2Only.getId())
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.unassignedCourseCount").value(2));

        mockMvc.perform(post("/api/batches")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "id", "BT-BETA",
                                "name", "Batch B",
                                "status", "Active",
                                "courseIds", List.of(course1.getId(), course3.getId()),
                                "studentIds", List.of(learnerBatchBOnly.getId())
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.unassignedCourseCount").value(2));

        // Ensure learner enrolments reflect selective course enrolment inside Batch A (only learnerShared has active Course 1 enrolment; learnerCourse2Only is inactive in Course 1)
        List<CourseEnrolment> deactivated = courseEnrolmentRepository.findAll().stream()
                .filter(e -> (e.getLearnerId().equals(learnerCourse2Only.getId())
                        || e.getLearnerId().equals(learnerBatchBOnly.getId()))
                        && course1.getId().equals(e.getCourseId()))
                .peek(e -> e.setActive(false))
                .toList();
        courseEnrolmentRepository.saveAll(deactivated);

        // 3. Assign Trainer A -> (Batch A, Course 1) and (Batch B, Course 1)
        mockMvc.perform(put("/api/trainers/" + trainerAId + "/assignments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "batches", List.of(
                                        Map.of("batchId", "BT-ALPHA", "courseIds", List.of(course1.getId())),
                                        Map.of("batchId", "BT-BETA", "courseIds", List.of(course1.getId()))
                                )
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.assignedBatchesCount").value(2))
                .andExpect(jsonPath("$.data.uniqueCoursesCount").value(1))
                .andExpect(jsonPath("$.data.totalAssignmentsCount").value(2));

        // Assign Trainer B -> (Batch A, Course 2) ONLY
        mockMvc.perform(put("/api/trainers/" + trainerBId + "/assignments/batch/BT-ALPHA")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "courseIds", List.of(course2.getId())
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalAssignmentsCount").value(1));

        // Co-trainer: assign Trainer C alongside Trainer A on (Batch A, Course 1) via batch-course endpoint
        mockMvc.perform(put("/api/batches/BT-ALPHA/courses/" + course1.getId() + "/trainers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "trainerIds", List.of(trainerAId, trainerCId)
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.courses[?(@.courseId==" + course1.getId() + ")].trainerCount", hasItem(2)));

        // Re-submitting duplicate assignment remains idempotent and violates no unique constraint
        mockMvc.perform(put("/api/batches/BT-ALPHA/courses/" + course1.getId() + "/trainers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "trainerIds", List.of(trainerAId, trainerCId)
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.courses[?(@.courseId==" + course1.getId() + ")].trainerCount", hasItem(2)));

        // Direct course without batch or non-batch course rejected (400)
        mockMvc.perform(put("/api/trainers/" + trainerAId + "/assignments/batch/%20")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("courseIds", List.of(course1.getId())))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(put("/api/trainers/" + trainerAId + "/assignments/batch/BT-ALPHA")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("courseIds", List.of(course3.getId())))))
                .andExpect(status().isBadRequest());

        // Legacy deprecated PUT /api/trainers/{id}/batches returns 400
        mockMvc.perform(put("/api/trainers/" + trainerAId + "/batches")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("batchIds", List.of("BT-ALPHA")))))
                .andExpect(status().isBadRequest());

        // 4. Verify Trainer A sees ONLY Course 1 across Batch A and Batch B (never Course 2 or Course 3)
        mockMvc.perform(get("/api/courses")
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].id").value(course1.getId()));

        mockMvc.perform(get("/api/batches")
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .param("all", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.data[?(@.id=='BT-ALPHA')].courses[*].id", containsInAnyOrder(course1.getId().intValue())))
                .andExpect(jsonPath("$.data[?(@.id=='BT-BETA')].courses[*].id", containsInAnyOrder(course1.getId().intValue())));

        // Verify Trainer A sees ONLY learners intersecting (Batch A/B, Course 1) -> learnerShared only, NOT learnerCourse2Only or learnerBatchBOnly
        mockMvc.perform(get("/api/students")
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .param("all", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].id").value(learnerShared.getId()))
                .andExpect(jsonPath("$.data[0].assignedCourses[*].id", containsInAnyOrder(course1.getId().intValue())));

        // Verify Trainer B sees ONLY Batch A, Course 2, and both Course 2 learners (learnerShared + learnerCourse2Only)
        mockMvc.perform(get("/api/courses")
                        .header("Authorization", "Bearer " + trainerBJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].id").value(course2.getId()));

        mockMvc.perform(get("/api/students")
                        .header("Authorization", "Bearer " + trainerBJwt)
                        .param("all", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].id", containsInAnyOrder(learnerShared.getId(), learnerCourse2Only.getId())))
                .andExpect(jsonPath("$.data[*].id", not(hasItem(learnerBatchBOnly.getId()))));

        // 5. Adding Course 4 to Batch A must NOT auto-assign Trainer A or Trainer B
        mockMvc.perform(put("/api/batches/BT-ALPHA")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Batch A",
                                "status", "Active",
                                "courseIds", List.of(course1.getId(), course2.getId(), course4.getId()),
                                "studentIds", List.of(learnerShared.getId(), learnerCourse2Only.getId())
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.unassignedCourseCount").value(1));

        mockMvc.perform(get("/api/courses")
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].id").value(course1.getId()));

        // 6. Assessment scoping: Trainer A can create assignment for (Batch A, Course 1), forbidden on (Batch A, Course 2)
        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Spring Lab",
                                "courseId", String.valueOf(course1.getId()),
                                "course", course1.getTitle(),
                                "scope", "Specific Batches",
                                "batch", "BT-ALPHA",
                                "status", "Active"
                        ))))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Unauthorized React Lab",
                                "courseId", String.valueOf(course2.getId()),
                                "course", course2.getTitle(),
                                "scope", "Specific Batches",
                                "batch", "BT-ALPHA",
                                "status", "Active"
                        ))))
                .andExpect(status().isForbidden());

        // 7. Removing Course 2 from Batch A without confirmation returns 409 Conflict listing affected assignment
        mockMvc.perform(put("/api/batches/BT-ALPHA")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Batch A",
                                "status", "Active",
                                "courseIds", List.of(course1.getId(), course4.getId()),
                                "studentIds", List.of(learnerShared.getId(), learnerCourse2Only.getId())
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.data.affectedAssignments[0].courseId").value(course2.getId()));

        // Confirming removal revokes Trainer B's assignment cleanly
        mockMvc.perform(put("/api/batches/BT-ALPHA")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Batch A",
                                "status", "Active",
                                "courseIds", List.of(course1.getId(), course4.getId()),
                                "studentIds", List.of(learnerShared.getId(), learnerCourse2Only.getId()),
                                "confirmRemoveAssignedCourses", true
                        ))))
                .andExpect(status().isOk());

        assertEquals(0, trainerAssignmentRepository
                .findByTrainerIdAndActiveTrue(trainerBId).size());
    }

    @Test
    void contentEditPermissionIsDecoupledFromTeachingAndScopedToAssignedCourses() throws Exception {
        String trainerId = onboardAndActivateTrainer("Content Trainer", "content.trainer@xebia.com", "9830000001");

        mockMvc.perform(post("/api/batches")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "id", "BT-CONTENT",
                                "name", "Content Batch",
                                "status", "Active",
                                "courseIds", List.of(course1.getId(), course2.getId())
                        ))))
                .andExpect(status().isCreated());

        // Assign trainer to teach Course 1 ONLY (default canEditCourseContent = false)
        mockMvc.perform(put("/api/trainers/" + trainerId + "/assignments/batch/BT-CONTENT")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "courseIds", List.of(course1.getId())
                        ))))
                .andExpect(status().isOk());

        String trainerJwt = loginWithPasswordChange("content.trainer@xebia.com", "9830000001", "ContentTrainer#2026");

        // Teaching Course 1 does NOT grant module/submodule/content editing permission (403)
        mockMvc.perform(post("/api/modules")
                        .header("Authorization", "Bearer " + trainerJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Unauthorized Module",
                                "description", "Should fail without PERM_COURSE_CONTENT_EDIT",
                                "courseId", course1.getId()
                        ))))
                .andExpect(status().isForbidden());

        // Admin explicitly grants canEditCourseContent = true
        mockMvc.perform(patch("/api/trainers/" + trainerId + "/content-permission")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("canEditCourseContent", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.canEditCourseContent").value(true));

        // Prior token revoked due to tokenVersion increment; fresh login receives updated claim & authority
        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + trainerJwt))
                .andExpect(status().isUnauthorized());

        String editorJwt = login("content.trainer@xebia.com", "ContentTrainer#2026");
        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + editorJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.canEditCourseContent").value(true));

        // Now allowed to author modules, submodules, and content ONLY on taught Course 1
        MvcResult modRes = mockMvc.perform(post("/api/modules")
                        .header("Authorization", "Bearer " + editorJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Spring Security Module",
                                "description", "Scoped content",
                                "courseId", course1.getId()
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long moduleId = objectMapper.readTree(modRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        MvcResult subRes = mockMvc.perform(post("/api/submodules")
                        .header("Authorization", "Bearer " + editorJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "JWT Filter Submodule",
                                "description", "Lesson",
                                "moduleId", moduleId
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long subModuleId = objectMapper.readTree(subRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        mockMvc.perform(post("/api/contents")
                        .header("Authorization", "Bearer " + editorJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Filter Chain Diagram",
                                "subModuleId", subModuleId,
                                "blockType", "paragraph",
                                "content", "Details"
                        ))))
                .andExpect(status().isCreated());

        // Still forbidden from editing unassigned Course 2 modules
        mockMvc.perform(post("/api/modules")
                        .header("Authorization", "Bearer " + editorJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Cross-Course Breach Module",
                                "description", "Must fail",
                                "courseId", course2.getId()
                        ))))
                .andExpect(status().isForbidden());

        // Top-level course creation and deletion remain strictly ADMIN-only
        mockMvc.perform(post("/api/courses")
                        .header("Authorization", "Bearer " + editorJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "New Unauthorized Course",
                                "categoryId", course1.getCategory().getId()
                        ))))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/courses/" + course1.getId())
                        .header("Authorization", "Bearer " + editorJwt))
                .andExpect(status().isForbidden());
    }
}
