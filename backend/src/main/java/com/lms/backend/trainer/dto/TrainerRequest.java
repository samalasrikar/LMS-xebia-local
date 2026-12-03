package com.lms.backend.trainer.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

import java.util.List;

@Data
public class TrainerRequest {

    @NotBlank(message = "Trainer full name is required")
    private String name;

    @NotBlank(message = "Email address is required")
    @Email(message = "Enter a valid email address")
    private String email;

    private String phoneNumber;
    private String specialization;
    private Boolean canEditCourseContent;

    @Deprecated
    private List<String> batchIds;

    // Optional compatibility metadata fields retained for existing API callers
    private String role;
    private String dept;
    private String department;
    private String status;
    private String img;
    private Integer courses;
    private Integer learners;
    private Double rating;
}
