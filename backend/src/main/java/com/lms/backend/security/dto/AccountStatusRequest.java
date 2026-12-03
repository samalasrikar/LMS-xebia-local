package com.lms.backend.security.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class AccountStatusRequest {
    @NotNull(message = "Active flag is required")
    private Boolean active;
}
