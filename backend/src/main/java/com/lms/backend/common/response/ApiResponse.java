package com.lms.backend.common.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.lang.Nullable;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ApiResponse<T> {

    private boolean success;

    @Nullable
    private String message;

    @Nullable
    private T data;

    private int status;

    @Builder.Default
    private LocalDateTime timestamp = LocalDateTime.now();
}