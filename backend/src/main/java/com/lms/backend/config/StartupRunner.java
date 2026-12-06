package com.lms.backend.config;

import java.sql.Connection;

import javax.sql.DataSource;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.lms.backend.learning.content.ContentRepository;
import com.lms.backend.learning.course.CourseRepository;
import com.lms.backend.learning.module.ModuleRepository;
import com.lms.backend.learning.submodule.SubModuleRepository;
import org.springframework.lang.NonNull;

@Component
@Order(4)
public class StartupRunner implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(StartupRunner.class);

    private final DataSource dataSource;
    private final CourseRepository courseRepository;
    private final ModuleRepository moduleRepository;
    private final SubModuleRepository subModuleRepository;
    private final ContentRepository contentRepository;

    public StartupRunner(
            @NonNull DataSource dataSource,
            @NonNull CourseRepository courseRepository,
            @NonNull ModuleRepository moduleRepository,
            @NonNull SubModuleRepository subModuleRepository,
            @NonNull ContentRepository contentRepository) {
        this.dataSource = dataSource;
        this.courseRepository = courseRepository;
        this.moduleRepository = moduleRepository;
        this.subModuleRepository = subModuleRepository;
        this.contentRepository = contentRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public void run(String... args) throws Exception {

        try (Connection connection = dataSource.getConnection()) {

            log.info("========================================");
            log.info("XEBIA LMS BACKEND STARTED");
            log.info("Database : {}", connection.getCatalog());
            log.info("Status   : RUNNING");
            log.info("URL      : http://localhost:8080");
            log.info("========================================");

            long courseCount = courseRepository.count();
            long moduleCount = moduleRepository.count();
            long submoduleCount = subModuleRepository.count();
            long contentCount = contentRepository.count();

            log.info("--- STARTUP VERIFICATION SUMMARY ---");
            log.info("Courses    : {}", courseCount);
            log.info("Modules    : {}", moduleCount);
            log.info("Submodules : {}", submoduleCount);
            log.info("Contents   : {}", contentCount);
            log.info("------------------------------------");

        } catch (Exception e) {

            log.error("DATABASE CONNECTION OR VERIFICATION FAILED");
            log.error(e.getMessage(), e);

        }

    }
}