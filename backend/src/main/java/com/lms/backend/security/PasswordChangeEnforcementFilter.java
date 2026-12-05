package com.lms.backend.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lms.backend.common.response.ResponseBuilder;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Enforces mandatory first-login / post-reset password changes on all protected API endpoints.
 * Intentionally NOT annotated with @Component so it executes exclusively inside the Spring Security
 * chain immediately after JwtAuthenticationFilter.
 */
public class PasswordChangeEnforcementFilter extends OncePerRequestFilter {

    private final ObjectMapper objectMapper;

    public PasswordChangeEnforcementFilter(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain) throws ServletException, IOException {

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null
                && authentication.isAuthenticated()
                && authentication.getPrincipal() instanceof LmsUserDetails userDetails
                && userDetails.isMustChangePassword()
                && !isAllowedDuringPasswordChange(request)) {
            if (!response.isCommitted()) {
                response.setStatus(HttpStatus.FORBIDDEN.value());
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                objectMapper.writeValue(
                        response.getOutputStream(),
                        ResponseBuilder.error(
                                "Password change required before accessing LMS resources",
                                HttpStatus.FORBIDDEN.value())
                );
            }
            return;
        }

        filterChain.doFilter(request, response);
    }

    private static boolean isAllowedDuringPasswordChange(@NonNull HttpServletRequest request) {
        String method = request.getMethod();
        if (method == null) {
            return false;
        }
        if (HttpMethod.OPTIONS.matches(method)) {
            return true;
        }
        String uri = request.getRequestURI();
        if (uri == null) {
            return false;
        }
        if (HttpMethod.GET.matches(method)
                && ("/api/auth/me".equals(uri) || "/health".equals(uri) || "/".equals(uri))) {
            return true;
        }
        return HttpMethod.POST.matches(method)
                && ("/api/auth/change-password".equals(uri) || "/api/auth/logout".equals(uri));
    }
}
