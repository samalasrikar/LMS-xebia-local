package com.lms.backend.controller;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.lms.backend.enrolment.EnrolmentService;
import com.lms.backend.exception.GlobalExceptionHandler;
import com.lms.backend.learning.content.ContentRepository;
import com.lms.backend.security.LmsUserDetails;
import com.lms.backend.storage.LocalMediaStorageService;
import com.lms.backend.storage.MediaFileValidator;
import com.lms.backend.storage.StorageProperties;

@ExtendWith(MockitoExtension.class)
@SuppressWarnings("null")
class FileUploadControllerTest {

    @Mock
    private ContentRepository contentRepository;

    @Mock
    private EnrolmentService enrolmentService;

    @TempDir
    Path tempUploadDir;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        StorageProperties properties = new StorageProperties();
        MediaFileValidator validator = new MediaFileValidator(properties);
        LocalMediaStorageService storageService = new LocalMediaStorageService(
                tempUploadDir.toString(),
                validator);
        FileUploadController controller = new FileUploadController(
                contentRepository,
                enrolmentService,
                storageService,
                validator);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void uploadFile_acceptsImageAndVideoAndRejectsUnsupportedExtension() throws Exception {
        MockMultipartFile video = new MockMultipartFile(
                "file", "intro.mp4", "video/mp4", "fake-mp4-content".getBytes(StandardCharsets.UTF_8));
        mockMvc.perform(multipart("/api/files/upload").file(video).param("category", "video"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.startsWith("/uploads/")))
                .andExpect(jsonPath("$.contentType").value("video/mp4"))
                .andExpect(jsonPath("$.storageProvider").value("local"));

        MockMultipartFile image = new MockMultipartFile(
                "file", "cover.webp", "image/webp", "fake-webp".getBytes(StandardCharsets.UTF_8));
        mockMvc.perform(multipart("/api/files/upload").file(image).param("category", "image"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.startsWith("/uploads/")))
                .andExpect(jsonPath("$.contentType").value("image/webp"));

        MockMultipartFile badHtml = new MockMultipartFile(
                "file", "evil.html", "text/html", "<html></html>".getBytes(StandardCharsets.UTF_8));
        mockMvc.perform(multipart("/api/files/upload").file(badHtml))
                .andExpect(status().isBadRequest());
    }

    @Test
    void presignUpload_returnsUploadContract() throws Exception {
        mockMvc.perform(post("/api/files/presign-upload")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"filename\":\"lesson.mp4\",\"contentType\":\"video/mp4\",\"sizeBytes\":4096,\"category\":\"video\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.directUpload").value(false))
                .andExpect(jsonPath("$.data.method").value("POST"))
                .andExpect(jsonPath("$.data.url").value(org.hamcrest.Matchers.startsWith("/uploads/")));
    }

    @Test
    void accessUrlAndRangePlayback_enforcesEnrolmentAndServesPartialContent() throws Exception {
        Files.write(tempUploadDir.resolve("lesson-video.mp4"), "0123456789".getBytes(StandardCharsets.UTF_8));
        LmsUserDetails student = new LmsUserDetails("stu-1", "stu@xebia.com", "Student", "STUDENT", null);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(student, null, student.getAuthorities()));

        when(contentRepository.findCourseIdsReferencingFile("%lesson-video.mp4%"))
                .thenReturn(List.of(42L));
        when(enrolmentService.canCurrentUserAccessCourse(42L)).thenReturn(false);

        mockMvc.perform(get("/api/files/lesson-video.mp4/access-url"))
                .andExpect(status().isForbidden());

        when(enrolmentService.canCurrentUserAccessCourse(42L)).thenReturn(true);
        mockMvc.perform(get("/api/files/lesson-video.mp4/access-url"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.presigned").value(false))
                .andExpect(jsonPath("$.data.url").value("/api/files/lesson-video.mp4"));

        mockMvc.perform(get("/uploads/lesson-video.mp4")
                        .header(HttpHeaders.RANGE, "bytes=2-5"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string(HttpHeaders.CONTENT_RANGE, "bytes 2-5/10"))
                .andExpect(header().string(HttpHeaders.ACCEPT_RANGES, "bytes"))
                .andExpect(content().bytes("2345".getBytes(StandardCharsets.UTF_8)));
    }
}
