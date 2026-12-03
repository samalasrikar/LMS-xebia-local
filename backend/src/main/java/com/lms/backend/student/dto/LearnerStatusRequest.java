package com.lms.backend.student.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class LearnerStatusRequest {
    @NotNull(message = "Active flag is required")
    private Boolean active;
}
