package com.lms.backend.security;

import com.lms.backend.common.response.ApiResponse;
import com.lms.backend.common.response.ResponseBuilder;
import com.lms.backend.exception.ResourceAlreadyExistsException;
import com.lms.backend.security.dto.AuthResponse;
import com.lms.backend.security.dto.LoginRequest;
import com.lms.backend.security.dto.RegisterRequest;
import com.lms.backend.student.Student;
import com.lms.backend.student.StudentRepository;
import jakarta.validation.Valid;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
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

import java.time.LocalDate;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.lang.NonNull;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final String DEFAULT_STUDENT_AVATAR =
            "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150";

    private final AuthenticationManager authenticationManager;
    private final JwtTokenProvider jwtTokenProvider;
    private final AppUserRepository userRepository;
    private final StudentRepository studentRepository;
    private final PasswordEncoder passwordEncoder;

    public AuthController(
            AuthenticationManager authenticationManager,
            JwtTokenProvider jwtTokenProvider,
            AppUserRepository userRepository,
            StudentRepository studentRepository,
            PasswordEncoder passwordEncoder) {
        this.authenticationManager = authenticationManager;
        this.jwtTokenProvider = jwtTokenProvider;
        this.userRepository = userRepository;
        this.studentRepository = studentRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest request) {
        String normalizedEmail = request.getEmail().trim().toLowerCase(Locale.ROOT);
        try {
            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(normalizedEmail, request.getPassword())
            );
            LmsUserDetails userDetails = (LmsUserDetails) authentication.getPrincipal();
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
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ResponseBuilder.error("Invalid email or password", HttpStatus.UNAUTHORIZED.value()));
        }
    }

    @PostMapping("/register")
    @Transactional
    public ResponseEntity<ApiResponse<AuthResponse>> register(@Valid @RequestBody RegisterRequest request) {
        String normalizedEmail = request.getEmail().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ResourceAlreadyExistsException("An account with this email already exists");
        }

        Optional<Student> existingStudent = studentRepository.findByEmailIgnoreCase(normalizedEmail);
        String candidateId = existingStudent.isPresent() ? existingStudent.get().getId() : null;
        String userId = (candidateId != null && !candidateId.isBlank() && !userRepository.existsById(candidateId))
                ? candidateId
                : generateUniqueStudentUserId();

        String department = (request.getDepartment() != null && !request.getDepartment().isBlank())
                ? request.getDepartment().trim()
                : "Engineering";

        AppUser user = Objects.requireNonNull(AppUser.builder()
                .id(userId)
                .name(request.getName().trim())
                .email(normalizedEmail)
                .password(passwordEncoder.encode(request.getPassword()))
                .role("STUDENT")
                .department(department)
                .active(true)
                .build());

        AppUser savedUser;
        try {
            savedUser = userRepository.save(user);
        } catch (DataIntegrityViolationException ex) {
            throw new ResourceAlreadyExistsException("An account with this email already exists");
        }

        if (existingStudent.isEmpty()) {
            int currentYear = LocalDate.now().getYear();
            Student student = Objects.requireNonNull(Student.builder()
                    .id(savedUser.getId())
                    .name(savedUser.getName())
                    .email(savedUser.getEmail())
                    .department(department)
                    .academicYear(currentYear + "-" + (currentYear + 1))
                    .gpa(0.0)
                    .studyStreak(0)
                    .status("Active")
                    .progress(0)
                    .hours("0h")
                    .avatar(DEFAULT_STUDENT_AVATAR)
                    .build());
            studentRepository.save(student);
        }

        LmsUserDetails userDetails = new LmsUserDetails(savedUser);
        String token = jwtTokenProvider.generateToken(userDetails);

        AuthResponse response = AuthResponse.builder()
                .token(token)
                .tokenType("Bearer")
                .expiresIn(jwtTokenProvider.getExpirationMs())
                .user(toUserInfo(userDetails))
                .build();

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ResponseBuilder.success("Registration successful", response, HttpStatus.CREATED.value()));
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

    @NonNull
    private String generateUniqueStudentUserId() {
        String candidate;
        do {
            candidate = "s_" + UUID.randomUUID().toString().replace("-", "");
        } while (userRepository.existsById(candidate) || studentRepository.existsById(candidate));
        return candidate;
    }

    private static AuthResponse.UserInfo toUserInfo(@NonNull LmsUserDetails user) {
        String lowerRole = user.getRole().trim().toLowerCase(Locale.ROOT);
        String label = switch (lowerRole) {
            case "admin" -> "Admin Console";
            case "manager" -> "Manager Console";
            case "trainer" -> "Trainer Workspace";
            case "student" -> "Student Portal";
            default -> lowerRole.isEmpty()
                    ? "LMS Workspace"
                    : Character.toUpperCase(lowerRole.charAt(0)) + lowerRole.substring(1) + " Workspace";
        };
        String homeRoute = switch (lowerRole) {
            case "admin" -> "/admin";
            case "manager" -> "/manager";
            case "trainer" -> "/trainer";
            case "student" -> "/student";
            default -> lowerRole.isEmpty() ? "/" : "/" + lowerRole;
        };
        return AuthResponse.UserInfo.builder()
                .id(user.getId())
                .name(user.getName())
                .email(user.getEmail())
                .role(lowerRole)
                .department(user.getDepartment())
                .label(label)
                .homeRoute(homeRoute)
                .build();
    }
}
