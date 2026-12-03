package com.lms.backend.config;

import com.lms.backend.notification.NotificationRepository;
import com.lms.backend.role.RoleRepository;
import com.lms.backend.security.AccountProvisioningService;
import com.lms.backend.security.AppUser;
import com.lms.backend.security.AppUserRepository;
import com.lms.backend.student.StudentRepository;
import com.lms.backend.trainer.Trainer;
import com.lms.backend.trainer.TrainerRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Safely deactivates legacy Manager accounts, cleans up unused Manager role/seed data,
 * ensures existing active Trainer users have corresponding Trainer directory profiles,
 * and logs diagnostic warnings if legacy Trainer/Student profiles lack linked AppUser logins.
 */
@Component
@Order(3)
public class RoleAndManagerCleanupMigration implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(RoleAndManagerCleanupMigration.class);

    private final AppUserRepository userRepository;
    private final RoleRepository roleRepository;
    private final NotificationRepository notificationRepository;
    private final TrainerRepository trainerRepository;
    private final StudentRepository studentRepository;
    private final AccountProvisioningService accountProvisioningService;

    public RoleAndManagerCleanupMigration(
            AppUserRepository userRepository,
            RoleRepository roleRepository,
            NotificationRepository notificationRepository,
            TrainerRepository trainerRepository,
            StudentRepository studentRepository,
            AccountProvisioningService accountProvisioningService) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.notificationRepository = notificationRepository;
        this.trainerRepository = trainerRepository;
        this.studentRepository = studentRepository;
        this.accountProvisioningService = accountProvisioningService;
    }

    @Override
    @Transactional
    public void run(String... args) {
        int deactivatedManagers = userRepository.deactivateLegacyManagers();
        int deletedManagerRoles = roleRepository.deleteByNameIgnoreCase("MANAGER");
        int deletedManagerNotifications = notificationRepository.deleteByRecipientRoleIgnoreCase("manager");

        if (deactivatedManagers > 0 || deletedManagerRoles > 0 || deletedManagerNotifications > 0) {
            log.info(
                    "Manager cleanup migration applied: deactivatedUsers={}, removedRoles={}, removedNotifications={}",
                    deactivatedManagers, deletedManagerRoles, deletedManagerNotifications);
        }

        List<AppUser> trainerUsers = userRepository.findByRoleIgnoreCase("TRAINER");
        for (AppUser trainerUser : trainerUsers) {
            if (!trainerUser.isActive()) {
                continue;
            }
            List<Trainer> existing = trainerRepository.findMatchingTrainers(
                    trainerUser.getId(), trainerUser.getEmail(), trainerUser.getName());
            if (existing.isEmpty()) {
                Trainer profile = new Trainer();
                profile.setId(trainerUser.getId());
                profile.setName(trainerUser.getName());
                profile.setEmail(trainerUser.getEmail());
                profile.setRole("Lead Instructor");
                profile.setDept(trainerUser.getDepartment() != null && !trainerUser.getDepartment().isBlank()
                        ? trainerUser.getDepartment()
                        : "Enterprise Engineering");
                profile.setStatus("Active");
                profile.setCourses(0);
                profile.setLearners(0);
                trainerRepository.save(profile);
                log.info("Synchronized missing Trainer profile for user {}", trainerUser.getEmail());
            }
        }

        int unlinkedTrainers = countProfilesWithoutLogin(trainerRepository.findAllIdAndEmail());
        int unlinkedStudents = countProfilesWithoutLogin(studentRepository.findAllIdAndEmail());
        if (unlinkedTrainers > 0 || unlinkedStudents > 0) {
            log.warn(
                    "Detected legacy profiles without linked login accounts (trainers={}, students={}). "
                            + "Use Admin 'Provision Login & Temporary Password' to safely onboard them without overwriting existing data.",
                    unlinkedTrainers,
                    unlinkedStudents);
        }
    }

    private int countProfilesWithoutLogin(List<Object[]> idAndEmailRows) {
        if (idAndEmailRows == null || idAndEmailRows.isEmpty()) {
            return 0;
        }
        List<String> ids = new ArrayList<>(idAndEmailRows.size());
        Set<String> emails = new LinkedHashSet<>(idAndEmailRows.size());
        for (Object[] row : idAndEmailRows) {
            if (row == null || row.length < 2) {
                continue;
            }
            if (row[0] != null) {
                ids.add(row[0].toString());
            }
            if (row[1] != null && !row[1].toString().isBlank()) {
                emails.add(row[1].toString().trim().toLowerCase(Locale.ROOT));
            }
        }
        AccountProvisioningService.LinkedAccountLookup lookup =
                accountProvisioningService.findLinkedAppUsersBatch(ids, emails);
        int missing = 0;
        for (Object[] row : idAndEmailRows) {
            if (row == null || row.length < 2) {
                continue;
            }
            String id = row[0] != null ? row[0].toString() : null;
            String email = row[1] != null ? row[1].toString() : null;
            if (lookup.resolve(id, email) == null) {
                missing++;
            }
        }
        return missing;
    }
}
