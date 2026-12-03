package com.lms.backend.trainer.dto;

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
public class TrainerResponse {

    private String id;
    private String name;
    private String email;
    private String phoneNumber;
    private String specialization;
    private String role;
    private String systemRole;
    private String dept;
    private String status;
    private boolean active;
    private boolean mustChangePassword;
    private boolean canEditCourseContent;
    private String passwordSetupStatus;
    private LocalDateTime tempPasswordExpiresAt;
    private LocalDateTime registrationDate;
    private Integer courses;
    private Integer batchesCount;
    private Integer assignmentsCount;
    private Integer learners;
    private Double rating;
    private String img;
    private List<BatchRef> batches;
    private List<CourseRef> assignedCourses;
    private List<BatchAssignmentGroup> assignmentGroups;

    @Data
    @AllArgsConstructor
    @NoArgsConstructor
    public static class BatchRef {
        private String id;
        private String name;
        private String status;
    }

    @Data
    @AllArgsConstructor
    @NoArgsConstructor
    public static class CourseRef {
        private Long id;
        private String title;
    }

    @Data
    @AllArgsConstructor
    @NoArgsConstructor
    public static class AssignedCourseDetail {
        private Long assignmentId;
        private Long courseId;
        private String courseTitle;
        private String assignedBy;
        private LocalDateTime assignedAt;
        private LocalDateTime updatedAt;
    }

    @Data
    @AllArgsConstructor
    @NoArgsConstructor
    public static class BatchAssignmentGroup {
        private String batchId;
        private String batchName;
        private String batchStatus;
        private List<AssignedCourseDetail> courses;
    }
}
