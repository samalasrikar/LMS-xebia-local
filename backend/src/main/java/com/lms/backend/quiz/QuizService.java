package com.lms.backend.quiz;

import com.lms.backend.batch.BatchRepository;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.notification.NotificationService;
import com.lms.backend.quiz.dto.QuizAttemptSummaryDto;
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

    @Autowired(required = false)
    private NotificationService notificationService;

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
        return toDetachedQuizSummaries(loadScopedQuizzesRaw(currentUserOpt.orElse(null)));
    }

    @NonNull
    private List<Quiz> loadScopedQuizzesRaw(@Nullable LmsUserDetails currentUser) {
        List<Quiz> all = quizRepository.findAll();
        if (currentUser != null && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerCourseStudentAccess access =
                    studentAccessResolver.resolveTrainerCourseStudentAccess(currentUser);
            Map<String, String> studentTokens = buildStudentTokenMapIfNeeded(all);
            List<Quiz> scoped = new ArrayList<>();
            for (Quiz q : all) {
                if (isQuizAccessibleToTrainer(q, access, studentTokens, false)) {
                    scoped.add(q);
                }
            }
            return scoped;
        }
        return all;
    }

    /**
     * Copies quiz metadata into a detached shell with an empty questions list so
     * list/dashboard serialization never triggers lazy loading on quizzes_questions.
     */
    private static Quiz toDetachedQuizSummary(@NonNull Quiz source) {
        Quiz copy = new Quiz();
        copy.setId(source.getId());
        copy.setName(source.getName());
        copy.setCourseId(source.getCourseId());
        copy.setCourse(source.getCourse());
        copy.setBatch(source.getBatch());
        copy.setScope(source.getScope());
        copy.setDuration(source.getDuration());
        copy.setPassingMarks(source.getPassingMarks());
        copy.setStatus(source.getStatus());
        copy.setCreatedDate(source.getCreatedDate());
        copy.setDescription(source.getDescription());
        copy.setModule(source.getModule());
        copy.setSubmodule(source.getSubmodule());
        // setQuestions resets questionsCount to questions.size(); restore the persisted count afterwards.
        copy.setQuestions(new ArrayList<>(0));
        copy.setQuestionsCount(source.getQuestionsCount() != null ? source.getQuestionsCount() : 0);
        copy.setAttemptStatus(source.getAttemptStatus());
        copy.setScore(source.getScore());
        copy.setPercentage(source.getPercentage());
        copy.setVerdict(source.getVerdict());
        copy.setAttemptDate(source.getAttemptDate());
        return copy;
    }

    private static List<Quiz> toDetachedQuizSummaries(@NonNull List<Quiz> quizzes) {
        List<Quiz> summaries = new ArrayList<>(quizzes.size());
        for (Quiz quiz : quizzes) {
            if (quiz != null) {
                summaries.add(toDetachedQuizSummary(quiz));
            }
        }
        return summaries;
    }

    public Optional<Quiz> getQuizById(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        Optional<Quiz> found = quizRepository.findWithQuestionsById(id)
                .or(() -> quizRepository.findById(id));
        Quiz quiz = found.orElse(null);
        if (quiz == null) {
            return Optional.empty();
        }
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && studentAccessResolver != null) {
            LmsUserDetails user = Objects.requireNonNull(currentUserOpt.get());
            if (AuthContextUtils.isTrainer()) {
                StudentAccessResolver.TrainerCourseStudentAccess access =
                        studentAccessResolver.resolveTrainerCourseStudentAccess(user);
                Map<String, String> studentTokens = buildStudentTokenMapForQuiz(quiz);
                if (!isQuizAccessibleToTrainer(quiz, access, studentTokens, false)) {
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

    private static String normalizeScopeValue(@Nullable String rawScope) {
        if (rawScope == null || rawScope.isBlank()) {
            return "Entire Course";
        }
        String trimmed = rawScope.trim();
        if ("Entire Course".equalsIgnoreCase(trimmed)) {
            return "Entire Course";
        }
        if ("Specific Batches".equalsIgnoreCase(trimmed)) {
            return "Specific Batches";
        }
        if ("Individual Students".equalsIgnoreCase(trimmed)) {
            return "Individual Students";
        }
        throw new BadRequestException("Unsupported quiz assignment scope: " + trimmed);
    }

    @NonNull
    private static String normalizeCommaTokens(@Nullable String rawBatch) {
        if (rawBatch == null || rawBatch.isBlank()) {
            return "";
        }
        Set<String> tokens = new LinkedHashSet<>();
        for (String part : rawBatch.split(",")) {
            String trimmed = part.trim();
            if (!trimmed.isEmpty()) {
                tokens.add(trimmed);
            }
        }
        String joined = String.join(", ", tokens);
        return joined != null ? joined : "";
    }

    private static void normalizeAndValidateScope(@NonNull Quiz quiz) {
        String canonicalScope = normalizeScopeValue(quiz.getScope());
        quiz.setScope(canonicalScope);
        if ("Entire Course".equals(canonicalScope)) {
            // Always clear lingering batch/student targets when scoped to Entire Course.
            quiz.setBatch("");
            return;
        }
        String normalizedTargets = normalizeCommaTokens(quiz.getBatch());
        if (normalizedTargets.isEmpty()) {
            if ("Specific Batches".equals(canonicalScope)) {
                throw new BadRequestException("Please select at least one batch when using Specific Batches scope.");
            }
            throw new BadRequestException("Please select at least one learner when using Individual Students scope.");
        }
        quiz.setBatch(normalizedTargets);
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
        if (quiz.getId() == null || quiz.getId().trim().isEmpty()) {
            quiz.setId("quiz-" + System.currentTimeMillis());
        }
        if (quiz.getStatus() == null || quiz.getStatus().trim().isEmpty()) {
            quiz.setStatus("Draft");
        }
        validateQuiz(quiz);
        normalizeAndValidateScope(quiz);
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerCourseStudentAccess access =
                    studentAccessResolver.resolveTrainerCourseStudentAccess(Objects.requireNonNull(currentUserOpt.get()));
            Map<String, String> studentTokens = buildStudentTokenMapForQuiz(quiz);
            if (!isQuizAccessibleToTrainer(quiz, access, studentTokens, true)) {
                throw new AccessDeniedException("Trainers can only create quizzes for their assigned batch courses");
            }
        }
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
        Quiz existing = quizRepository.findWithQuestionsById(id)
                .or(() -> quizRepository.findById(id))
                .orElse(null);
        if (existing == null) {
            return Optional.empty();
        }
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        StudentAccessResolver.TrainerCourseStudentAccess trainerAccess = null;
        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            trainerAccess = studentAccessResolver.resolveTrainerCourseStudentAccess(Objects.requireNonNull(currentUserOpt.get()));
            Map<String, String> studentTokens = buildStudentTokenMapForQuiz(existing);
            if (!isQuizAccessibleToTrainer(existing, trainerAccess, studentTokens, false)) {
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

        validateQuiz(existing);
        normalizeAndValidateScope(existing);

        if (trainerAccess != null) {
            Map<String, String> studentTokens = buildStudentTokenMapForQuiz(existing);
            if (!isQuizAccessibleToTrainer(existing, trainerAccess, studentTokens, true)) {
                throw new AccessDeniedException("Trainers cannot move a quiz outside their assigned batch courses");
            }
        }

        return Optional.of(quizRepository.save(existing));
    }

    @Transactional
    public boolean deleteQuiz(@NonNull String id) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (id == null || id.isBlank()) {
            return false;
        }
        Quiz existing = quizRepository.findWithQuestionsById(id)
                .or(() -> quizRepository.findById(id))
                .orElse(null);
        if (existing == null) {
            return false;
        }
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        if (currentUserOpt.isPresent() && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            StudentAccessResolver.TrainerCourseStudentAccess access =
                    studentAccessResolver.resolveTrainerCourseStudentAccess(Objects.requireNonNull(currentUserOpt.get()));
            Map<String, String> studentTokens = buildStudentTokenMapForQuiz(existing);
            if (!isQuizAccessibleToTrainer(existing, access, studentTokens, false)) {
                throw new AccessDeniedException("Trainers can only delete quizzes for their assigned batch courses");
            }
        }
        quizRepository.deleteById(id);
        return true;
    }

    @NonNull
    public List<QuizAttemptSummaryDto> getAllScopedQuizAttempts() {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        LmsUserDetails currentUser = AuthContextUtils.getCurrentUser().orElse(null);
        List<Quiz> scopedQuizzes = loadScopedQuizzesRaw(currentUser);
        if (scopedQuizzes.isEmpty()) {
            return new ArrayList<>();
        }

        Map<String, Quiz> quizById = new HashMap<>(scopedQuizzes.size());
        for (Quiz quiz : scopedQuizzes) {
            if (quiz == null) {
                continue;
            }
            String qid = quiz.getId();
            if (qid != null && !qid.isBlank()) {
                quizById.put(qid, quiz);
            }
        }
        if (quizById.isEmpty()) {
            return new ArrayList<>();
        }

        Set<String> allowedTrainerStudents = null;
        StudentAccessResolver.TrainerCourseStudentAccess trainerCourseAccess = null;
        if (currentUser != null && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            trainerCourseAccess = studentAccessResolver.resolveTrainerCourseStudentAccess(currentUser);
            allowedTrainerStudents = trainerCourseAccess.allAllowedStudentIds();
        }

        List<QuizAttempt> allAttempts = quizAttemptRepository.findByQuizIdIn(new ArrayList<>(quizById.keySet()));
        List<QuizAttempt> visibleAttempts = new ArrayList<>();
        Set<String> studentIdsForBatchLookup = new LinkedHashSet<>();

        for (QuizAttempt attempt : allAttempts) {
            if (attempt == null) {
                continue;
            }
            String qid = attempt.getQuizId();
            Quiz quiz = qid != null ? quizById.get(qid) : null;
            if (quiz == null) {
                continue;
            }
            String sid = attempt.getStudentId();
            if (trainerCourseAccess != null) {
                if (!trainerCourseAccess.canAccessStudentForCourse(
                        sid, StudentAccessResolver.parseLongSafe(quiz.getCourseId()), quiz.getCourse())) {
                    continue;
                }
            } else if (allowedTrainerStudents != null && (sid == null || !allowedTrainerStudents.contains(sid))) {
                continue;
            }
            visibleAttempts.add(attempt);
            if (sid != null && !sid.isBlank()) {
                String existingBatch = attempt.getBatch();
                if (existingBatch == null || existingBatch.isBlank() || existingBatch.equals(sid)) {
                    studentIdsForBatchLookup.add(sid);
                }
            }
        }

        if (visibleAttempts.isEmpty()) {
            return new ArrayList<>();
        }

        Map<String, String> primaryBatchByStudentId = new HashMap<>();
        if (!studentIdsForBatchLookup.isEmpty() && batchRepository != null) {
            List<Object[]> summaries = batchRepository.findBatchSummariesByStudentIdIn(new ArrayList<>(studentIdsForBatchLookup));
            for (Object[] row : summaries) {
                if (row == null || row.length < 3 || row[0] == null || row[2] == null) {
                    continue;
                }
                String sid = row[0].toString();
                String batchName = row[2].toString();
                if (!batchName.isBlank()) {
                    primaryBatchByStudentId.putIfAbsent(sid, batchName);
                }
            }
        }

        List<QuizAttemptSummaryDto> results = new ArrayList<>(visibleAttempts.size());
        for (QuizAttempt attempt : visibleAttempts) {
            String qid = attempt.getQuizId();
            Quiz quiz = qid != null ? quizById.get(qid) : null;
            if (quiz == null || qid == null) {
                continue;
            }
            String id = attempt.getId();
            String sid = attempt.getStudentId();
            String sName = attempt.getStudentName();
            String qName = quiz.getName();
            String resolvedBatch = attempt.getBatch();
            if ((resolvedBatch == null || resolvedBatch.isBlank() || (sid != null && resolvedBatch.equals(sid))) && sid != null) {
                String primaryBatch = primaryBatchByStudentId.get(sid);
                if (primaryBatch != null && !primaryBatch.isBlank()) {
                    resolvedBatch = primaryBatch;
                }
            }
            int maxScore = quiz.getQuestionsCount() != null && quiz.getQuestionsCount() > 0
                    ? quiz.getQuestionsCount()
                    : 0;

            results.add(new QuizAttemptSummaryDto(
                    id != null ? id : "",
                    qid,
                    qName != null ? qName : "Untitled Quiz",
                    sid != null ? sid : "",
                    sName != null && !sName.isBlank() ? sName : (sid != null ? sid : "Learner"),
                    quiz.getCourseId(),
                    attempt.getCourse() != null && !attempt.getCourse().isBlank() ? attempt.getCourse() : quiz.getCourse(),
                    resolvedBatch,
                    attempt.getScore(),
                    maxScore > 0 ? maxScore : null,
                    attempt.getPercentage(),
                    attempt.getAttemptDate(),
                    attempt.getTimeTaken(),
                    attempt.getStatus()
            ));
        }

        return results;
    }

    public List<QuizAttempt> getQuizResults(String quizId) {
        AuthContextUtils.requireAnyRoleIfAuthenticated("ADMIN", "TRAINER");
        if (quizId == null || quizId.isBlank()) {
            return List.of();
        }
        Quiz quiz = quizRepository.findById(quizId).orElse(null);
        Optional<LmsUserDetails> currentUserOpt = AuthContextUtils.getCurrentUser();
        LmsUserDetails currentUser = currentUserOpt.orElse(null);
        if (currentUser != null && AuthContextUtils.isTrainer() && studentAccessResolver != null) {
            if (quiz == null) {
                return List.of();
            }
            StudentAccessResolver.TrainerCourseStudentAccess access =
                    studentAccessResolver.resolveTrainerCourseStudentAccess(currentUser);
            Map<String, String> studentTokens = buildStudentTokenMapForQuiz(quiz);
            if (!isQuizAccessibleToTrainer(quiz, access, studentTokens, false)) {
                throw new AccessDeniedException("Trainers can only view results for quizzes in their assigned batch courses");
            }
            Long cid = StudentAccessResolver.parseLongSafe(quiz.getCourseId());
            List<QuizAttempt> attempts = quizAttemptRepository.findWithAnswersByQuizId(quizId);
            List<QuizAttempt> scoped = new ArrayList<>(attempts.size());
            for (QuizAttempt attempt : attempts) {
                if (attempt != null && access.canAccessStudentForCourse(attempt.getStudentId(), cid, quiz.getCourse())) {
                    scoped.add(attempt);
                }
            }
            return scoped;
        }
        return quizAttemptRepository.findWithAnswersByQuizId(quizId);
    }

    public Optional<QuizAttempt> getStudentResultForQuiz(@NonNull String quizId, @Nullable String requestedStudentId) {
        String effectiveStudentId = studentAccessResolver != null
                ? studentAccessResolver.resolveEffectiveStudentId(requestedStudentId)
                : requestedStudentId;
        if (effectiveStudentId == null || effectiveStudentId.isBlank()) {
            return Optional.empty();
        }
        return quizAttemptRepository.findWithAnswersByQuizIdAndStudentId(quizId, effectiveStudentId)
                .or(() -> quizAttemptRepository.findByQuizIdAndStudentId(quizId, effectiveStudentId));
    }

    @Transactional
    public QuizAttempt submitQuizAttempt(@NonNull String quizId, QuizSubmitRequest request) {
        if (quizId == null || quizId.isBlank()) {
            throw new BadRequestException("Quiz ID is required");
        }
        if (request == null) {
            throw new BadRequestException("Quiz submission request is required");
        }
        Quiz quiz = quizRepository.findWithQuestionsById(quizId)
                .or(() -> quizRepository.findById(quizId))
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
        String quizScope = quiz.getScope() != null ? quiz.getScope().trim() : "";
        boolean quizUsesSpecificBatch = "Specific Batches".equalsIgnoreCase(quizScope);
        String resolvedBatch = quizUsesSpecificBatch && quiz.getBatch() != null && !quiz.getBatch().isBlank()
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

        QuizAttempt savedAttempt = quizAttemptRepository.save(attempt);
        if (notificationService != null) {
            try {
                notificationService.createNotification(
                        resolvedStudentId,
                        "student",
                        "reminder",
                        "ClipboardList",
                        "Quiz Result Published: " + (quiz.getName() != null ? quiz.getName() : "Quiz"),
                        "You scored " + correctCount + "/" + totalQuestions
                                + " (" + percentage + "% — " + verdict + ").",
                        "quiz",
                        quizId);
            } catch (RuntimeException ignored) {
                // Notification failure must not block quiz result persistence
            }
        }
        return savedAttempt;
    }

    public QuizStatsDto getQuizStats() {
        LmsUserDetails currentUser = AuthContextUtils.getCurrentUser().orElse(null);
        if (!AuthContextUtils.isTrainer()) {
            long total = 0;
            long published = 0;
            long drafts = 0;
            long imported = 0;
            List<Object[]> countRows = quizRepository.getQuizAggregateCounts();
            if (countRows != null && !countRows.isEmpty() && countRows.get(0) != null && countRows.get(0).length >= 4) {
                Object[] row = countRows.get(0);
                total = row[0] instanceof Number n ? n.longValue() : 0L;
                published = row[1] instanceof Number n ? n.longValue() : 0L;
                drafts = row[2] instanceof Number n ? n.longValue() : 0L;
                imported = row[3] instanceof Number n ? n.longValue() : 0L;
            }
            Double avg = quizAttemptRepository.findAveragePercentage();
            String avgScorePercent = avg != null ? Math.round(avg) + "%" : "0%";
            return new QuizStatsDto(total, published, drafts, imported, avgScorePercent);
        }

        List<Quiz> scopedQuizzes = loadScopedQuizzesRaw(currentUser);
        long total = scopedQuizzes.size();
        long published = 0;
        long drafts = 0;
        long imported = 0;
        Set<String> scopedIds = new LinkedHashSet<>(scopedQuizzes.size());

        for (Quiz q : scopedQuizzes) {
            if (q == null) {
                continue;
            }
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

        Double avg = scopedIds.isEmpty() ? null : quizAttemptRepository.findAveragePercentageByQuizIdIn(scopedIds);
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
        LmsUserDetails currentUser = AuthContextUtils.getCurrentUser().orElse(null);
        if (currentUser != null && AuthContextUtils.isStudent() && studentAccessResolver != null) {
            ownIds.addAll(studentAccessResolver.resolveOwnStudentIds(currentUser));
        }
        String fallbackName = currentUser != null ? currentUser.getName() : null;
        String studentName = student != null ? student.getName() : fallbackName;

        Set<Long> enrolledCourseIds = studentAccessResolver != null
                ? new LinkedHashSet<>(studentAccessResolver.resolveStudentEnrolledCourseIds(ownIds))
                : new LinkedHashSet<>();
        Set<String> enrolledCourseTitles = studentAccessResolver != null
                ? new LinkedHashSet<>(studentAccessResolver.resolveStudentEnrolledCourseTitlesLower(ownIds))
                : new LinkedHashSet<>();
        Set<String> studentBatchKeys = studentAccessResolver != null
                ? new LinkedHashSet<>(studentAccessResolver.resolveStudentBatchKeys(ownIds, student != null ? student.getBatch() : null))
                : new LinkedHashSet<>();

        List<Quiz> publishedQuizzes = quizRepository.findByStatusIgnoreCase("Published");
        List<Quiz> filtered = new ArrayList<>();
        for (Quiz quiz : publishedQuizzes) {
            if (quiz != null && isQuizVisibleToStudentPrecomputed(
                    quiz, ownIds, studentName, enrolledCourseIds, enrolledCourseTitles, studentBatchKeys)) {
                filtered.add(toDetachedQuizSummary(quiz));
            }
        }

        if (filtered.isEmpty()) {
            return List.of();
        }

        Map<String, QuizAttempt> attemptsByQuizId = new HashMap<>();
        List<String> validIds = new ArrayList<>(ownIds.size());
        for (String sid : ownIds) {
            if (sid != null && !sid.isBlank()) {
                validIds.add(sid);
            }
        }
        if (!validIds.isEmpty()) {
            for (QuizAttempt attempt : quizAttemptRepository.findByStudentIdIn(validIds)) {
                if (attempt != null && attempt.getQuizId() != null) {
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

    private String resolveStudentDisplayName(@NonNull String studentId) {
        if (studentRepository != null) {
            Student st = studentRepository.findById(studentId).orElse(null);
            String stName = st != null ? st.getName() : null;
            if (stName != null && !stName.isBlank()) {
                return stName;
            }
        }
        if (appUserRepository != null) {
            AppUser user = appUserRepository.findById(studentId).orElse(null);
            String uName = user != null ? user.getName() : null;
            if (uName != null && !uName.isBlank()) {
                return uName;
            }
        }
        return AuthContextUtils.getCurrentUserName().orElse(studentId);
    }

    private String resolveStudentPrimaryBatch(@NonNull String studentId) {
        if (studentRepository != null) {
            Student st = studentRepository.findById(studentId).orElse(null);
            String stBatch = st != null ? st.getBatch() : null;
            if (stBatch != null && !stBatch.isBlank() && !"Unassigned".equalsIgnoreCase(stBatch)) {
                return stBatch;
            }
        }
        if (batchRepository != null) {
            List<String> singleStudent = new ArrayList<>(1);
            singleStudent.add(studentId);
            List<Object[]> summaries = batchRepository.findBatchSummariesByStudentIdIn(singleStudent);
            if (!summaries.isEmpty() && summaries.get(0)[2] != null) {
                return summaries.get(0)[2].toString();
            }
        }
        return "";
    }

    @Nullable
    private Map<String, String> buildStudentTokenMapForQuiz(@NonNull Quiz quiz) {
        if (!isIndividualStudentsQuizScope(quiz)) {
            return new HashMap<>(0);
        }
        return loadStudentTokenMap();
    }

    @Nullable
    private Map<String, String> buildStudentTokenMapIfNeeded(@NonNull List<Quiz> quizzes) {
        boolean hasIndividual = false;
        for (Quiz q : quizzes) {
            if (q != null && isIndividualStudentsQuizScope(q)) {
                hasIndividual = true;
                break;
            }
        }
        if (!hasIndividual) {
            return new HashMap<>(0);
        }
        return loadStudentTokenMap();
    }

    private static boolean isIndividualStudentsQuizScope(@NonNull Quiz quiz) {
        String scope = quiz.getScope();
        return scope != null && "Individual Students".equalsIgnoreCase(scope.trim());
    }

    @Nullable
    private Map<String, String> loadStudentTokenMap() {
        if (studentRepository == null) {
            return null;
        }
        Map<String, String> tokenToStudentId = new HashMap<>();
        for (Object[] row : studentRepository.findAllIdNameAndBatch()) {
            if (row == null || row.length < 2 || row[0] == null) {
                continue;
            }
            String sid = row[0].toString();
            String sName = row[1] != null ? row[1].toString() : null;
            tokenToStudentId.put(sid.trim().toLowerCase(Locale.ROOT), sid);
            if (sName != null && !sName.isBlank()) {
                tokenToStudentId.putIfAbsent(sName.trim().toLowerCase(Locale.ROOT), sid);
            }
        }
        return tokenToStudentId;
    }

    private static boolean isQuizAccessibleToTrainer(
            Quiz quiz,
            StudentAccessResolver.TrainerCourseStudentAccess access,
            @Nullable Map<String, String> studentTokenToId,
            boolean requireAllTargets) {
        StudentAccessResolver.TrainerTeachingScope scope = access.teachingScope();
        Long cid = StudentAccessResolver.parseLongSafe(quiz.getCourseId());
        String courseTitle = quiz.getCourse();
        if (!scope.teachesCourse(cid, courseTitle)) {
            return false;
        }
        String quizScope = quiz.getScope() != null ? quiz.getScope().trim() : "";
        if ("Individual Students".equalsIgnoreCase(quizScope)) {
            if (studentTokenToId == null) {
                return true;
            }
            String rawTargets = quiz.getBatch();
            if (rawTargets == null || rawTargets.isBlank()) {
                return !requireAllTargets;
            }
            int validTokens = 0;
            int matchedTokens = 0;
            for (String token : rawTargets.split(",")) {
                String trimmed = token.trim();
                if (trimmed.isEmpty()) {
                    continue;
                }
                validTokens++;
                String resolvedStudentId = studentTokenToId.get(trimmed.toLowerCase(Locale.ROOT));
                if (resolvedStudentId != null && access.canAccessStudentForCourse(resolvedStudentId, cid, courseTitle)) {
                    matchedTokens++;
                }
            }
            if (validTokens == 0) {
                return false;
            }
            return requireAllTargets ? matchedTokens == validTokens : matchedTokens > 0;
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
            return requireAllTargets ? matchedTokens == validTokens : matchedTokens > 0;
        }
        return true;
    }

    private boolean isQuizVisibleToCurrentStudent(
            @Nullable Quiz quiz,
            @NonNull Set<String> ownIds,
            @Nullable Student student,
            @Nullable String fallbackName) {
        if (quiz == null) {
            return false;
        }
        if (studentAccessResolver == null) {
            return true;
        }
        Set<Long> enrolledCourseIds = studentAccessResolver.resolveStudentEnrolledCourseIds(ownIds);
        Set<String> enrolledCourseTitles = studentAccessResolver.resolveStudentEnrolledCourseTitlesLower(ownIds);
        Set<String> studentBatchKeys = studentAccessResolver.resolveStudentBatchKeys(
                ownIds, student != null ? student.getBatch() : null);
        String studentName = student != null ? student.getName() : fallbackName;
        return isQuizVisibleToStudentPrecomputed(
                quiz, ownIds, studentName, enrolledCourseIds, enrolledCourseTitles, studentBatchKeys);
    }

    private static boolean isQuizVisibleToStudentPrecomputed(
            @Nullable Quiz quiz,
            @NonNull Set<String> ownIds,
            @Nullable String studentName,
            @NonNull Set<Long> enrolledCourseIds,
            @NonNull Set<String> enrolledCourseTitles,
            @NonNull Set<String> studentBatchKeys) {
        if (quiz == null) {
            return false;
        }
        Long cid = StudentAccessResolver.parseLongSafe(quiz.getCourseId());
        boolean hasCourseRestriction = cid != null || (quiz.getCourse() != null && !quiz.getCourse().isBlank());
        if (hasCourseRestriction) {
            boolean enrolledInCourse = false;
            if (cid != null) {
                enrolledInCourse = enrolledCourseIds.contains(cid);
            } else if (quiz.getCourse() != null && !quiz.getCourse().isBlank()) {
                enrolledInCourse = enrolledCourseTitles.contains(quiz.getCourse().trim().toLowerCase(Locale.ROOT));
            }
            if (!enrolledInCourse) {
                return false;
            }
        }

        String scope = quiz.getScope() != null ? quiz.getScope().trim() : "";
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

        return hasCourseRestriction;
    }
}
