package com.lms.backend.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Web MVC configuration. Uploaded files are served exclusively through authenticated,
 * enrolment-enforced controller endpoints rather than unauthenticated static mappings.
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {
}
