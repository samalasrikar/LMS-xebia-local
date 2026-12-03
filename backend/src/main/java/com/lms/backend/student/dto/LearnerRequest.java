package com.lms.backend.student.dto;

import lombok.Data;

import java.util.List;

@Data
public class LearnerRequest {
    private String name;
    private String email;
    private String phoneNumber;
    private String department;
    private String dept;
    private String status;
    private List<String> batchIds;
    private List<Long> courseIds;
}
