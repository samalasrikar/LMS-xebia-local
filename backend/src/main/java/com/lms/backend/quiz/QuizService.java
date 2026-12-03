package com.lms.backend.quiz;

import com.lms.backend.batch.BatchRepository;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.quiz.dto.QuizStatsDto;
import com.lms.backend.quiz.dto.QuizSubmitRequest;
import com.lms.backend.security.AppUser;
import com.lms.backend.security.AppUserRepository;
import com.lms.backend.security.AuthContextUtils;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentAccessResolver;
import com.lms.backend.student.StudentRepository;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@Transactional(readOnly = true)
public class QuizService {

    private static final DateTimeFormatter DISPLAY_DATE_FORMATTER = DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.US);

    @Autowired
    private QuizRepository quizRepository;

    @Autowired
    private QuizAttemptRepository quizAttemptRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired(required = false)
    private StudentAccessResolver studentAccessResolver;

    @Autowired(required = false)
    private BatchRepository batchRepository;

    @Autowired(required = false)
    private AppUserRepository appUserRepository;

    @PostConstruct
    public void seedInitialData() {
        // Seeding disabled to clean up dummy data
    }

    public List<Quiz> getAllQuizzes() {
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && AuthContextUtils.isStudent() && studentAccessResolver != null) {
            String studentId = studentAccessResolver.resolvePrimaryStudentId(Objects.requireNonNull(currentUserOpt.get()));
            return getQuizzesForStudent(studentId);
        }

        List<Quiz> all = quizRepository.findAll();
        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerTeachingScope scope =
                    studentAccessResolver.resolveTrainerTeachingScope(Objects.requireNonNull(currentUserOpt.get()));
            List<Quiz> scoped = new ArrayList<>();
            for (Quiz q : all) {
                if (isQuizAccessibleToTrainer(q, scope, false)) {
                    scoped.add(q);
                }
            }
            return scoped;
        }
        return all;
    }

    public Optional<Quiz> getQuizById(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        Optional<Quiz> found = quizRepository.findById(id);
        if (found.isEmpty()) {
            return Optional.empty();
        }

        Quiz quiz = found.get();
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && studentAccessResolver != null) {
            LmsUserDetails user = Objects.requireNonNull(currentUserOpt.get());
            if (AuthContextUtils.isTrainer()) {
                if (!isQuizAccessibleToTrainer(quiz, studentAccessResolver.resolveTrainerTeachingScope(user), false)) {
                    throw new AccessDeniedException("Trainers can only access quizzes for their assigned batch courses");
                }
            } else if (AuthContextUtils.isStudent()) {
                if (!"Published".equalsIgnoreCase(quiz.getStatus())) {
                    throw new AccessDeniedException("Quiz is not published");
                }
                Set<String> ownIds = studentAccessResolver.resolveOwnStudentIds(user);
                Student student = studentRepository.findById(studentAccessResolver.resolvePrimaryStudentId(user)).orElse(null);
                if (!isQuizVisibleToCurrentStudent(quiz, ownIds, student, user.getName())) {
                    throw new AccessDeniedException("You do not have access to this quiz");
                }
            }
        }
        return Optional.of(quiz);
    }

    private static void validateQuiz(@NonNull Quiz quiz) {
        if (quiz.getName() == null || quiz.getName().trim().isEmpty()) {
            throw new IllegalArgumentException("Quiz Name is required.");
        }
        if ("Published".equalsIgnoreCase(quiz.getStatus())) {
            if (quiz.getQuestions() == null || quiz.getQuestions().isEmpty()) {
                throw new IllegalArgumentException("Cannot publish a quiz with no questions.");
            }
            for (int i = 0; i < quiz.getQuestions().size(); i++) {
                QuizQuestion q = quiz.getQuestions().get(i);
                if (q.getQuestion() == null || q.getQuestion().trim().isEmpty() ||
                    q.getOptionA() == null || q.getOptionA().trim().isEmpty() ||
                    q.getOptionB() == null || q.getOptionB().trim().isEmpty() ||
                    q.getOptionC() == null || q.getOptionC().trim().isEmpty() ||
                    q.getOptionD() == null || q.getOptionD().trim().isEmpty() ||
                    q.getCorrectAnswer() == null || q.getCorrectAnswer().trim().isEmpty()) {
                    throw new IllegalArgumentException("Please complete all fields for Question #" + (i + 1));
                }
            }
        }
    }

    @Transactional
    public Quiz createQuiz(@Nullable Quiz quiz) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (quiz == null) {
            throw new BadRequestException("Quiz payload is required");
        }
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerTeachingScope scope =
                    studentAccessResolver.resolveTrainerTeachingScope(Objects.requireNonNull(currentUserOpt.get()));
            if (!isQuizAccessibleToTrainer(quiz, scope, true)) {
                throw new AccessDeniedException("Trainers can only create quizzes for their assigned batch courses");
            }
        }

        if (quiz.getId() == null || quiz.getId().trim().isEmpty()) {
            quiz.setId("quiz-" + System.currentTimeMillis());
        }
        if (quiz.getStatus() == null || quiz.getStatus().trim().isEmpty()) {
            quiz.setStatus("Draft");
        }
        validateQuiz(quiz);
        quiz.setCreatedDate(LocalDate.now().format(DISPLAY_DATE_FORMATTER));
        quiz.setQuestionsCount(quiz.getQuestions() != null ? quiz.getQuestions().size() : 0);
        return quizRepository.save(quiz);
    }

    @Transactional
    public Optional<Quiz> updateQuiz(@NonNull String id, @Nullable Quiz updatedQuiz) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        if (updatedQuiz == null) {
            throw new BadRequestException("Quiz update payload is required");
        }
        Quiz existing = quizRepository.findById(id).orElse(null);
        if (existing == null) {
            return Optional.empty();
        }
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerTeachingScope scope =
                    studentAccessResolver.resolveTrainerTeachingScope(Objects.requireNonNull(currentUserOpt.get()));
            if (!isQuizAccessibleToTrainer(existing, scope, false)) {
                throw new AccessDeniedException("Trainers can only update quizzes for their assigned batch courses");
            }
        }

        if (updatedQuiz.getName() != null) existing.setName(updatedQuiz.getName());
        if (updatedQuiz.getDescription() != null) existing.setDescription(updatedQuiz.getDescription());
        if (updatedQuiz.getCourseId() != null) existing.setCourseId(updatedQuiz.getCourseId());
        if (updatedQuiz.getCourse() != null) existing.setCourse(updatedQuiz.getCourse());
        if (updatedQuiz.getModule() != null) existing.setModule(updatedQuiz.getModule());
        if (updatedQuiz.getSubmodule() != null) existing.setSubmodule(updatedQuiz.getSubmodule());
        if (updatedQuiz.getBatch() != null) existing.setBatch(updatedQuiz.getBatch());
        if (updatedQuiz.getScope() != null) existing.setScope(updatedQuiz.getScope());
        if (updatedQuiz.getDuration() != null) existing.setDuration(updatedQuiz.getDuration());
        if (updatedQuiz.getPassingMarks() != null) existing.setPassingMarks(updatedQuiz.getPassingMarks());
        if (updatedQuiz.getStatus() != null) existing.setStatus(updatedQuiz.getStatus());
        if (updatedQuiz.getQuestions() != null) {
            existing.setQuestions(updatedQuiz.getQuestions());
            existing.setQuestionsCount(updatedQuiz.getQuestions().size());
        }

        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerTeachingScope scope =
                    studentAccessResolver.resolveTrainerTeachingScope(Objects.requireNonNull(currentUserOpt.get()));
            if (!isQuizAccessibleToTrainer(existing, scope, true)) {
                throw new AccessDeniedException("Trainers cannot move a quiz outside their assigned batch courses");
            }
        }

        validateQuiz(existing);
        return Optional.of(quizRepository.save(existing));
    }

    @Transactional
    public boolean deleteQuiz(@NonNull String id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (id == null || id.isBlank()) {
            return false;
        }
        Quiz existing = quizRepository.findById(id).orElse(null);
        if (existing == null) {
            return false;
        }
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerTeachingScope scope =
                    studentAccessResolver.resolveTrainerTeachingScope(Objects.requireNonNull(currentUserOpt.get()));
            if (!isQuizAccessibleToTrainer(existing, scope, false)) {
                throw new AccessDeniedException("Trainers can only delete quizzes for their assigned batch courses");
            }
        }
        quizRepository.deleteById(id);
        return true;
    }

    public List<QuizAttempt> getQuizResults(String quizId) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (quizId == null || quizId.isBlank()) {
            return List.of();
        }
        Quiz quiz = quizRepository.findById(quizId).orElse(null);
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (quiz != null && currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerTeachingScope scope =
                    studentAccessResolver.resolveTrainerTeachingScope(Objects.requireNonNull(currentUserOpt.get()));
            if (!isQuizAccessibleToTrainer(quiz, scope, false)) {
                throw new AccessDeniedException("Trainers can only view results for quizzes in their assigned batch courses");
            }
        }
        return quizAttemptRepository.findByQuizId(quizId);
    }

    public Optional<QuizAttempt> getStudentResultForQuiz(String quizId, String requestedStudentId) {
        String effectiveStudentId = studentAccessResolver != null
                ? studentAccessResolver.resolveEffectiveStudentId(requestedStudentId)
                : requestedStudentId;
        if (effectiveStudentId == null || effectiveStudentId.isBlank()) {
            return Optional.empty();
        }
        return quizAttemptRepository.findByQuizIdAndStudentId(quizId, effectiveStudentId);
    }

    @Transactional
    public QuizAttempt submitQuizAttempt(@NonNull String quizId, QuizSubmitRequest request) {
        if (quizId == null || quizId.isBlank()) {
            throw new BadRequestException("Quiz ID is required");
        }
        if (request == null) {
            throw new BadRequestException("Quiz submission request is required");
        }
        Quiz quiz = quizRepository.findById(quizId)
                .orElseThrow(() -> new IllegalArgumentException("Quiz not found with ID: " + quizId));

        String resolvedStudentId = studentAccessResolver != null
                ? studentAccessResolver.resolveEffectiveStudentId(request.getStudentId())
                : request.getStudentId();
        if (resolvedStudentId == null || resolvedStudentId.isBlank()) {
            throw new BadRequestException("Student ID is required");
        }

        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && AuthContextUtils.isStudent() && studentAccessResolver != null) {
            if (!"Published".equalsIgnoreCase(quiz.getStatus())) {
                throw new AccessDeniedException("Cannot submit an unpublished quiz");
            }
            LmsUserDetails user = Objects.requireNonNull(currentUserOpt.get());
            Set<String> ownIds = studentAccessResolver.resolveOwnStudentIds(user);
            Student student = studentRepository.findById(resolvedStudentId).orElse(null);
            if (!isQuizVisibleToCurrentStudent(quiz, ownIds, student, user.getName())) {
                throw new AccessDeniedException("You do not have access to this quiz");
            }
        }

        quizAttemptRepository.findByQuizIdAndStudentId(quizId, resolvedStudentId)
                .ifPresent(existing -> quizAttemptRepository.delete(Objects.requireNonNull(existing)));

        int totalQuestions = quiz.getQuestions() != null ? quiz.getQuestions().size() : 0;
        int correctCount = 0;
        List<QuizAttemptAnswer> attemptAnswers = new ArrayList<>();

        Map<String, String> questionCorrectMap = new HashMap<>();
        if (quiz.getQuestions() != null) {
            for (QuizQuestion q : quiz.getQuestions()) {
                if (q.getQuestion() != null) {
                    questionCorrectMap.put(q.getQuestion(), q.getCorrectAnswer());
                }
            }
        }

        if (request.getAnswers() != null) {
            for (QuizSubmitRequest.AnswerSubmission sub : request.getAnswers()) {
                String correct = questionCorrectMap.getOrDefault(sub.getQuestion(), "");
                boolean isCorrect = correct != null && !correct.isEmpty() && correct.equalsIgnoreCase(sub.getStudentAnswer());
                if (isCorrect) {
                    correctCount++;
                }
                QuizAttemptAnswer ans = new QuizAttemptAnswer();
                ans.setQuestion(sub.getQuestion());
                ans.setStudentAnswer(sub.getStudentAnswer());
                ans.setCorrectAnswer(correct);
                attemptAnswers.add(ans);
            }
        }

        int percentage = totalQuestions > 0 ? Math.round(((float) correctCount / totalQuestions) * 100) : 0;
        int passMarks = quiz.getPassingMarks() != null ? quiz.getPassingMarks() : 0;
        String verdict = correctCount >= passMarks ? "Pass" : "Fail";

        String resolvedName = request.getStudentName() != null && !request.getStudentName().isBlank()
                ? request.getStudentName().trim()
                : resolveStudentDisplayName(resolvedStudentId);
        String resolvedBatch = quiz.getBatch() != null && !quiz.getBatch().isBlank()
                ? quiz.getBatch()
                : resolveStudentPrimaryBatch(resolvedStudentId);

        QuizAttempt attempt = new QuizAttempt();
        attempt.setId("attempt_" + System.currentTimeMillis());
        attempt.setQuizId(quizId);
        attempt.setStudentId(resolvedStudentId);
        attempt.setStudentName(resolvedName);
        attempt.setCourse(quiz.getCourse());
        attempt.setBatch(resolvedBatch);
        attempt.setScore(correctCount);
        attempt.setPercentage(percentage);
        attempt.setAttemptDate(LocalDate.now().format(DISPLAY_DATE_FORMATTER));
        attempt.setTimeTaken(request.getTimeTaken() != null ? request.getTimeTaken() : "1 mins");
        attempt.setStatus(verdict);
        attempt.setAnswers(attemptAnswers);

        return quizAttemptRepository.save(attempt);
    }

    public QuizStatsDto getQuizStats() {
        List<Quiz> scopedQuizzes = getAllQuizzes();
        long total = scopedQuizzes.size();
        long published = 0;
        long drafts = 0;
        long imported = 0;
        Set<String> scopedIds = new LinkedHashSet<>(scopedQuizzes.size());

        for (Quiz q : scopedQuizzes) {
            if (q.getId() != null) {
                scopedIds.add(q.getId());
            }
            if ("Published".equalsIgnoreCase(q.getStatus())) {
                published++;
            } else if ("Draft".equalsIgnoreCase(q.getStatus())) {
                drafts++;
                if (q.getDescription() != null && q.getDescription().contains("Imported from Excel")) {
                    imported++;
                }
            }
        }

        Double avg = null;
        if (!AuthContextUtils.isTrainer()) {
            avg = quizAttemptRepository.findAveragePercentage();
        } else if (!scopedIds.isEmpty()) {
            long sum = 0;
            long count = 0;
            for (String qid : scopedIds) {
                for (QuizAttempt attempt : quizAttemptRepository.findByQuizId(qid)) {
                    if (attempt.getPercentage() != null) {
                        sum += attempt.getPercentage();
                        count++;
                    }
                }
            }
            if (count > 0) {
                avg = (double) sum / count;
            }
        }
        String avgScorePercent = avg != null ? Math.round(avg) + "%" : "0%";
        return new QuizStatsDto(total, published, drafts, imported, avgScorePercent);
    }

    public List<Quiz> getQuizzesForStudent(@NonNull String requestedStudentId) {
        String effectiveId = studentAccessResolver != null
                ? studentAccessResolver.resolveEffectiveStudentId(requestedStudentId)
                : requestedStudentId;
        if (effectiveId == null || effectiveId.isBlank()) {
            return Collections.emptyList();
        }

        Student student = studentRepository.findById(effectiveId).orElse(null);
        Set<String> ownIds = new LinkedHashSet<>();
        ownIds.add(effectiveId);
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && AuthContextUtils.isStudent() && studentAccessResolver != null) {
            ownIds.addAll(studentAccessResolver.resolveOwnStudentIds(Objects.requireNonNull(currentUserOpt.get())));
        }
        String fallbackName = currentUserOpt.map(LmsUserDetails::getName).orElse(null);

        List<Quiz> publishedQuizzes = quizRepository.findByStatusIgnoreCase("Published");
        List<Quiz> filtered = new ArrayList<>();
        for (Quiz quiz : publishedQuizzes) {
            if (isQuizVisibleToCurrentStudent(quiz, ownIds, student, fallbackName)) {
                filtered.add(quiz);
            }
        }

        if (filtered.isEmpty()) {
            return List.of();
        }

        Map<String, QuizAttempt> attemptsByQuizId = new HashMap<>();
        for (String sid : ownIds) {
            for (QuizAttempt attempt : quizAttemptRepository.findByStudentId(sid)) {
                if (attempt.getQuizId() != null) {
                    attemptsByQuizId.putIfAbsent(attempt.getQuizId(), attempt);
                }
            }
        }

        for (Quiz q : filtered) {
            QuizAttempt attempt = attemptsByQuizId.get(q.getId());
            if (attempt != null) {
                q.setAttemptStatus("Completed");
                q.setScore(attempt.getScore());
                q.setPercentage(attempt.getPercentage());
                q.setVerdict(attempt.getStatus());
                q.setAttemptDate(attempt.getAttemptDate());
            } else {
                q.setAttemptStatus("Pending");
                q.setScore(null);
                q.setPercentage(0);
                q.setVerdict(null);
                q.setAttemptDate(null);
            }
        }

        return filtered;
    }

    public Page<Quiz> getQuizzesForStudentPaginated(
            @NonNull String studentId,
            @Nullable String query,
            @Nullable String status,
            @NonNull Pageable pageable) {
        List<Quiz> list = getQuizzesForStudent(studentId);
        if (query != null && !query.trim().isEmpty()) {
            String qLower = query.trim().toLowerCase(Locale.ROOT);
            list = list.stream()
                    .filter(q -> (q.getName() != null && q.getName().toLowerCase(Locale.ROOT).contains(qLower))
                            || (q.getCourse() != null && q.getCourse().toLowerCase(Locale.ROOT).contains(qLower)))
                    .toList();
        }
        if (status != null && !"All".equalsIgnoreCase(status)) {
            list = list.stream().filter(q -> {
                String attStatus = q.getAttemptStatus();
                if ("Pending".equalsIgnoreCase(status)) {
                    return "Pending".equalsIgnoreCase(attStatus);
                } else if ("Completed".equalsIgnoreCase(status) || "Reviewed".equalsIgnoreCase(status)) {
                    return "Completed".equalsIgnoreCase(attStatus);
                }
                return true;
            }).toList();
        }
        int start = (int) pageable.getOffset();
        int end = Math.min(start + pageable.getPageSize(), list.size());
        List<Quiz> subList = (start <= end && start < list.size()) ? list.subList(start, end) : Collections.emptyList();
        return new PageImpl<>(Objects.requireNonNull(subList), pageable, list.size());
    }

    private String resolveStudentDisplayName(String studentId) {
        if (studentRepository != null) {
            Optional<Student> s = studentRepository.findById(studentId);
            if (s.isPresent() && s.get().getName() != null && !s.get().getName().isBlank()) {
                return s.get().getName();
            }
        }
        if (appUserRepository != null) {
            Optional<AppUser> u = appUserRepository.findById(studentId);
            if (u.isPresent() && u.get().getName() != null && !u.get().getName().isBlank()) {
                return u.get().getName();
            }
        }
        return AuthContextUtils.getCurrentUserName().orElse(studentId);
    }

    private String resolveStudentPrimaryBatch(String studentId) {
        if (studentRepository != null) {
            Optional<Student> s = studentRepository.findById(studentId);
            if (s.isPresent() && s.get().getBatch() != null
                    && !s.get().getBatch().isBlank() && !"Unassigned".equalsIgnoreCase(s.get().getBatch())) {
                return s.get().getBatch();
            }
        }
        if (batchRepository != null) {
            List<Object[]> summaries = batchRepository.findBatchSummariesByStudentIdIn(List.of(studentId));
            if (!summaries.isEmpty() && summaries.get(0)[2] != null) {
                return summaries.get(0)[2].toString();
            }
        }
        return "";
    }

    private static boolean isQuizAccessibleToTrainer(
            Quiz quiz,
            StudentAccessResolver.TrainerTeachingScope scope,
            boolean requireAllBatches) {
        Long cid = StudentAccessResolver.parseLongSafe(quiz.getCourseId());
        String courseTitle = quiz.getCourse();
        if (!scope.teachesCourse(cid, courseTitle)) {
            return false;
        }
        String quizScope = quiz.getScope() != null ? quiz.getScope().trim() : "";
        if ("Individual Students".equalsIgnoreCase(quizScope)) {
            return true;
        }
        if (quiz.getBatch() != null && !quiz.getBatch().isBlank()
                && !"All Batches".equalsIgnoreCase(quiz.getBatch().trim())) {
            int validTokens = 0;
            int matchedTokens = 0;
            for (String token : quiz.getBatch().split(",")) {
                String trimmed = token.trim();
                if (trimmed.isEmpty()) {
                    continue;
                }
                validTokens++;
                if (scope.teachesBatchAndCourse(trimmed, cid, courseTitle)) {
                    matchedTokens++;
                }
            }
            if (validTokens == 0) {
                return false;
            }
            return requireAllBatches ? matchedTokens == validTokens : matchedTokens > 0;
        }
        return true;
    }

    private boolean isQuizVisibleToCurrentStudent(
            Quiz quiz,
            Set<String> ownIds,
            @Nullable Student student,
            @Nullable String fallbackName) {
        if (studentAccessResolver == null) {
            return true;
        }
        String scope = quiz.getScope() != null ? quiz.getScope().trim() : "";
        Set<String> studentBatchKeys = studentAccessResolver.resolveStudentBatchKeys(
                ownIds, student != null ? student.getBatch() : null);

        if ("Specific Batches".equalsIgnoreCase(scope)) {
            String batchField = quiz.getBatch();
            if (batchField == null || batchField.isBlank()) {
                return false;
            }
            for (String item : batchField.split(",")) {
                if (studentBatchKeys.contains(item.trim().toLowerCase(Locale.ROOT))) {
                    return true;
                }
            }
            return false;
        }

        if ("Individual Students".equalsIgnoreCase(scope)) {
            String studentName = student != null ? student.getName() : fallbackName;
            String batchField = quiz.getBatch();
            if (batchField == null || batchField.isBlank()) {
                return false;
            }
            for (String item : batchField.split(",")) {
                String token = item.trim();
                if (ownIds.contains(token) || (studentName != null && token.equalsIgnoreCase(studentName.trim()))) {
                    return true;
                }
            }
            return false;
        }

        Set<Long> enrolledCourseIds = studentAccessResolver.resolveStudentEnrolledCourseIds(ownIds);
        Long cid = StudentAccessResolver.parseLongSafe(quiz.getCourseId());
        if (cid != null) {
            return enrolledCourseIds.contains(cid);
        }
        Set<String> enrolledCourseTitles = studentAccessResolver.resolveStudentEnrolledCourseTitlesLower(ownIds);
        if (quiz.getCourse() != null && !quiz.getCourse().isBlank()) {
            return enrolledCourseTitles.contains(quiz.getCourse().trim().toLowerCase(Locale.ROOT));
        }
        return false;
    }
}
