package com.lms.backend.quiz;

import com.lms.backend.assignment.AssignmentService;
import com.lms.backend.batch.BatchRepository;
import com.lms.backend.quiz.dto.QuizAttemptSummaryDto;
import com.lms.backend.quiz.dto.QuizSubmitRequest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@SuppressWarnings("null")
public class QuizServiceTest {

    @Mock
    private QuizRepository quizRepository;

    @Mock
    private QuizAttemptRepository quizAttemptRepository;

    @Mock
    private BatchRepository batchRepository;

    @InjectMocks
    private QuizService quizService;

    @Test
    public void testSubmitQuizAttempt_PassVerdict() {
        // Arrange
        Quiz quiz = new Quiz();
        quiz.setId("quiz-1");
        quiz.setName("React State Management");
        quiz.setPassingMarks(2);
        
        List<QuizQuestion> questions = new ArrayList<>();
        questions.add(new QuizQuestion("Q1", "A", "B", "C", "D", "B"));
        questions.add(new QuizQuestion("Q2", "A", "B", "C", "D", "B"));
        questions.add(new QuizQuestion("Q3", "A", "B", "C", "D", "A"));
        quiz.setQuestions(questions);

        when(quizRepository.findById("quiz-1")).thenReturn(Optional.of(quiz));

        QuizSubmitRequest request = new QuizSubmitRequest();
        request.setStudentId("s4");
        request.setStudentName("Jane Doe");
        request.setTimeTaken("5 mins");

        QuizSubmitRequest.AnswerSubmission ans1 = new QuizSubmitRequest.AnswerSubmission();
        ans1.setQuestion("Q1");
        ans1.setStudentAnswer("B"); // Correct

        QuizSubmitRequest.AnswerSubmission ans2 = new QuizSubmitRequest.AnswerSubmission();
        ans2.setQuestion("Q2");
        ans2.setStudentAnswer("B"); // Correct

        QuizSubmitRequest.AnswerSubmission ans3 = new QuizSubmitRequest.AnswerSubmission();
        ans3.setQuestion("Q3");
        ans3.setStudentAnswer("B"); // Incorrect (correct is A)

        List<QuizSubmitRequest.AnswerSubmission> answers = Arrays.asList(ans1, ans2, ans3);
        request.setAnswers(answers);

        when(quizAttemptRepository.findByQuizIdAndStudentId("quiz-1", "s4")).thenReturn(Optional.empty());
        when(quizAttemptRepository.save(any(QuizAttempt.class))).thenAnswer(invocation -> (QuizAttempt) invocation.getArgument(0));

        // Act
        QuizAttempt result = quizService.submitQuizAttempt("quiz-1", request);

        // Assert
        assertNotNull(result);
        assertEquals(2, result.getScore());
        assertEquals(67, result.getPercentage());
        assertEquals("Pass", result.getStatus());
        verify(quizAttemptRepository, times(1)).save(any(QuizAttempt.class));
    }

    @Test
    public void testSubmitQuizAttempt_FailVerdict() {
        // Arrange
        Quiz quiz = new Quiz();
        quiz.setId("quiz-1");
        quiz.setName("React State Management");
        quiz.setPassingMarks(2);
        
        List<QuizQuestion> questions = new ArrayList<>();
        questions.add(new QuizQuestion("Q1", "A", "B", "C", "D", "B"));
        questions.add(new QuizQuestion("Q2", "A", "B", "C", "D", "B"));
        quiz.setQuestions(questions);

        when(quizRepository.findById("quiz-1")).thenReturn(Optional.of(quiz));

        QuizSubmitRequest request = new QuizSubmitRequest();
        request.setStudentId("s4");
        request.setAnswers(new ArrayList<>()); // 0 correct answers

        when(quizAttemptRepository.findByQuizIdAndStudentId("quiz-1", "s4")).thenReturn(Optional.empty());
        when(quizAttemptRepository.save(any(QuizAttempt.class))).thenAnswer(invocation -> (QuizAttempt) invocation.getArgument(0));

        // Act
        QuizAttempt result = quizService.submitQuizAttempt("quiz-1", request);

        // Assert
        assertEquals(0, result.getScore());
        assertEquals(0, result.getPercentage());
        assertEquals("Fail", result.getStatus());
    }

    @Test
    public void testCreateQuiz_ValidationRequiredName() {
        Quiz quiz = new Quiz();
        quiz.setName(""); // Empty name
        
        assertThrows(IllegalArgumentException.class, () -> {
            quizService.createQuiz(quiz);
        });
    }

    @Test
    public void testCreateQuiz_ValidationPublishNoQuestions() {
        Quiz quiz = new Quiz();
        quiz.setName("Vite Configuration");
        quiz.setStatus("Published");
        quiz.setQuestions(new ArrayList<>()); // Empty questions list
        
        assertThrows(IllegalArgumentException.class, () -> {
            quizService.createQuiz(quiz);
        });
    }

    @Test
    public void testGetAllScopedQuizAttempts_ResolvesQuizMetadataAndBatch() {
        Quiz quiz = new Quiz();
        quiz.setId("quiz-10");
        quiz.setName("Spring IoC Quiz");
        quiz.setCourseId("6");
        quiz.setCourse("Java and Spring Boot");
        quiz.setScope("Individual Students");
        quiz.setBatch("STU-1");
        quiz.setQuestionsCount(5);
        quiz.setStatus("Published");

        QuizAttempt attempt = new QuizAttempt();
        attempt.setId("att-10");
        attempt.setQuizId("quiz-10");
        attempt.setStudentId("STU-1");
        attempt.setStudentName("Ananya Iyer");
        attempt.setCourse("Java and Spring Boot");
        attempt.setBatch("STU-1");
        attempt.setScore(4);
        attempt.setPercentage(80);
        attempt.setAttemptDate("Dec 5, 2026");
        attempt.setTimeTaken("3 mins");
        attempt.setStatus("Pass");

        when(quizRepository.findAll()).thenReturn(List.of(quiz));
        when(quizAttemptRepository.findByQuizIdIn(anyCollection())).thenReturn(List.of(attempt));
        when(batchRepository.findBatchSummariesByStudentIdIn(List.of("STU-1")))
                .thenReturn(List.<Object[]>of(new Object[]{"STU-1", "BT-9269", "Batch A"}));

        List<QuizAttemptSummaryDto> results = quizService.getAllScopedQuizAttempts();

        assertEquals(1, results.size());
        QuizAttemptSummaryDto dto = results.get(0);
        assertEquals("Spring IoC Quiz", dto.quizName());
        assertEquals("Batch A", dto.batch());
        assertEquals(4, dto.score());
        assertEquals(5, dto.maxScore());
        assertEquals(80, dto.percentage());
        assertEquals("Pass", dto.status());
    }

    @Test
    public void testAssignmentParseDueDateTime_SupportsIsoAndDisplayFormats() {
        LocalDateTime isoDate = AssignmentService.parseDueDateTime("2026-12-15", false);
        LocalDateTime displayDate = AssignmentService.parseDueDateTime("Dec 15, 2026", false);
        assertEquals(isoDate, displayDate);
        assertEquals(2026, isoDate.getYear());
        assertEquals(12, isoDate.getMonthValue());
        assertEquals(15, isoDate.getDayOfMonth());
    }
}
