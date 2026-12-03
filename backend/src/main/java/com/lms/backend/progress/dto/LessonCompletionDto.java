package com.lms.backend.progress.dto;

import java.time.LocalDateTime;

public record LessonCompletionDto(
        Long courseId,
        Long subModuleId,
        boolean completed,
        LocalDateTime completedAt,
        LocalDateTime lastAccessedAt,
        int totalLessons,
        int completedLessons,
        int progressPercent,
        String enrolmentStatus,
        LocalDateTime courseCompletedAt
) {}
