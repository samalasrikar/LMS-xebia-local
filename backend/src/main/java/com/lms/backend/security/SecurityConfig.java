package com.lms.backend.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lms.backend.common.response.ResponseBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final ObjectMapper objectMapper;
    private final List<String> allowedOriginPatterns;

    public SecurityConfig(
            JwtAuthenticationFilter jwtAuthenticationFilter,
            ObjectMapper objectMapper,
            @Value("${app.cors.allowed-origin-patterns:http://localhost:*,http://127.0.0.1:*,https://*.vercel.app}") String allowedOriginsCsv) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.objectMapper = objectMapper;
        this.allowedOriginPatterns = parseAllowedOriginPatterns(allowedOriginsCsv);
    }

    private static List<String> parseAllowedOriginPatterns(String allowedOriginsCsv) {
        if (allowedOriginsCsv == null || allowedOriginsCsv.isBlank()) {
            return List.of();
        }
        String[] tokens = allowedOriginsCsv.split(",");
        List<String> patterns = new ArrayList<>(tokens.length);
        for (String token : tokens) {
            if (token != null) {
                String trimmed = token.trim();
                if (!trimmed.isEmpty()) {
                    patterns.add(trimmed);
                }
            }
        }
        return Collections.unmodifiableList(patterns);
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .cors(Customizer.withDefaults())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(headers -> headers
                        .contentTypeOptions(Customizer.withDefaults())
                        .frameOptions(frame -> frame.sameOrigin())
                )
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint((request, response, authException) -> {
                            if (response.isCommitted()) {
                                return;
                            }
                            response.setStatus(HttpStatus.UNAUTHORIZED.value());
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            objectMapper.writeValue(
                                    response.getOutputStream(),
                                    ResponseBuilder.error("Authentication required", HttpStatus.UNAUTHORIZED.value())
                            );
                        })
                        .accessDeniedHandler((request, response, accessDeniedException) -> {
                            if (response.isCommitted()) {
                                return;
                            }
                            response.setStatus(HttpStatus.FORBIDDEN.value());
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            objectMapper.writeValue(
                                    response.getOutputStream(),
                                    ResponseBuilder.error("Access denied: insufficient permissions", HttpStatus.FORBIDDEN.value())
                            );
                        })
                )
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/", "/health", "/error").permitAll()
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
                        .requestMatchers("/api/auth/me", "/api/auth/change-password", "/api/auth/logout").authenticated()

                        // Roles management
                        .requestMatchers(HttpMethod.GET, "/api/roles/**").authenticated()
                        .requestMatchers("/api/roles/**").hasRole("ADMIN")

                        .requestMatchers("/api/analytics/**", "/api/coverage/**", "/api/dashboard/**").hasRole("ADMIN")

                        // Assessments
                        .requestMatchers(HttpMethod.GET, "/api/assessments/**").authenticated()
                        .requestMatchers("/api/assessments/**").hasAnyRole("ADMIN", "TRAINER")

                        // Batches (read-only for trainers/students scoped in service; write strictly Admin-only)
                        .requestMatchers(HttpMethod.GET, "/api/batches/*/trainer-assignments").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/batches/**").authenticated()
                        .requestMatchers("/api/batches/**").hasRole("ADMIN")

                        // Events
                        .requestMatchers(HttpMethod.POST, "/api/events/*/register").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/events/*/registrations").hasAnyRole("ADMIN", "TRAINER")
                        .requestMatchers(HttpMethod.GET, "/api/events/**").authenticated()
                        .requestMatchers("/api/events/**").hasAnyRole("ADMIN", "TRAINER")

                        // Curriculum hierarchy (read scoped in services; course/category writes Admin-only; module/submodule/content writes require Admin or explicit content permission)
                        .requestMatchers(HttpMethod.GET, "/api/categories/**", "/api/courses/**", "/api/modules/**", "/api/submodules/**", "/api/contents/**").authenticated()
                        .requestMatchers("/api/categories/**", "/api/courses/**").hasRole("ADMIN")
                        .requestMatchers("/api/modules/**", "/api/submodules/**", "/api/contents/**")
                                .hasAnyAuthority("ROLE_ADMIN", LmsUserDetails.PERM_COURSE_CONTENT_EDIT)

                        // Trainers
                        .requestMatchers(HttpMethod.GET, "/api/trainers/*/password-reset-audits", "/api/trainers/*/assignments").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/trainers/**").authenticated()
                        .requestMatchers(HttpMethod.PUT, "/api/trainers/*").hasAnyRole("ADMIN", "TRAINER")
                        .requestMatchers("/api/trainers/**").hasRole("ADMIN")

                        // Student Submissions (placed before /api/student/** so specific rules are not shadowed)
                        .requestMatchers(HttpMethod.GET, "/api/student/*/submissions").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/student/*/submit").authenticated()

                        // Students & Student Portal
                        .requestMatchers("/api/student/**").hasAnyRole("STUDENT", "ADMIN", "TRAINER")
                        .requestMatchers(HttpMethod.GET, "/api/students/*/password-reset-audits").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/students/**").authenticated()
                        .requestMatchers("/api/students/**").hasRole("ADMIN")

                        // Grades & Certificates
                        .requestMatchers(HttpMethod.GET, "/api/grades/**").authenticated()
                        .requestMatchers(HttpMethod.DELETE, "/api/grades/**").hasRole("ADMIN")
                        .requestMatchers("/api/grades/**").hasAnyRole("ADMIN", "TRAINER")
                        .requestMatchers(HttpMethod.GET, "/api/certificates/**").authenticated()
                        .requestMatchers(HttpMethod.DELETE, "/api/certificates/**").hasRole("ADMIN")
                        .requestMatchers("/api/certificates/**").hasAnyRole("ADMIN", "TRAINER")

                        // Resources
                        .requestMatchers(HttpMethod.GET, "/api/resources/**").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/resources/*/download").authenticated()
                        .requestMatchers("/api/resources/**").hasAnyRole("ADMIN", "TRAINER")

                        // Notifications
                        .requestMatchers("/api/notifications/**").authenticated()

                        // Assignments, Quizzes, Submissions, Files
                        .requestMatchers(HttpMethod.GET, "/api/quizzes/*/results").hasAnyRole("ADMIN", "TRAINER")
                        .requestMatchers(HttpMethod.GET, "/api/assignments/**", "/api/quizzes/**").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/quizzes/*/submit").authenticated()
                        .requestMatchers("/api/assignments/**", "/api/quizzes/**").hasAnyRole("ADMIN", "TRAINER")
                        .requestMatchers(HttpMethod.GET, "/api/submissions", "/api/submissions/stats").hasAnyRole("ADMIN", "TRAINER")
                        .requestMatchers("/api/submissions/*/grade", "/api/submissions/*/reject").hasAnyRole("ADMIN", "TRAINER")
                        .requestMatchers("/api/submissions/**").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/files/upload", "/api/files/presign-upload")
                                .hasAnyAuthority("ROLE_ADMIN", LmsUserDetails.PERM_COURSE_CONTENT_EDIT)
                        .requestMatchers(HttpMethod.GET, "/api/files/**", "/uploads/**").authenticated()
                        .requestMatchers(HttpMethod.HEAD, "/api/files/**", "/uploads/**").authenticated()
                        .requestMatchers("/api/files/**", "/uploads/**").authenticated()

                        .anyRequest().authenticated()
                )
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterAfter(new PasswordChangeEnforcementFilter(objectMapper), JwtAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOriginPatterns(allowedOriginPatterns.isEmpty()
                ? List.of("http://localhost:*", "http://127.0.0.1:*")
                : allowedOriginPatterns);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With"));
        config.setExposedHeaders(List.of("Authorization"));
        config.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
