package com.lms.backend.quiz;

import com.lms.backend.exception.BadRequestException;
import com.lms.backend.quiz.dto.QuizSubmitRequest;
import com.lms.backend.quiz.dto.QuizStatsDto;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentRepository;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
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

    @PostConstruct
    public void seedInitialData() {
        // Seeding disabled to clean up dummy data
    }

    public List<Quiz> getAllQuizzes() {
        return quizRepository.findAll();
    }

    public Optional<Quiz> getQuizById(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        return quizRepository.findById(id);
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
        quiz.setCreatedDate(LocalDate.now().format(DISPLAY_DATE_FORMATTER));
        quiz.setQuestionsCount(quiz.getQuestions() != null ? quiz.getQuestions().size() : 0);
        return quizRepository.save(quiz);
    }

    @Transactional
    public Optional<Quiz> updateQuiz(@NonNull String id, @Nullable Quiz updatedQuiz) {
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
        return Optional.of(quizRepository.save(existing));
    }

    @Transactional
    public boolean deleteQuiz(@NonNull String id) {
        if (id == null || id.isBlank()) {
            return false;
        }
        if (quizRepository.existsById(id)) {
            quizRepository.deleteById(id);
            return true;
        }
        return false;
    }

    public List<QuizAttempt> getQuizResults(String quizId) {
        return quizAttemptRepository.findByQuizId(quizId);
    }

    public Optional<QuizAttempt> getStudentResultForQuiz(String quizId, String studentId) {
        return quizAttemptRepository.findByQuizIdAndStudentId(quizId, studentId);
    }

    @Transactional
    public QuizAttempt submitQuizAttempt(@NonNull String quizId, QuizSubmitRequest request) {
        if (quizId == null || quizId.isBlank()) {
            throw new BadRequestException("Quiz ID is required");
        }
        Quiz quiz = quizRepository.findById(quizId)
                .orElseThrow(() -> new IllegalArgumentException("Quiz not found with ID: " + quizId));

        Map<String, String> submittedAnswersByQuestion = new HashMap<>();
        if (request.getAnswers() != null) {
            for (QuizSubmitRequest.AnswerSubmission ans : request.getAnswers()) {
                if (ans != null && ans.getQuestion() != null) {
                    String normalizedQuestion = ans.getQuestion().trim().toLowerCase(Locale.ROOT);
                    submittedAnswersByQuestion.putIfAbsent(
                            normalizedQuestion,
                            ans.getStudentAnswer() != null ? ans.getStudentAnswer() : "");
                }
            }
        }

        List<QuizQuestion> questions = quiz.getQuestions() != null ? quiz.getQuestions() : List.of();
        List<QuizAttemptAnswer> attemptAnswers = new ArrayList<>(questions.size());
        int correctCount = 0;

        for (QuizQuestion q : questions) {
            String key = q.getQuestion() != null ? q.getQuestion().trim().toLowerCase(Locale.ROOT) : "";
            String studentAnswer = submittedAnswersByQuestion.getOrDefault(key, "");
            String correctAnswer = q.getCorrectAnswer() != null ? q.getCorrectAnswer() : "";

            boolean isCorrect = studentAnswer.trim().equalsIgnoreCase(correctAnswer.trim());
            if (isCorrect) {
                correctCount++;
            }

            attemptAnswers.add(new QuizAttemptAnswer(q.getQuestion(), studentAnswer, q.getCorrectAnswer()));
        }

        int percentage = questions.isEmpty() ? 0 : (int) Math.round(((double) correctCount / questions.size()) * 100);
        int passingMarks = quiz.getPassingMarks() != null ? quiz.getPassingMarks() : 0;
        String verdict = correctCount >= passingMarks ? "Pass" : "Fail";

        // Remove existing attempts by the same student on this quiz to simulate a retake/single active attempt
        QuizAttempt existingAttempt = quizAttemptRepository.findByQuizIdAndStudentId(quizId, request.getStudentId()).orElse(null);
        if (existingAttempt != null) {
            quizAttemptRepository.delete(existingAttempt);
        }

        QuizAttempt attempt = new QuizAttempt();
        attempt.setId("attempt_" + System.currentTimeMillis());
        attempt.setQuizId(quizId);
        attempt.setStudentId(request.getStudentId());
        attempt.setStudentName(request.getStudentName() != null ? request.getStudentName() : "Jane Doe");
        attempt.setCourse(quiz.getCourse());
        attempt.setBatch(quiz.getBatch() != null ? quiz.getBatch() : "B-2024-Q1");
        attempt.setScore(correctCount);
        attempt.setPercentage(percentage);
        attempt.setAttemptDate(LocalDate.now().format(DISPLAY_DATE_FORMATTER));
        attempt.setTimeTaken(request.getTimeTaken() != null ? request.getTimeTaken() : "1 mins");
        attempt.setStatus(verdict);
        attempt.setAnswers(attemptAnswers);

        return quizAttemptRepository.save(attempt);
    }

    public QuizStatsDto getQuizStats() {
        long total = quizRepository.count();
        long published = quizRepository.countByStatusIgnoreCase("Published");
        long drafts = quizRepository.countByStatusIgnoreCase("Draft");
        long imported = quizRepository.countImportedDrafts();

        Double avg = quizAttemptRepository.findAveragePercentage();
        String avgScorePercent = avg != null ? Math.round(avg) + "%" : "78%";

        return new QuizStatsDto(total, published, drafts, imported, avgScorePercent);
    }

    public List<Quiz> getQuizzesForStudent(@NonNull String studentId) {
        if (studentId == null || studentId.isBlank()) {
            return Collections.emptyList();
        }
        Optional<Student> studentOpt = studentRepository.findById(studentId);
        if (studentOpt.isEmpty()) {
            return Collections.emptyList();
        }

        Student student = studentOpt.get();
        List<Quiz> publishedQuizzes = quizRepository.findByStatusIgnoreCase("Published");

        List<Quiz> filtered = publishedQuizzes.stream()
                .filter(quiz -> isQuizVisibleToStudent(quiz, student))
                .toList();

        if (filtered.isEmpty()) {
            return List.of();
        }

        Map<String, QuizAttempt> attemptsByQuizId = new HashMap<>();
        for (QuizAttempt attempt : quizAttemptRepository.findByStudentId(studentId)) {
            if (attempt.getQuizId() != null) {
                attemptsByQuizId.putIfAbsent(attempt.getQuizId(), attempt);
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

    private static boolean isQuizVisibleToStudent(Quiz quiz, Student student) {
        String scope = quiz.getScope();
        if (scope == null || scope.trim().isEmpty() || scope.equalsIgnoreCase("Entire Course")) {
            return true;
        }
        String batchField = quiz.getBatch();
        if (batchField == null || batchField.trim().isEmpty()) {
            return false;
        }
        String[] items = batchField.split(",");
        if (scope.equalsIgnoreCase("Specific Batches")) {
            for (String item : items) {
                if (item.trim().equalsIgnoreCase(student.getBatch())) {
                    return true;
                }
            }
            return false;
        }
        if (scope.equalsIgnoreCase("Individual Students")) {
            for (String item : items) {
                if (item.trim().equalsIgnoreCase(student.getName())) {
                    return true;
                }
            }
        }
        return false;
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
}
