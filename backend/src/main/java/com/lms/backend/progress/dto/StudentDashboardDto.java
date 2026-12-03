package com.lms.backend.progress.dto;

import java.util.List;

public record StudentDashboardDto(
        StudentProfileSummary student,
        List<BatchSummary> batches,
        SummaryMetrics summary,
        List<StudentCourseProgressDto> courses,
        StudentCourseProgressDto continueLearning
) {
    public record StudentProfileSummary(
            String id,
            String name,
            String email,
            String department,
            String batchSummary
    ) {}

    public record BatchSummary(
            String id,
            String name,
            String status,
            String instructor
    ) {}

    public record SummaryMetrics(
            int enrolledCoursesCount,
            int inProgressCount,
            int completedCoursesCount,
            int pendingAssignmentsCount,
            int availableQuizzesCount,
            int upcomingEventsCount,
            int overallProgressPercent
    ) {}
}
