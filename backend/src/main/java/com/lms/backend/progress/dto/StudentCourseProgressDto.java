package com.lms.backend.progress.dto;

import java.time.LocalDateTime;

public record StudentCourseProgressDto(
        Long courseId,
        String title,
        String description,
        String thumbnail,
        String categoryName,
        String difficulty,
        String duration,
        int totalLessons,
        int completedLessons,
        int progressPercent,
        String status,
        LocalDateTime enrolledAt,
        LocalDateTime completedAt,
        LocalDateTime lastAccessedAt,
        Long lastSubModuleId,
        Long resumeModuleId,
        Long resumeSubModuleId,
        boolean directAssigned,
        String source,
        String trainerId,
        String trainerName,
        String trainerEmail,
        boolean trainerConflict
) {}
