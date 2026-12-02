package com.lms.backend.security;

import com.lms.backend.student.Student;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.trainer.Trainer;
import com.lms.backend.trainer.TrainerRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.lang.NonNull;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Objects;

/**
 * Optionally and idempotently seeds baseline LMS accounts when explicitly enabled via
 * {@code app.security.seed-default-users=true} and {@code app.security.seed-default-password}.
 * Keeping seeding opt-in avoids embedding hardcoded credentials into production databases.
 */
@Component
@Order(2)
public class AuthInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(AuthInitializer.class);

    private record SeedUser(
            @NonNull String id,
            @NonNull String name,
            @NonNull String email,
            @NonNull String role,
            @NonNull String department) {}

    private static final List<SeedUser> DEFAULT_USERS = List.of(
            new SeedUser("a1", "Super Admin", "admin@xebia.com", "ADMIN", "Administration"),
            new SeedUser("m1", "Manager", "manager@xebia.com", "MANAGER", "Learning & Development"),
            new SeedUser("t1", "Lead Instructor", "trainer@xebia.com", "TRAINER", "Engineering"),
            new SeedUser("s4", "Alex Johnson", "student@xebia.com", "STUDENT", "Computer Science")
    );

    private final AppUserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final StudentRepository studentRepository;
    private final TrainerRepository trainerRepository;
    private final boolean seedDefaultUsers;
    private final String seedDefaultPassword;

    public AuthInitializer(
            AppUserRepository userRepository,
            PasswordEncoder passwordEncoder,
            ObjectProvider<StudentRepository> studentRepositoryProvider,
            ObjectProvider<TrainerRepository> trainerRepositoryProvider,
            @Value("${app.security.seed-default-users:false}") boolean seedDefaultUsers,
            @Value("${app.security.seed-default-password:}") String seedDefaultPassword) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.studentRepository = studentRepositoryProvider.getIfAvailable();
        this.trainerRepository = trainerRepositoryProvider.getIfAvailable();
        this.seedDefaultUsers = seedDefaultUsers;
        this.seedDefaultPassword = seedDefaultPassword;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (!seedDefaultUsers) {
            log.info("--- Auth Initializer: default user seeding disabled (app.security.seed-default-users=false) ---");
            return;
        }
        if (seedDefaultPassword == null || seedDefaultPassword.isBlank()) {
            log.warn("--- Auth Initializer: skipping default user seeding because app.security.seed-default-password is blank ---");
            return;
        }

        int created = 0;
        String encodedPassword = passwordEncoder.encode(seedDefaultPassword);

        for (SeedUser seed : DEFAULT_USERS) {
            if (!userRepository.existsByEmailIgnoreCase(seed.email()) && !userRepository.existsById(seed.id())) {
                AppUser user = Objects.requireNonNull(AppUser.builder()
                        .id(seed.id())
                        .name(seed.name())
                        .email(seed.email())
                        .password(encodedPassword)
                        .role(seed.role())
                        .department(seed.department())
                        .active(true)
                        .build());
                userRepository.save(user);
                created++;
            }
            syncDomainProfile(seed);
        }
        log.info("--- Auth Initializer complete: {} default users created ---", created);
    }

    private void syncDomainProfile(SeedUser seed) {
        if ("STUDENT".equalsIgnoreCase(seed.role()) && studentRepository != null
                && !studentRepository.existsById(seed.id())
                && !studentRepository.existsByEmailIgnoreCase(seed.email())) {
            int currentYear = LocalDate.now().getYear();
            Student student = Objects.requireNonNull(Student.builder()
                    .id(seed.id())
                    .name(seed.name())
                    .email(seed.email())
                    .department(seed.department())
                    .academicYear(currentYear + "-" + (currentYear + 1))
                    .gpa(0.0)
                    .studyStreak(0)
                    .status("Active")
                    .progress(0)
                    .hours("0h")
                    .avatar("https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150")
                    .build());
            studentRepository.save(student);
        } else if ("TRAINER".equalsIgnoreCase(seed.role()) && trainerRepository != null
                && !trainerRepository.existsById(seed.id())
                && !trainerRepository.existsByEmailIgnoreCase(seed.email())) {
            Trainer trainer = new Trainer(
                    seed.id(),
                    seed.name(),
                    seed.email(),
                    "Senior Trainer",
                    seed.department(),
                    0,
                    0,
                    5.0,
                    "Active",
                    "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150"
            );
            trainerRepository.save(trainer);
        }
    }
}
