package com.lms.backend.student.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LearnerResponse {
    private String id;
    private String name;
    private String email;
    private String phoneNumber;
    private String department;
    private String status;
    private boolean active;
    private boolean mustChangePassword;
    private String passwordSetupStatus;
    private LocalDateTime tempPasswordExpiresAt;
    private LocalDateTime registrationDate;
    private String batch;
    private String course;
    private List<BatchRef> batches;
    private List<CourseRef> assignedCourses;
    private List<String> courses;
    private Integer progress;
    private double gpa;
    private int studyStreak;
    private String hours;
    private String avatar;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BatchRef {
        private String id;
        private String name;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CourseRef {
        private Long id;
        private String title;
        private boolean directAssigned;
        private String source;
        private int progressPercent;
        private String enrolmentStatus;
    }
}
