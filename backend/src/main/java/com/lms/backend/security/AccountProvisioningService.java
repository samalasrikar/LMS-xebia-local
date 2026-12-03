package com.lms.backend.security;

import com.lms.backend.exception.BadRequestException;
import com.lms.backend.exception.ResourceAlreadyExistsException;
import com.lms.backend.student.dto.PasswordResetResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Shared account provisioning, credential lifecycle, password reset, and audit service
 * reused across role-specific user management services (Students and Trainers).
 */
@Service
public class AccountProvisioningService {

    private static final Logger log = LoggerFactory.getLogger(AccountProvisioningService.class);
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final AppUserRepository appUserRepository;
    private final PasswordResetAuditRepository passwordResetAuditRepository;
    private final PasswordEncoder passwordEncoder;
    private final long tempPasswordExpiryHours;

    public AccountProvisioningService(
            AppUserRepository appUserRepository,
            PasswordResetAuditRepository passwordResetAuditRepository,
            PasswordEncoder passwordEncoder,
            @Value("${app.security.temp-password-expiry-hours:48}") long tempPasswordExpiryHours) {
        this.appUserRepository = appUserRepository;
        this.passwordResetAuditRepository = passwordResetAuditRepository;
        this.passwordEncoder = passwordEncoder;
        this.tempPasswordExpiryHours = tempPasswordExpiryHours;
    }

    public String normalizeRequiredText(@Nullable String value, @NonNull String errorMessage) {
        if (value == null || value.trim().isEmpty()) {
            throw new BadRequestException(errorMessage);
        }
        return value.trim();
    }

    public String normalizeOptionalText(@Nullable String value) {
        return value == null ? "" : value.trim();
    }

    public String normalizeAndValidateEmail(@Nullable String email) {
        String trimmed = normalizeRequiredText(email, "Email address is required").toLowerCase(Locale.ROOT);
        if (!EMAIL_PATTERN.matcher(trimmed).matches()) {
            throw new BadRequestException("Enter a valid email address");
        }
        return trimmed;
    }

    public String normalizePhoneNumber(@Nullable String rawPhone) {
        normalizeRequiredText(rawPhone, "Phone number is required");
        return PhoneNumberUtils.normalizeIndianMobile(rawPhone);
    }

    public String resolvePhoneForUpdate(@Nullable String incomingPhone, @Nullable String existingPhone) {
        if (incomingPhone != null && !incomingPhone.isBlank()) {
            return PhoneNumberUtils.normalizeIndianMobile(incomingPhone);
        }
        if (existingPhone != null && !existingPhone.isBlank()) {
            return existingPhone;
        }
        throw new BadRequestException("Phone number is required");
    }

    public void ensureEmailAvailableInUsers(
            @NonNull String normalizedEmail,
            @Nullable String currentUserId,
            @Nullable String currentUserEmail) {
        Optional<AppUser> existingUser = appUserRepository.findByEmailIgnoreCase(normalizedEmail);
        if (existingUser.isPresent() && !isSameOwner(existingUser.get(), currentUserId, currentUserEmail)) {
            throw new ResourceAlreadyExistsException("An account with this email already exists");
        }
    }

    public void ensurePhoneAvailableInUsers(
            @NonNull String normalizedPhone,
            @Nullable String currentUserId,
            @Nullable String currentUserEmail) {
        Optional<AppUser> existingUser = appUserRepository.findFirstByPhoneNumber(normalizedPhone);
        if (existingUser.isPresent() && !isSameOwner(existingUser.get(), currentUserId, currentUserEmail)) {
            throw new ResourceAlreadyExistsException("An account with this mobile number already exists");
        }
    }

    @Transactional
    public AppUser provisionAccount(
            @NonNull String userId,
            @NonNull String name,
            @NonNull String normalizedEmail,
            @NonNull String normalizedPhone,
            @NonNull String role,
            @Nullable String department) {
        ensureEmailAvailableInUsers(normalizedEmail, null, null);
        ensurePhoneAvailableInUsers(normalizedPhone, null, null);

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime tempExpiresAt = now.plusHours(tempPasswordExpiryHours);

        // Initial password is always the normalized 10-digit mobile number and must be changed on first login.
        AppUser user = AppUser.builder()
                .id(userId)
                .name(name)
                .email(normalizedEmail)
                .password(passwordEncoder.encode(normalizedPhone))
                .role(role.toUpperCase(Locale.ROOT))
                .department(normalizeOptionalText(department))
                .phoneNumber(normalizedPhone)
                .active(true)
                .mustChangePassword(true)
                .tempPasswordExpiresAt(tempExpiresAt)
                .tokenVersion(0)
                .createdAt(now)
                .build();
        return appUserRepository.saveAndFlush(Objects.requireNonNull(user));
    }

    @Transactional
    public void updateLinkedAccount(
            @Nullable AppUser appUser,
            @NonNull String name,
            @NonNull String normalizedEmail,
            @NonNull String normalizedPhone,
            @Nullable String department,
            boolean nextActive) {
        if (appUser == null) {
            return;
        }
        String existingEmail = appUser.getEmail();
        boolean emailChanged = existingEmail == null || !normalizedEmail.equalsIgnoreCase(existingEmail);
        boolean deactivated = appUser.isActive() && !nextActive;

        appUser.setName(name);
        appUser.setEmail(normalizedEmail);
        appUser.setPhoneNumber(normalizedPhone);
        if (department != null) {
            appUser.setDepartment(department);
        }
        appUser.setActive(nextActive);
        // Editing a user's phone number must never silently overwrite their configured password.
        if (emailChanged || deactivated) {
            appUser.setTokenVersion(appUser.getTokenVersion() + 1);
        }
        appUserRepository.save(appUser);
    }

    @Transactional
    public void updateAccountActiveStatus(@Nullable AppUser appUser, boolean active) {
        if (appUser == null) {
            return;
        }
        appUser.setActive(active);
        if (!active) {
            appUser.setTokenVersion(appUser.getTokenVersion() + 1);
        }
        appUserRepository.save(appUser);
    }

    @Transactional
    public void updateCourseContentEditPermission(@Nullable AppUser appUser, boolean canEditCourseContent) {
        if (appUser == null) {
            return;
        }
        if (appUser.isCanEditCourseContent() != canEditCourseContent) {
            appUser.setCanEditCourseContent(canEditCourseContent);
            appUser.setTokenVersion(appUser.getTokenVersion() + 1);
            appUserRepository.save(appUser);
        }
    }

    @Transactional
    public PasswordResetResponse resetTemporaryPassword(
            @NonNull AppUser appUser,
            @NonNull String subjectLabel) {
        return issueTemporaryPasswordAndAudit(
                appUser,
                "ADMIN_TEMP_PASSWORD_RESET",
                "Admin generated temporary password valid for " + tempPasswordExpiryHours + " hours",
                subjectLabel);
    }

    /**
     * Resets an existing user's temporary password or, when a legacy domain profile
     * (e.g. an older Trainer or Student row) lacks a corresponding {@link AppUser},
     * safely provisions the authentication account preserving {@code profileId} and issuing
     * a cryptographically random temporary password.
     */
    @Transactional
    public PasswordResetResponse provisionOrResetTemporaryPassword(
            @Nullable AppUser existingUser,
            @NonNull String profileId,
            @Nullable String name,
            @Nullable String rawEmail,
            @Nullable String rawPhone,
            @NonNull String role,
            @Nullable String department,
            boolean active,
            @NonNull String subjectLabel) {
        if (existingUser != null) {
            return resetTemporaryPassword(existingUser, subjectLabel);
        }

        String normalizedEmail = normalizeAndValidateEmail(rawEmail);
        ensureEmailAvailableInUsers(normalizedEmail, profileId, normalizedEmail);

        String normalizedPhone = null;
        if (rawPhone != null && !rawPhone.isBlank()) {
            Optional<String> parsedPhone = PhoneNumberUtils.tryNormalizeIndianMobile(rawPhone);
            if (parsedPhone.isPresent()) {
                ensurePhoneAvailableInUsers(parsedPhone.get(), profileId, normalizedEmail);
                normalizedPhone = parsedPhone.get();
            }
        }

        String safeName = (name != null && !name.isBlank()) ? name.trim() : normalizedEmail;
        String safeUserId = !profileId.isBlank()
                ? profileId
                : UUID.randomUUID().toString();
        if (appUserRepository.existsById(safeUserId)) {
            safeUserId = "USR-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10).toUpperCase(Locale.ROOT);
        }

        LocalDateTime now = LocalDateTime.now();
        AppUser provisioned = AppUser.builder()
                .id(safeUserId)
                .name(safeName)
                .email(normalizedEmail)
                .password(passwordEncoder.encode(PasswordPolicyUtils.generateRandomTemporaryPassword()))
                .role(role.toUpperCase(Locale.ROOT))
                .department(normalizeOptionalText(department))
                .phoneNumber(normalizedPhone)
                .active(active)
                .mustChangePassword(true)
                .tokenVersion(0)
                .createdAt(now)
                .build();

        return issueTemporaryPasswordAndAudit(
                Objects.requireNonNull(provisioned),
                "ADMIN_LEGACY_ACCOUNT_RECOVERY",
                "Admin provisioned missing login account and generated temporary password valid for "
                        + tempPasswordExpiryHours + " hours",
                subjectLabel);
    }

    private PasswordResetResponse issueTemporaryPasswordAndAudit(
            @NonNull AppUser appUser,
            @NonNull String action,
            @NonNull String notes,
            @NonNull String subjectLabel) {
        String temporaryPassword = PasswordPolicyUtils.generateRandomTemporaryPassword();
        LocalDateTime expiresAt = LocalDateTime.now().plusHours(tempPasswordExpiryHours);

        appUser.setPassword(passwordEncoder.encode(temporaryPassword));
        appUser.setMustChangePassword(true);
        appUser.setTempPasswordExpiresAt(expiresAt);
        appUser.setTokenVersion(appUser.getTokenVersion() + 1);
        AppUser savedUser = appUserRepository.saveAndFlush(appUser);

        String actorId = AuthContextUtils.getCurrentUserId().orElse("SYSTEM");
        String actorEmail = AuthContextUtils.getCurrentUserEmail().orElse("SYSTEM");

        PasswordResetAudit audit = PasswordResetAudit.builder()
                .id(UUID.randomUUID().toString())
                .targetUserId(savedUser.getId())
                .targetEmail(savedUser.getEmail())
                .performedByUserId(actorId)
                .performedByEmail(actorEmail)
                .action(action)
                .notes(notes)
                .build();
        passwordResetAuditRepository.save(Objects.requireNonNull(audit));

        log.info("Admin {} executed {} for {} {}", actorEmail, action, subjectLabel, savedUser.getEmail());

        return PasswordResetResponse.builder()
                .userId(savedUser.getId())
                .email(savedUser.getEmail())
                .temporaryPassword(temporaryPassword)
                .expiresAt(expiresAt)
                .message("Temporary password generated. Share it securely with the " + subjectLabel
                        + "; it will expire in " + tempPasswordExpiryHours + " hours.")
                .build();
    }

    @Transactional(readOnly = true)
    public List<PasswordResetAudit> getPasswordResetAudits(
            @Nullable AppUser appUser,
            @NonNull String fallbackUserId) {
        String targetUserId = appUser != null && appUser.getId() != null ? appUser.getId() : fallbackUserId;
        return passwordResetAuditRepository.findByTargetUserIdOrderByCreatedAtDesc(targetUserId);
    }

    @Transactional(readOnly = true)
    public Optional<AppUser> findLinkedAppUser(@Nullable String profileId, @Nullable String profileEmail) {
        if (profileId != null && !profileId.isBlank()) {
            Optional<AppUser> byId = appUserRepository.findById(profileId);
            if (byId.isPresent()) {
                return byId;
            }
        }
        if (profileEmail != null && !profileEmail.isBlank()) {
            return appUserRepository.findByEmailIgnoreCase(profileEmail.trim());
        }
        return Optional.empty();
    }

    @Transactional(readOnly = true)
    public LinkedAccountLookup findLinkedAppUsersBatch(
            @NonNull Collection<String> ids,
            @NonNull Collection<String> emails) {
        Map<String, AppUser> usersById = new HashMap<>();
        Map<String, AppUser> usersByEmail = new HashMap<>();
        if (!ids.isEmpty()) {
            for (AppUser user : appUserRepository.findByIdIn(ids)) {
                if (user != null && user.getId() != null) {
                    usersById.put(user.getId(), user);
                    if (user.getEmail() != null) {
                        usersByEmail.put(user.getEmail().trim().toLowerCase(Locale.ROOT), user);
                    }
                }
            }
        }

        if (!emails.isEmpty()) {
            for (AppUser user : appUserRepository.findByEmailIgnoreCaseIn(emails)) {
                if (user != null && user.getId() != null) {
                    usersById.putIfAbsent(user.getId(), user);
                    if (user.getEmail() != null) {
                        usersByEmail.putIfAbsent(user.getEmail().trim().toLowerCase(Locale.ROOT), user);
                    }
                }
            }
        }
        return new LinkedAccountLookup(usersById, usersByEmail);
    }

    @Transactional
    public void deleteLinkedAccountIfRoleMatches(
            @Nullable String profileId,
            @Nullable String profileEmail,
            @NonNull String expectedRole) {
        findLinkedAppUser(profileId, profileEmail).ifPresent(user -> {
            if (expectedRole.equalsIgnoreCase(user.getRole())) {
                appUserRepository.delete(user);
            }
        });
    }

    public String resolvePasswordSetupStatus(@Nullable AppUser appUser, @NonNull LocalDateTime now) {
        if (appUser == null) {
            return "NO_LOGIN";
        }
        if (!appUser.isMustChangePassword()) {
            return "COMPLETED";
        }
        LocalDateTime expiresAt = appUser.getTempPasswordExpiresAt();
        if (expiresAt != null && expiresAt.isBefore(now)) {
            return "EXPIRED";
        }
        return "PENDING_FIRST_LOGIN";
    }

    private static boolean isSameOwner(
            @NonNull AppUser existingUser,
            @Nullable String currentUserId,
            @Nullable String currentUserEmail) {
        if (currentUserId == null && currentUserEmail == null) {
            return false;
        }
        boolean idMatches = currentUserId != null && currentUserId.equals(existingUser.getId());
        boolean emailMatches = currentUserEmail != null
                && existingUser.getEmail() != null
                && existingUser.getEmail().equalsIgnoreCase(currentUserEmail);
        return idMatches || emailMatches;
    }

    public record LinkedAccountLookup(
            Map<String, AppUser> usersById,
            Map<String, AppUser> usersByEmail) {

        @Nullable
        public AppUser resolve(@Nullable String profileId, @Nullable String profileEmail) {
            if (profileId != null) {
                AppUser byId = usersById.get(profileId);
                if (byId != null) {
                    return byId;
                }
            }
            if (profileEmail != null && !profileEmail.isBlank()) {
                return usersByEmail.get(profileEmail.trim().toLowerCase(Locale.ROOT));
            }
            return null;
        }
    }
}
