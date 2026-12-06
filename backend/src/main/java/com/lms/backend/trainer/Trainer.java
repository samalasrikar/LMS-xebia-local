package com.lms.backend.trainer;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(
        name = "trainers",
        indexes = {
                @Index(name = "idx_trainers_email", columnList = "email"),
                @Index(name = "idx_trainers_status", columnList = "status")
        }
)
public class Trainer {
    @Id
    private String id;
    private String name;
    private String email;
    private String role;
    private String dept;
    private Integer courses;
    private Integer learners;
    private Double rating;
    private String status;
    private String img;

    @Column(name = "phone_number", length = 20)
    private String phoneNumber;

    @Column(name = "specialization", length = 255)
    private String specialization;

    @Column(name = "can_edit_course_content", nullable = false, columnDefinition = "boolean default false not null")
    private boolean canEditCourseContent = false;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = LocalDateTime.now();
        }
    }

    public Trainer() {}

    public Trainer(String id, String name, String email, String role, String dept, Integer courses, Integer learners, Double rating, String status, String img) {
        this.id = id;
        this.name = name;
        this.email = email;
        this.role = role;
        this.dept = dept;
        this.courses = courses;
        this.learners = learners;
        this.rating = rating;
        this.status = status;
        this.img = img;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getRole() {
        return role;
    }

    public void setRole(String role) {
        this.role = role;
    }

    public String getDept() {
        return dept;
    }

    public void setDept(String dept) {
        this.dept = dept;
    }

    public Integer getCourses() {
        return courses;
    }

    public void setCourses(Integer courses) {
        this.courses = courses;
    }

    public Integer getLearners() {
        return learners;
    }

    public void setLearners(Integer learners) {
        this.learners = learners;
    }

    public Double getRating() {
        return rating;
    }

    public void setRating(Double rating) {
        this.rating = rating;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getImg() {
        return img;
    }

    public void setImg(String img) {
        this.img = img;
    }

    public String getPhoneNumber() {
        return phoneNumber;
    }

    public void setPhoneNumber(String phoneNumber) {
        this.phoneNumber = phoneNumber;
    }

    public String getSpecialization() {
        return specialization;
    }

    public void setSpecialization(String specialization) {
        this.specialization = specialization;
    }

    public boolean isCanEditCourseContent() {
        return canEditCourseContent;
    }

    public void setCanEditCourseContent(boolean canEditCourseContent) {
        this.canEditCourseContent = canEditCourseContent;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}
