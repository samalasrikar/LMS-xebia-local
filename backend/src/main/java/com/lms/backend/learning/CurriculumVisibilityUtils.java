package com.lms.backend.learning;

import com.lms.backend.learning.category.Category;
import com.lms.backend.learning.course.Course;
import com.lms.backend.security.AuthContextUtils;

/**
 * Shared curriculum visibility rules across Course, Module, SubModule, and Content services.
 */
public final class CurriculumVisibilityUtils {

    private CurriculumVisibilityUtils() {
    }

    public static boolean isCourseVisibleToCurrentUser(Course course) {
        if (!AuthContextUtils.isStudent()) {
            return true;
        }
        if (course == null) {
            return false;
        }
        if (!course.isActive()) {
            return false;
        }
        String courseStatus = course.getStatus();
        if ("Draft".equalsIgnoreCase(courseStatus) || "Archived".equalsIgnoreCase(courseStatus)) {
            return false;
        }
        Category category = course.getCategory();
        if (category != null) {
            if (!category.isVisibleCatalog()) {
                return false;
            }
            String catStatus = category.getStatus();
            if ("Draft".equalsIgnoreCase(catStatus) || "Inactive".equalsIgnoreCase(catStatus)) {
                return false;
            }
            String publishState = category.getPublishState();
            if ("Draft".equalsIgnoreCase(publishState) || "Archived".equalsIgnoreCase(publishState)) {
                return false;
            }
        }
        return true;
    }
}
