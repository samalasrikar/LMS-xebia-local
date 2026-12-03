package com.lms.backend.progress.dto;

import com.lms.backend.learning.content.dto.ContentResponse;

import java.time.LocalDateTime;
import java.util.List;

public record StudentWorkspaceDto(
        StudentCourseProgressDto course,
        List<WorkspaceModuleDto> modules,
        Long recommendedSubModuleId
) {
    public record WorkspaceModuleDto(
            Long id,
            String title,
            String description,
            Integer sortOrder,
            List<WorkspaceSubModuleDto> subModules
    ) {}

    public record WorkspaceSubModuleDto(
            Long id,
            String title,
            String description,
            Integer sortOrder,
            boolean completed,
            LocalDateTime completedAt,
            LocalDateTime lastAccessedAt,
            List<ContentResponse> contents
    ) {}
}
