package com.lms.backend.quiz.dto;

import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;

/**
 * Lightweight projection of a completed quiz attempt enriched with quiz metadata for Gradebook views.
 */
public record QuizAttemptSummaryDto(
        @NonNull String id,
        @NonNull String quizId,
        @NonNull String quizName,
        @NonNull String studentId,
        @NonNull String studentName,
        @Nullable String courseId,
        @Nullable String course,
        @Nullable String batch,
        @Nullable Integer score,
        @Nullable Integer maxScore,
        @Nullable Integer percentage,
        @Nullable String attemptDate,
        @Nullable String timeTaken,
        @Nullable String status
) {
}
