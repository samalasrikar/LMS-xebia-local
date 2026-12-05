package com.lms.backend.security;

import com.lms.backend.common.response.ApiResponse;
import com.lms.backend.common.response.ResponseBuilder;
import com.lms.backend.exception.BadRequestException;
import com.lms.backend.exception.ResourceNotFoundException;
import com.lms.backend.security.dto.AuthResponse;
import com.lms.backend.security.dto.ChangePasswordRequest;
import com.lms.backend.security.dto.LoginRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.Locale;
import java.util.Objects;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final JwtTokenProvider jwtTokenProvider;
    private final AppUserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final LoginRateLimiter rateLimiter;
    private final long tempPasswordExpiryHours;

    public AuthController(
            AuthenticationManager authenticationManager,
            JwtTokenProvider jwtTokenProvider,
            AppUserRepository userRepository,
            PasswordEncoder passwordEncoder,
            LoginRateLimiter rateLimiter,
            @Value("${app.security.temp-password-expiry-hours:48}") long tempPasswordExpiryHours) {
        this.authenticationManager = authenticationManager;
        this.jwtTokenProvider = jwtTokenProvider;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.rateLimiter = rateLimiter;
        this.tempPasswordExpiryHours = tempPasswordExpiryHours;
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest servletRequest) {
        String rawIdentifier = request.getEmail().trim();
        String rateLimitKey = PhoneNumberUtils.tryNormalizeIndianMobile(rawIdentifier)
                .orElseGet(() -> rawIdentifier.toLowerCase(Locale.ROOT));
        String clientIp = servletRequest != null ? servletRequest.getRemoteAddr() : "unknown";

        if (rateLimiter.isBlocked(clientIp, rateLimitKey)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(ResponseBuilder.error(
                            "Too many failed login attempts. Please try again later.",
                            HttpStatus.TOO_MANY_REQUESTS.value()));
        }

        try {
            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(rawIdentifier, request.getPassword())
            );
            LmsUserDetails userDetails = (LmsUserDetails) authentication.getPrincipal();

            if (userDetails.isMustChangePassword()) {
                LocalDateTime expiresAt = userDetails.getTempPasswordExpiresAt();
                if (expiresAt != null && LocalDateTime.now().isAfter(expiresAt)) {
                    return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                            .body(ResponseBuilder.error(
                                    "Temporary credentials have expired after " + tempPasswordExpiryHours
                                            + " hours. Please contact your LMS administrator.",
                                    HttpStatus.UNAUTHORIZED.value()));
                }
            }

            rateLimiter.recordSuccess(clientIp, rateLimitKey);
            String userEmail = userDetails.getEmail();
            if (userEmail != null) {
                rateLimiter.recordSuccess(clientIp, userEmail.trim().toLowerCase(Locale.ROOT));
            }
            String userPhone = userDetails.getPhoneNumber();
            if (userPhone != null && !userPhone.isBlank()) {
                rateLimiter.recordSuccess(clientIp, userPhone.trim());
            }
            String token = jwtTokenProvider.generateToken(userDetails);

            AuthResponse response = AuthResponse.builder()
                    .token(token)
                    .tokenType("Bearer")
                    .expiresIn(jwtTokenProvider.getExpirationMs())
                    .user(toUserInfo(Objects.requireNonNull(userDetails)))
                    .build();

            return ResponseEntity.ok(ResponseBuilder.success("Login successful", response, HttpStatus.OK.value()));
        } catch (DisabledException ex) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ResponseBuilder.error("Account is disabled", HttpStatus.UNAUTHORIZED.value()));
        } catch (LockedException ex) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ResponseBuilder.error("Account is locked", HttpStatus.UNAUTHORIZED.value()));
        } catch (AuthenticationException ex) {
            rateLimiter.recordFailure(clientIp, rateLimitKey);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ResponseBuilder.error("Invalid email/mobile number or password", HttpStatus.UNAUTHORIZED.value()));
        }
    }

    @PostMapping("/change-password")
    @Transactional
    public ResponseEntity<ApiResponse<AuthResponse>> changePassword(
            @Valid @RequestBody ChangePasswordRequest request) {
        LmsUserDetails currentUser = AuthContextUtils.getCurrentUser().orElse(null);
        String currentEmail = currentUser != null ? currentUser.getEmail() : null;
        if (currentUser == null || currentEmail == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ResponseBuilder.error("Not authenticated", HttpStatus.UNAUTHORIZED.value()));
        }

        AppUser user = userRepository.findByEmailIgnoreCase(currentEmail).orElse(null);
        if (user == null) {
            throw new ResourceNotFoundException("User account not found");
        }

        String suppliedCurrentPassword = request.getCurrentPassword();
        if (!user.isMustChangePassword()) {
            if (suppliedCurrentPassword == null || suppliedCurrentPassword.isBlank()) {
                throw new BadRequestException("Current password is required");
            }
            if (!passwordEncoder.matches(suppliedCurrentPassword, user.getPassword())) {
                throw new BadRequestException("Current password is incorrect");
            }
        } else if (suppliedCurrentPassword != null
                && !suppliedCurrentPassword.isBlank()
                && !passwordEncoder.matches(suppliedCurrentPassword, user.getPassword())) {
            throw new BadRequestException("Current or temporary password is incorrect");
        }

        PasswordPolicyUtils.validateNewPassword(
                request.getNewPassword(),
                request.getConfirmPassword(),
                user.getPassword(),
                user.getPhoneNumber(),
                passwordEncoder);

        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        user.setMustChangePassword(false);
        user.setTempPasswordExpiresAt(null);
        user.setPasswordChangedAt(LocalDateTime.now());
        user.setTokenVersion(user.getTokenVersion() + 1);
        AppUser savedUser = userRepository.save(user);

        LmsUserDetails refreshedDetails = new LmsUserDetails(savedUser);
        String newToken = jwtTokenProvider.generateToken(refreshedDetails);

        AuthResponse response = AuthResponse.builder()
                .token(newToken)
                .tokenType("Bearer")
                .expiresIn(jwtTokenProvider.getExpirationMs())
                .user(toUserInfo(refreshedDetails))
                .build();

        return ResponseEntity.ok(
                ResponseBuilder.success("Password updated successfully", response, HttpStatus.OK.value()));
    }

    @PostMapping("/logout")
    @Transactional
    public ResponseEntity<ApiResponse<Void>> logout() {
        LmsUserDetails currentUser = AuthContextUtils.getCurrentUser().orElse(null);
        String currentEmail = currentUser != null ? currentUser.getEmail() : null;
        if (currentEmail != null) {
            userRepository.findByEmailIgnoreCase(currentEmail).ifPresent(user -> {
                user.setTokenVersion(user.getTokenVersion() + 1);
                userRepository.save(user);
            });
        }
        return ResponseEntity.ok(ResponseBuilder.success("Logged out successfully", null, HttpStatus.OK.value()));
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<AuthResponse.UserInfo>> me() {
        LmsUserDetails currentUser = AuthContextUtils.getCurrentUser().orElse(null);
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ResponseBuilder.error("Not authenticated", HttpStatus.UNAUTHORIZED.value()));
        }
        return ResponseEntity.ok(
                ResponseBuilder.success("Authenticated user fetched", toUserInfo(currentUser), HttpStatus.OK.value()));
    }

    private static AuthResponse.UserInfo toUserInfo(@NonNull LmsUserDetails user) {
        String lowerRole = user.getRole().trim().toLowerCase(Locale.ROOT);
        String label = switch (lowerRole) {
            case "admin" -> "Admin Console";
            case "trainer" -> "Trainer Workspace";
            case "student" -> "Student Portal";
            default -> "LMS Workspace";
        };
        String homeRoute = switch (lowerRole) {
            case "admin" -> "/admin";
            case "trainer" -> "/trainer";
            case "student" -> "/student";
            default -> "/login";
        };
        return AuthResponse.UserInfo.builder()
                .id(user.getId())
                .name(user.getName())
                .email(user.getEmail())
                .role(lowerRole)
                .department(user.getDepartment())
                .phoneNumber(user.getPhoneNumber())
                .mustChangePassword(user.isMustChangePassword())
                .canEditCourseContent(user.isCanEditCourseContent())
                .passwordChangedAt(user.getPasswordChangedAt())
                .label(label)
                .homeRoute(homeRoute)
                .build();
    }
}
