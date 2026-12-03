package com.lms.backend.security;

import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.HashSet;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

/**
 * Utility helpers for inspecting the active Spring Security authentication context.
 * Returns empty / false cleanly when invoked outside a Spring Security context
 * (e.g., plain unit tests with no SecurityContext authentication).
 */
public final class AuthContextUtils {

    private AuthContextUtils() {
    }

    public static Optional<LmsUserDetails> getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            return Optional.empty();
        }
        return extractUserFromAuthentication(auth);
    }

    private static Optional<LmsUserDetails> extractUserFromAuthentication(@NonNull Authentication auth) {
        Object principal = auth.getPrincipal();
        if (principal instanceof LmsUserDetails lmsUser) {
            return Optional.of(lmsUser);
        }
        if (principal instanceof UserDetails userDetails) {
            String role = extractPrimaryRole(userDetails.getAuthorities());
            if (role.isEmpty()) {
                return Optional.empty();
            }
            return Optional.of(new LmsUserDetails(
                    userDetails.getUsername(),
                    userDetails.getUsername(),
                    userDetails.getUsername(),
                    role,
                    null
            ));
        }
        if (principal instanceof String username && !"anonymousUser".equalsIgnoreCase(username)) {
            String role = extractPrimaryRole(auth.getAuthorities());
            if (role.isEmpty()) {
                return Optional.empty();
            }
            return Optional.of(new LmsUserDetails(username, username, username, role, null));
        }
        return Optional.empty();
    }

    public static boolean isAuthenticated() {
        return getCurrentUser().isPresent();
    }

    public static Optional<String> getCurrentUserId() {
        Optional<LmsUserDetails> user = getCurrentUser();
        return user.isPresent() ? toNonBlankOptional(user.get().getId()) : Optional.empty();
    }

    public static Optional<String> getCurrentUserEmail() {
        Optional<LmsUserDetails> user = getCurrentUser();
        return user.isPresent() ? toNonBlankOptional(user.get().getEmail()) : Optional.empty();
    }

    public static Optional<String> getCurrentUserName() {
        Optional<LmsUserDetails> user = getCurrentUser();
        return user.isPresent() ? toNonBlankOptional(user.get().getName()) : Optional.empty();
    }

    public static Optional<String> getCurrentRole() {
        Optional<LmsUserDetails> user = getCurrentUser();
        return user.isPresent() ? toNonBlankOptional(user.get().getRole()) : Optional.empty();
    }

    public static boolean hasRole(@Nullable String role) {
        if (role == null || role.isBlank()) {
            return false;
        }
        return hasAnyRole(role);
    }

    public static boolean hasAnyRole(@Nullable String... roles) {
        if (roles == null || roles.length == 0) {
            return false;
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            return false;
        }

        Set<String> targetRoles = normalizeTargetRoles(roles);
        if (targetRoles.isEmpty()) {
            return false;
        }

        if (hasMatchingAuthority(auth.getAuthorities(), targetRoles)) {
            return true;
        }

        Object principal = auth.getPrincipal();
        if (principal instanceof LmsUserDetails lmsUser) {
            String principalRole = stripRolePrefix(lmsUser.getRole());
            return !principalRole.isEmpty() && targetRoles.contains(principalRole);
        }
        if (principal instanceof UserDetails userDetails) {
            return hasMatchingAuthority(userDetails.getAuthorities(), targetRoles);
        }
        return false;
    }

    private static boolean hasMatchingAuthority(
            @Nullable Collection<? extends GrantedAuthority> authorities,
            @NonNull Set<String> targetRoles) {
        if (authorities == null) {
            return false;
        }
        for (GrantedAuthority authority : authorities) {
            if (authority == null) {
                continue;
            }
            String normalized = stripRolePrefix(authority.getAuthority());
            if (!normalized.isEmpty() && targetRoles.contains(normalized)) {
                return true;
            }
        }
        return false;
    }

    public static boolean isAdmin() {
        return hasRole("ADMIN");
    }

    public static boolean isTrainer() {
        return hasRole("TRAINER");
    }

    public static boolean isStudent() {
        return hasRole("STUDENT");
    }

    public static boolean canEditCourseContent() {
        if (isAdmin()) {
            return true;
        }
        Optional<LmsUserDetails> userOpt = getCurrentUser();
        if (userOpt.isPresent()) {
            LmsUserDetails user = userOpt.get();
            return "TRAINER".equalsIgnoreCase(user.getRole()) && user.isCanEditCourseContent();
        }
        return hasAuthorityExact(LmsUserDetails.PERM_COURSE_CONTENT_EDIT);
    }

    /**
     * Enforces explicit course-content editing permission when authenticated:
     * ADMIN is always permitted; TRAINER requires explicit {@code canEditCourseContent} authority
     * (never implied merely by teaching a course). Unauthenticated plain unit tests behave consistently
     * with {@link #requireAnyRoleIfAuthenticated(String...)}.
     */
    public static void requireCourseContentEditIfAuthenticated() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && !canEditCourseContent()) {
            throw new AccessDeniedException(
                    "Course content editing requires an explicit permission. Teaching a course does not grant content modification access.");
        }
    }

    private static boolean hasAuthorityExact(@NonNull String expectedAuthority) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            return false;
        }
        if (auth.getAuthorities() != null) {
            for (GrantedAuthority authority : auth.getAuthorities()) {
                if (authority != null && expectedAuthority.equals(authority.getAuthority())) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * Fail-closed role check requiring an authenticated caller with at least one matching role.
     */
    public static void requireAnyRole(@NonNull String... roles) {
        if (!isAuthenticated() || !hasAnyRole(roles)) {
            throw new AccessDeniedException("Access denied: required role " + String.join(" or ", roles));
        }
    }

    /**
     * Enforces role authorization whenever a SecurityContext authentication is present
     * (including anonymous HTTP requests via {@link AnonymousAuthenticationToken}), while
     * permitting plain unit tests that execute with a null {@link Authentication}.
     */
    public static void requireAnyRoleIfAuthenticated(@NonNull String... roles) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && !hasAnyRole(roles)) {
            throw new AccessDeniedException("Access denied: required role " + String.join(" or ", roles));
        }
    }

    private static Optional<String> toNonBlankOptional(@Nullable String value) {
        return (value != null && !value.isBlank()) ? Optional.of(value) : Optional.empty();
    }

    @NonNull
    private static Set<String> normalizeTargetRoles(@Nullable String... roles) {
        if (roles == null || roles.length == 0) {
            return new HashSet<>();
        }
        Set<String> normalized = new HashSet<>(roles.length * 2);
        for (String role : roles) {
            String stripped = stripRolePrefix(role);
            if (!stripped.isEmpty()) {
                normalized.add(stripped);
            }
        }
        return normalized;
    }

    private static String extractPrimaryRole(@Nullable Collection<? extends GrantedAuthority> authorities) {
        if (authorities == null) {
            return "";
        }
        for (GrantedAuthority authority : authorities) {
            if (authority == null) {
                continue;
            }
            String normalized = stripRolePrefix(authority.getAuthority());
            if (!normalized.isEmpty()) {
                return normalized;
            }
        }
        return "";
    }

    private static String stripRolePrefix(@Nullable String authority) {
        if (authority == null) {
            return "";
        }
        String upper = authority.trim().toUpperCase(Locale.ROOT);
        return upper.startsWith("ROLE_") ? upper.substring(5) : upper;
    }
}
