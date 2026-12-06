package com.lms.backend;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lms.backend.assignment.Assignment;
import com.lms.backend.assignment.AssignmentRepository;
import com.lms.backend.batch.BatchCourseRepository;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.enrolment.CourseEnrolmentRepository;
import com.lms.backend.learning.category.Category;
import com.lms.backend.learning.category.CategoryRepository;
import com.lms.backend.learning.course.Course;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.notification.NotificationRepository;
import com.lms.backend.quiz.Quiz;
import com.lms.backend.quiz.QuizAttempt;
import com.lms.backend.quiz.QuizAttemptRepository;
import com.lms.backend.quiz.QuizRepository;
import com.lms.backend.security.AppUserRepository;
import com.lms.backend.security.PasswordResetAuditRepository;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.submission.Submission;
import com.lms.backend.submission.SubmissionRepository;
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

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:lms_submission_filtering_test;DB_CLOSE_DELAY=-1",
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
class SubmissionAssignmentFilteringIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private CourseRepository courseRepository;
    @Autowired private AssignmentRepository assignmentRepository;
    @Autowired private SubmissionRepository submissionRepository;
    @Autowired private QuizAttemptRepository quizAttemptRepository;
    @Autowired private QuizRepository quizRepository;
    @Autowired private BatchRepository batchRepository;
    @Autowired private BatchCourseRepository batchCourseRepository;
    @Autowired private CourseEnrolmentRepository courseEnrolmentRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private TrainerRepository trainerRepository;
    @Autowired private TrainerAssignmentRepository trainerAssignmentRepository;
    @Autowired private PasswordResetAuditRepository passwordResetAuditRepository;
    @Autowired private AppUserRepository appUserRepository;
    @Autowired private NotificationRepository notificationRepository;

    private String adminToken;
    private String trainerAJwt;
    private String trainerBJwt;
    private Course courseSpring;
    private Course courseReact;
    private Course courseCloud;

    @BeforeEach
    void setupFixture() throws Exception {
        notificationRepository.deleteAll();
        submissionRepository.deleteAll();
        quizAttemptRepository.deleteAll();
        quizRepository.deleteAll();
        assignmentRepository.deleteAll();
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
        category.setName("Fullstack Engineering");
        category.setStatus("Active");
        category.setVisibleCatalog(true);
        category = categoryRepository.save(category);

        courseSpring = saveCourse("Java and Spring Boot", category);
        courseReact = saveCourse("React and TypeScript", category);
        courseCloud = saveCourse("AWS Cloud Fundamentals", category);

        saveStudent("STU-ALICE-01", "Alice Sharma", "alice@xebia.com", "9810000101");
        saveStudent("STU-BOB-02", "Bob Verma", "bob@xebia.com", "9810000102");
        saveStudent("STU-CAROL-03", "Carol Patel", "carol@xebia.com", "9810000103");

        String trainerAId = createTrainer("Trainer Alpha", "alpha.trainer@xebia.com", "9820000101");
        String trainerBId = createTrainer("Trainer Beta", "beta.trainer@xebia.com", "9820000102");
        trainerAJwt = activateAndLogin("alpha.trainer@xebia.com", "9820000101", "TrainerA#2026");
        trainerBJwt = activateAndLogin("beta.trainer@xebia.com", "9820000102", "TrainerB#2026");

        mockMvc.perform(post("/api/batches")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "id", "BT-ALPHA",
                                "name", "Batch Alpha",
                                "status", "Active",
                                "courseIds", List.of(courseSpring.getId(), courseReact.getId()),
                                "studentIds", List.of("STU-ALICE-01", "STU-BOB-02")
                        ))))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/batches")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "id", "BT-BETA",
                                "name", "Batch Beta",
                                "status", "Active",
                                "courseIds", List.of(courseSpring.getId(), courseCloud.getId()),
                                "studentIds", List.of("STU-CAROL-03")
                        ))))
                .andExpect(status().isCreated());

        // Trainer A teaches Spring & React in Batch Alpha
        mockMvc.perform(put("/api/trainers/" + trainerAId + "/assignments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "batches", List.of(Map.of(
                                        "batchId", "BT-ALPHA",
                                        "courseIds", List.of(courseSpring.getId(), courseReact.getId())
                                ))
                        ))))
                .andExpect(status().isOk());

        // Trainer B teaches Spring & Cloud in Batch Beta ONLY
        mockMvc.perform(put("/api/trainers/" + trainerBId + "/assignments")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "batches", List.of(Map.of(
                                        "batchId", "BT-BETA",
                                        "courseIds", List.of(courseSpring.getId(), courseCloud.getId())
                                ))
                        ))))
                .andExpect(status().isOk());

        // Assignment 1: React dashboard targeted to individual student STU-ALICE-01 (0 submissions)
        Assignment reactEmpty = buildAssignment(
                "ASN-REACT-EMPTY",
                "Develop a Type-Safe Task Analytics Dashboard in React",
                courseReact,
                "STU-ALICE-01",
                "Individual Students",
                100
        );
        assignmentRepository.save(reactEmpty);

        // Assignment 2: Spring API targeted to Batch Alpha (2 submissions, one with legacy STU- batch value)
        Assignment springBatch = buildAssignment(
                "ASN-SPRING-BATCH",
                "Build a Spring Data JPA Order & Inventory REST API",
                courseSpring,
                "BT-ALPHA",
                "Specific Batches",
                100
        );
        assignmentRepository.save(springBatch);

        saveSubmission("SUB-1", springBatch, "STU-ALICE-01", "Alice Sharma", "STU-ALICE-01", "Graded", 88, "2026-12-01");
        saveSubmission("SUB-2", springBatch, "STU-BOB-02", "Bob Verma", "Batch Alpha", "Submitted", null, "2026-12-02");

        // Assignment 3: Spring shared across Entire Course (submissions in BOTH Batch Alpha and Batch Beta)
        Assignment springEntire = buildAssignment(
                "ASN-SPRING-ALL",
                "Microservices Resilience Workshop",
                courseSpring,
                "All Batches",
                "Entire Course",
                100
        );
        assignmentRepository.save(springEntire);

        saveSubmission("SUB-3", springEntire, "STU-ALICE-01", "Alice Sharma", "Batch Alpha", "Graded", 94, "2026-12-03");
        saveSubmission("SUB-4", springEntire, "STU-CAROL-03", "Carol Patel", "Batch Beta", "Submitted", null, "2026-12-04");

        // Quizzes to verify course+batch isolation in View Quiz Results
        Quiz quizSpringAll = new Quiz();
        quizSpringAll.setId("QZ-SPRING-ALL");
        quizSpringAll.setName("Spring Boot Mastery Quiz");
        quizSpringAll.setCourseId(String.valueOf(courseSpring.getId()));
        quizSpringAll.setCourse(courseSpring.getTitle());
        quizSpringAll.setScope("Entire Course");
        quizSpringAll.setBatch("All Batches");
        quizSpringAll.setStatus("Published");
        quizSpringAll.setQuestionsCount(10);
        quizSpringAll.setDuration(20);
        quizSpringAll.setPassingMarks(6);
        quizRepository.save(quizSpringAll);

        saveAttempt("ATT-ALPHA", "QZ-SPRING-ALL", "STU-ALICE-01", "Alice Sharma", courseSpring.getTitle(), "Batch Alpha", 9, 90);
        saveAttempt("ATT-BETA", "QZ-SPRING-ALL", "STU-CAROL-03", "Carol Patel", courseSpring.getTitle(), "Batch Beta", 8, 80);

        Quiz quizCloudBeta = new Quiz();
        quizCloudBeta.setId("QZ-CLOUD-BETA");
        quizCloudBeta.setName("AWS IAM Quiz");
        quizCloudBeta.setCourseId(String.valueOf(courseCloud.getId()));
        quizCloudBeta.setCourse(courseCloud.getTitle());
        quizCloudBeta.setScope("Specific Batches");
        quizCloudBeta.setBatch("BT-BETA");
        quizCloudBeta.setStatus("Published");
        quizCloudBeta.setQuestionsCount(5);
        quizCloudBeta.setDuration(10);
        quizCloudBeta.setPassingMarks(3);
        quizRepository.save(quizCloudBeta);

        saveAttempt("ATT-CLOUD", "QZ-CLOUD-BETA", "STU-CAROL-03", "Carol Patel", courseCloud.getTitle(), "Batch Beta", 5, 100);
    }

    @Test
    void viewSubmissionsFilteringEmptyStateStatsPaginationAndBatchDisplay() throws Exception {
        // 1. Assignments list resolves STU- IDs to real batch names and accurate counts
        mockMvc.perform(get("/api/assignments")
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id=='ASN-REACT-EMPTY')].batchDisplay", hasItem("Batch Alpha")))
                .andExpect(jsonPath("$.data[?(@.id=='ASN-REACT-EMPTY')].batchDisplay", hasItem(not(containsString("STU-")))))
                .andExpect(jsonPath("$.data[?(@.id=='ASN-REACT-EMPTY')].targetStudentCount", hasItem(1)))
                .andExpect(jsonPath("$.data[?(@.id=='ASN-SPRING-BATCH')].batchDisplay", hasItem("Batch Alpha")))
                .andExpect(jsonPath("$.data[?(@.id=='ASN-SPRING-BATCH')].targetStudentCount", hasItem(2)))
                .andExpect(jsonPath("$.data[?(@.id=='ASN-SPRING-ALL')].batchDisplay", hasItem("Batch Alpha")))
                .andExpect(jsonPath("$.data[?(@.id=='ASN-SPRING-ALL')].targetStudentCount", hasItem(2)));

        // 2. Filtering submissions by ASN-SPRING-BATCH returns ONLY its 2 submissions and hydrates STU- batch
        mockMvc.perform(get("/api/submissions")
                        .param("assignmentId", "ASN-SPRING-BATCH")
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.data[*].assignmentId", hasItem("ASN-SPRING-BATCH")))
                .andExpect(jsonPath("$.data[*].id", not(hasItem("SUB-3"))))
                .andExpect(jsonPath("$.data[?(@.id=='SUB-1')].batch", hasItem("Batch Alpha")));

        // 3. Server-side pagination respects assignmentId filter
        mockMvc.perform(get("/api/submissions")
                        .param("assignmentId", "ASN-SPRING-BATCH")
                        .param("page", "0")
                        .param("size", "1")
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content", hasSize(1)))
                .andExpect(jsonPath("$.data.totalElements").value(2))
                .andExpect(jsonPath("$.data.totalPages").value(2));

        // 4. Empty assignment returns 0 submissions (never falls back to all submissions)
        mockMvc.perform(get("/api/submissions")
                        .param("assignmentId", "ASN-REACT-EMPTY")
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(0)));

        // 5. Summary stats respect active assignmentId filter (and optional includeSubmittedKeys + q/status)
        mockMvc.perform(get("/api/submissions/stats")
                        .param("assignmentId", "ASN-SPRING-BATCH")
                        .param("includeSubmittedKeys", "true")
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(2))
                .andExpect(jsonPath("$.data.pending").value(1))
                .andExpect(jsonPath("$.data.graded").value(1))
                .andExpect(jsonPath("$.data.average").value("88%"))
                .andExpect(jsonPath("$.data.submittedKeys", hasSize(2)))
                .andExpect(jsonPath("$.data.submittedKeys", hasItem("ASN-SPRING-BATCH::STU-ALICE-01")))
                .andExpect(jsonPath("$.data.submittedKeys", hasItem("ASN-SPRING-BATCH::STU-BOB-02")));

        mockMvc.perform(get("/api/submissions/stats")
                        .param("assignmentId", "ASN-SPRING-BATCH")
                        .param("status", "Graded")
                        .param("q", "Alice")
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.pending").value(0))
                .andExpect(jsonPath("$.data.graded").value(1))
                .andExpect(jsonPath("$.data.average").value("88%"))
                .andExpect(jsonPath("$.data.submittedKeys").doesNotExist());

        mockMvc.perform(get("/api/submissions/stats")
                        .param("assignmentId", "ASN-REACT-EMPTY")
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(0))
                .andExpect(jsonPath("$.data.pending").value(0))
                .andExpect(jsonPath("$.data.graded").value(0))
                .andExpect(jsonPath("$.data.average").value("N/A"));

        // 6. Course filter scopes submissions accurately
        mockMvc.perform(get("/api/submissions")
                        .param("courseId", String.valueOf(courseReact.getId()))
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(0)));

        mockMvc.perform(get("/api/submissions")
                        .param("courseId", String.valueOf(courseSpring.getId()))
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(3)));
    }

    @Test
    void trainerBatchCourseAuthorizationPreventsTamperedFiltersAndCrossBatchLeakage() throws Exception {
        // 1. Entire Course assignment returns ONLY trainer's own batch learners (never other batch learners)
        mockMvc.perform(get("/api/submissions")
                        .param("assignmentId", "ASN-SPRING-ALL")
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].studentId").value("STU-ALICE-01"));

        mockMvc.perform(get("/api/submissions")
                        .param("assignmentId", "ASN-SPRING-ALL")
                        .header("Authorization", "Bearer " + trainerBJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].studentId").value("STU-CAROL-03"));

        // 2. Trainer B tampering URL query params for Batch Alpha assignments, batchId, or React course gets 403
        mockMvc.perform(get("/api/submissions")
                        .param("assignmentId", "ASN-REACT-EMPTY")
                        .header("Authorization", "Bearer " + trainerBJwt))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/submissions")
                        .param("assignmentId", "ASN-SPRING-BATCH")
                        .header("Authorization", "Bearer " + trainerBJwt))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/submissions/stats")
                        .param("assignmentId", "ASN-SPRING-BATCH")
                        .header("Authorization", "Bearer " + trainerBJwt))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/submissions")
                        .param("batchId", "BT-ALPHA")
                        .header("Authorization", "Bearer " + trainerBJwt))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/submissions")
                        .param("courseId", String.valueOf(courseReact.getId()))
                        .header("Authorization", "Bearer " + trainerBJwt))
                .andExpect(status().isForbidden());

        // 3. Quiz results endpoint isolates attempts to trainer's batch-course scope and blocks unauthorized quizzes
        mockMvc.perform(get("/api/quizzes/QZ-SPRING-ALL/results")
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].studentId").value("STU-ALICE-01"));

        mockMvc.perform(get("/api/quizzes/QZ-CLOUD-BETA/results")
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isForbidden());

        // 4. Admin retains full cross-batch visibility
        mockMvc.perform(get("/api/submissions")
                        .param("assignmentId", "ASN-SPRING-ALL")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)));

        // 5. Trainer cannot create Individual Students assignment with empty targets or cross-batch students
        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Empty Target Individual Task",
                                "courseId", String.valueOf(courseSpring.getId()),
                                "course", courseSpring.getTitle(),
                                "scope", "Individual Students",
                                "batch", "",
                                "dueDate", "2026-12-25",
                                "maxMarks", 100
                        ))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/assignments")
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Cross Batch Individual Task",
                                "courseId", String.valueOf(courseSpring.getId()),
                                "course", courseSpring.getTitle(),
                                "scope", "Individual Students",
                                "batch", "STU-CAROL-03",
                                "dueDate", "2026-12-25",
                                "maxMarks", 100
                        ))))
                .andExpect(status().isForbidden());

        // 6. Quiz scope validation, transitions, trainer isolation & historical attempt preservation (LMS-07)
        List<Map<String, String>> quizQuestions = List.of(Map.of(
                "question", "What is Spring IoC?",
                "optionA", "Inversion of Control",
                "optionB", "Database Driver",
                "optionC", "HTML Tag",
                "optionD", "CSS Grid",
                "correctAnswer", "A"
        ));

        // Empty batch for Specific Batches is rejected (400)
        mockMvc.perform(post("/api/quizzes")
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Scoped Spring Quiz",
                                "courseId", String.valueOf(courseSpring.getId()),
                                "course", courseSpring.getTitle(),
                                "scope", "Specific Batches",
                                "batch", "",
                                "duration", 15,
                                "passingMarks", 1,
                                "status", "Published",
                                "questions", quizQuestions
                        ))))
                .andExpect(status().isBadRequest());

        // Cross-batch BT-BETA rejected (403)
        mockMvc.perform(post("/api/quizzes")
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Scoped Spring Quiz",
                                "courseId", String.valueOf(courseSpring.getId()),
                                "course", courseSpring.getTitle(),
                                "scope", "Specific Batches",
                                "batch", "BT-BETA",
                                "duration", 15,
                                "passingMarks", 1,
                                "status", "Published",
                                "questions", quizQuestions
                        ))))
                .andExpect(status().isForbidden());

        // Valid Specific Batches BT-ALPHA -> 201
        MvcResult createdQuizRes = mockMvc.perform(post("/api/quizzes")
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Scoped Spring Quiz",
                                "courseId", String.valueOf(courseSpring.getId()),
                                "course", courseSpring.getTitle(),
                                "scope", "Specific Batches",
                                "batch", "BT-ALPHA",
                                "duration", 15,
                                "passingMarks", 1,
                                "status", "Published",
                                "questions", quizQuestions
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.scope").value("Specific Batches"))
                .andExpect(jsonPath("$.data.batch").value("BT-ALPHA"))
                .andReturn();

        String createdQuizId = objectMapper.readTree(createdQuizRes.getResponse().getContentAsString())
                .path("data").path("id").asText();

        // Simulate existing learner attempt on published quiz
        saveAttempt("ATT-SCOPED-1", createdQuizId, "STU-ALICE-01", "Alice Sharma", courseSpring.getTitle(), "Batch Alpha", 1, 100);

        // Unauthorized student in Individual Students scope rejected (403)
        mockMvc.perform(put("/api/quizzes/" + createdQuizId)
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Scoped Spring Quiz",
                                "courseId", String.valueOf(courseSpring.getId()),
                                "course", courseSpring.getTitle(),
                                "scope", "Individual Students",
                                "batch", "STU-CAROL-03",
                                "duration", 15,
                                "passingMarks", 1,
                                "status", "Published",
                                "questions", quizQuestions
                        ))))
                .andExpect(status().isForbidden());

        // Valid transition to Individual Students (STU-ALICE-01) preserves questions and historical attempt
        mockMvc.perform(put("/api/quizzes/" + createdQuizId)
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Scoped Spring Quiz",
                                "courseId", String.valueOf(courseSpring.getId()),
                                "course", courseSpring.getTitle(),
                                "scope", "Individual Students",
                                "batch", "STU-ALICE-01",
                                "duration", 15,
                                "passingMarks", 1,
                                "status", "Published",
                                "questions", quizQuestions
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.scope").value("Individual Students"))
                .andExpect(jsonPath("$.data.batch").value("STU-ALICE-01"))
                .andExpect(jsonPath("$.data.questionsCount").value(1));

        // Transition to Entire Course clears stale batch target automatically while preserving questions & attempts
        mockMvc.perform(put("/api/quizzes/" + createdQuizId)
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Scoped Spring Quiz",
                                "courseId", String.valueOf(courseSpring.getId()),
                                "course", courseSpring.getTitle(),
                                "scope", "Entire Course",
                                "batch", "STU-ALICE-01",
                                "duration", 15,
                                "passingMarks", 1,
                                "status", "Published",
                                "questions", quizQuestions
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.scope").value("Entire Course"))
                .andExpect(jsonPath("$.data.batch").value(""))
                .andExpect(jsonPath("$.data.questionsCount").value(1));

        mockMvc.perform(get("/api/quizzes/" + createdQuizId + "/results")
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].studentId").value("STU-ALICE-01"));
    }

    private Course saveCourse(String title, Category category) {
        Course course = new Course();
        course.setTitle(title);
        course.setCategory(category);
        course.setStatus("Published");
        course.setActive(true);
        return courseRepository.save(course);
    }

    private void saveStudent(String id, String name, String email, String phone) {
        studentRepository.save(Student.builder()
                .id(id)
                .name(name)
                .email(email)
                .phoneNumber(phone)
                .status("Active")
                .build());
    }

    private String createTrainer(String name, String email, String phone) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/trainers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", name,
                                "email", email,
                                "phoneNumber", phone,
                                "specialization", "Engineering"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString())
                .path("data").path("id").asText();
    }

    private String activateAndLogin(String email, String tempPhone, String permanentPassword) throws Exception {
        String tempToken = login(email, tempPhone);
        MvcResult res = mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + tempToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", tempPhone,
                                "newPassword", permanentPassword,
                                "confirmPassword", permanentPassword
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString())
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

    private static Assignment buildAssignment(
            String id,
            String title,
            Course course,
            String batch,
            String scope,
            int maxMarks) {
        Assignment a = new Assignment();
        a.setId(id);
        a.setTitle(title);
        a.setCourseId(String.valueOf(course.getId()));
        a.setCourse(course.getTitle());
        a.setBatch(batch);
        a.setScope(scope);
        a.setDueDate("2026-12-20T23:59");
        a.setStatus("Active");
        a.setMaxMarks(maxMarks);
        return a;
    }

    private void saveSubmission(
            String id,
            Assignment assignment,
            String studentId,
            String studentName,
            String batch,
            String status,
            Integer score,
            String submittedDateRaw) {
        Submission sub = new Submission();
        sub.setId(id);
        sub.setAssignment(assignment);
        sub.setAssignmentTitle(assignment.getTitle());
        sub.setStudentId(studentId);
        sub.setStudentName(studentName);
        sub.setBatch(batch);
        sub.setStatus(status);
        sub.setScore(score);
        sub.setSubmittedAt("Dec 2, 2026");
        sub.setSubmittedDateRaw(submittedDateRaw);
        submissionRepository.save(sub);
    }

    private void saveAttempt(
            String id,
            String quizId,
            String studentId,
            String studentName,
            String course,
            String batch,
            int score,
            int percentage) {
        QuizAttempt attempt = new QuizAttempt();
        attempt.setId(id);
        attempt.setQuizId(quizId);
        attempt.setStudentId(studentId);
        attempt.setStudentName(studentName);
        attempt.setCourse(course);
        attempt.setBatch(batch);
        attempt.setScore(score);
        attempt.setPercentage(percentage);
        attempt.setAttemptDate("Dec 2, 2026");
        attempt.setTimeTaken("12m");
        attempt.setStatus("Pass");
        quizAttemptRepository.save(attempt);
    }

    @Test
    void lms09RejectionUpdatesStudentStatusSendsNotificationAndSupportsResubmissionHistory() throws Exception {
        // Onboard learner with real auth account and enrol in BT-ALPHA (Trainer Alpha teaches courseSpring)
        MvcResult stuCreate = mockMvc.perform(post("/api/students")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Neha Rejection Test",
                                "email", "neha.reject@xebia.com",
                                "phoneNumber", "9860000011",
                                "department", "Engineering"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String studentId = objectMapper.readTree(stuCreate.getResponse().getContentAsString())
                .path("data").path("id").asText();
        mockMvc.perform(put("/api/students/" + studentId + "/batches")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("batchIds", List.of("BT-ALPHA")))))
                .andExpect(status().isOk());
        String studentJwt = activateAndLogin("neha.reject@xebia.com", "9860000011", "NehaPass#2026");

        Assignment assignment = buildAssignment(
                "ASN-LMS09-FLOW", "Spring REST Architecture", courseSpring, "BT-ALPHA", "Specific Batches", 100);
        assignment.setBatchId("BT-ALPHA");
        assignment.setAttemptsAllowed("2");
        assignment.setAllowLate(true);
        assignmentRepository.save(assignment);

        // 1. Student submits Attempt #1
        MvcResult sub1Res = mockMvc.perform(post("/api/student/" + studentId + "/submit")
                        .header("Authorization", "Bearer " + studentJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "assignmentId", assignment.getId(),
                                "studentNote", "Initial architecture zip",
                                "files", List.of(Map.of("name", "attempt1.pdf", "size", "1.2 MB", "type", "pdf"))
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("Submitted"))
                .andExpect(jsonPath("$.data.attempt").value(1))
                .andReturn();
        String sub1Id = objectMapper.readTree(sub1Res.getResponse().getContentAsString()).path("data").path("id").asText();

        // 2. Unauthorized Trainer B cannot reject BT-ALPHA student submission
        mockMvc.perform(post("/api/submissions/" + sub1Id + "/reject")
                        .header("Authorization", "Bearer " + trainerBJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "feedback", "Unauthorized attempt"
                        ))))
                .andExpect(status().isForbidden());

        // 3. Trainer A must provide meaningful rejection reason
        mockMvc.perform(post("/api/submissions/" + sub1Id + "/reject")
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "feedback", "   "
                        ))))
                .andExpect(status().isBadRequest());

        // 4. Trainer A rejects Attempt #1 with reason -> Assignment stays Active, student status shows Rejected
        mockMvc.perform(post("/api/submissions/" + sub1Id + "/reject")
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "rejectionReason", "Missing integration tests and OpenAPI docs",
                                "feedback", "Missing integration tests and OpenAPI docs",
                                "privateNotes", "Internal follow up"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("Rejected"))
                .andExpect(jsonPath("$.data.rejectionReason").value("Missing integration tests and OpenAPI docs"))
                .andExpect(jsonPath("$.data.evaluatedAt").isNotEmpty());

        // Shared Assignment status must NOT be mutated to Completed
        mockMvc.perform(get("/api/assignments/" + assignment.getId())
                        .header("Authorization", "Bearer " + studentJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("Active"))
                .andExpect(jsonPath("$.data.displayStatus").value("Rejected"))
                .andExpect(jsonPath("$.data.rejectionReason").value("Missing integration tests and OpenAPI docs"))
                .andExpect(jsonPath("$.data.canResubmit").value(true));

        // Student assignments listing & stats must reflect Rejected (NEVER Submitted)
        mockMvc.perform(get("/api/assignments")
                        .param("studentId", studentId)
                        .header("Authorization", "Bearer " + studentJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id=='ASN-LMS09-FLOW')].displayStatus", hasItem("Rejected")))
                .andExpect(jsonPath("$.data[?(@.id=='ASN-LMS09-FLOW')].displayStatus", not(hasItem("Submitted"))));

        mockMvc.perform(get("/api/assignments/student/" + studentId + "/stats")
                        .header("Authorization", "Bearer " + studentJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.rejected").value(1))
                .andExpect(jsonPath("$.data.submitted").value(0));

        // Student receives exactly 1 unread "Assignment Rejected" notification targeting the assignment
        MvcResult notifRes = mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + studentJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content", hasSize(1)))
                .andExpect(jsonPath("$.data.content[0].title").value("Assignment Rejected"))
                .andExpect(jsonPath("$.data.content[0].targetType").value("assignment"))
                .andExpect(jsonPath("$.data.content[0].targetId").value("ASN-LMS09-FLOW"))
                .andExpect(jsonPath("$.data.content[0].read").value(false))
                .andReturn();
        String notifId = objectMapper.readTree(notifRes.getResponse().getContentAsString())
                .path("data").path("content").path(0).path("id").asText();

        // Duplicate reject dispatch within dedup window does not create duplicate unread notification
        mockMvc.perform(post("/api/submissions/" + sub1Id + "/reject")
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "rejectionReason", "Missing integration tests and OpenAPI docs"
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/notifications/unread-count")
                        .header("Authorization", "Bearer " + studentJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").value(1));

        // Mark notification read
        mockMvc.perform(put("/api/notifications/" + notifId + "/read")
                        .header("Authorization", "Bearer " + studentJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.read").value(true));

        // 5. Student resubmits (Attempt #2) -> preserves Attempt #1 row, notifies responsible Trainer A only
        MvcResult sub2Res = mockMvc.perform(post("/api/student/" + studentId + "/submit")
                        .header("Authorization", "Bearer " + studentJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "assignmentId", assignment.getId(),
                                "studentNote", "Added integration tests and docs",
                                "files", List.of(Map.of("name", "attempt2.pdf", "size", "1.5 MB", "type", "pdf"))
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("Resubmitted"))
                .andExpect(jsonPath("$.data.attempt").value(2))
                .andReturn();
        String sub2Id = objectMapper.readTree(sub2Res.getResponse().getContentAsString()).path("data").path("id").asText();

        // Both attempts preserved in student submissions list & attemptHistory on detail endpoint
        mockMvc.perform(get("/api/student/" + studentId + "/submissions")
                        .header("Authorization", "Bearer " + studentJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.data[0].attempt").value(2))
                .andExpect(jsonPath("$.data[0].status").value("Resubmitted"))
                .andExpect(jsonPath("$.data[1].attempt").value(1))
                .andExpect(jsonPath("$.data[1].status").value("Rejected"));

        mockMvc.perform(get("/api/submissions/" + sub2Id)
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.attemptHistory", hasSize(2)));

        // Gradebook stats and paginated list deduplicate to latest attempt (#2)
        mockMvc.perform(get("/api/submissions/stats")
                        .param("assignmentId", assignment.getId())
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.resubmitted").value(1));

        // Responsible Trainer A receives Assignment Resubmitted notification; unrelated Trainer B receives none
        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + trainerAJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content", hasSize(1)))
                .andExpect(jsonPath("$.data.content[0].title").value("Assignment Resubmitted"))
                .andExpect(jsonPath("$.data.content[0].targetType").value("submission"))
                .andExpect(jsonPath("$.data.content[0].targetId").value(sub2Id));

        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + trainerBJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content", hasSize(0)));

        // 6. Rejecting Attempt #2 when maxAttempts=2 blocks 3rd submission; or grading succeeds cleanly
        // Verify grading Attempt #2 notifies student of evaluation
        mockMvc.perform(post("/api/submissions/" + sub2Id + "/grade")
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "score", 94,
                                "feedback", "Excellent improvement!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("Graded"))
                .andExpect(jsonPath("$.data.score").value(94));

        mockMvc.perform(get("/api/assignments/" + assignment.getId())
                        .header("Authorization", "Bearer " + studentJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.displayStatus").value("Reviewed"))
                .andExpect(jsonPath("$.data.score").value(94));

        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + studentJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[?(@.title=='Assignment Evaluated')]", hasSize(1)));

        // Test attempt limit enforcement on a separate assignment (attemptsAllowed=1)
        Assignment singleAttemptAssign = buildAssignment(
                "ASN-SINGLE-ATTEMPT", "One Attempt Only", courseSpring, "BT-ALPHA", "Specific Batches", 50);
        singleAttemptAssign.setBatchId("BT-ALPHA");
        singleAttemptAssign.setAttemptsAllowed("1");
        assignmentRepository.save(singleAttemptAssign);

        MvcResult singleSubRes = mockMvc.perform(post("/api/student/" + studentId + "/submit")
                        .header("Authorization", "Bearer " + studentJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "assignmentId", singleAttemptAssign.getId(),
                                "files", List.of(Map.of("name", "only.pdf", "size", "1.0 MB", "type", "pdf"))
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String singleSubId = objectMapper.readTree(singleSubRes.getResponse().getContentAsString()).path("data").path("id").asText();

        mockMvc.perform(post("/api/submissions/" + singleSubId + "/reject")
                        .header("Authorization", "Bearer " + trainerAJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "rejectionReason", "Insufficient detail"
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/student/" + studentId + "/submit")
                        .header("Authorization", "Bearer " + studentJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "assignmentId", singleAttemptAssign.getId(),
                                "files", List.of(Map.of("name", "blocked.pdf", "size", "1.0 MB", "type", "pdf"))
                        ))))
                .andExpect(status().isBadRequest());
    }
}
