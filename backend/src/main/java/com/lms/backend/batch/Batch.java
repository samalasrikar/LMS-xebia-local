package com.lms.backend.batch;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import org.hibernate.annotations.BatchSize;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(
        name = "batches",
        indexes = {
                @Index(name = "idx_batches_status", columnList = "status"),
                @Index(name = "idx_batches_trainer_id", columnList = "trainer_id")
        }
)
public class Batch {
    @Id
    private String id;
    private String title;
    private String name;
    private String course;
    private Integer enrolled;
    private Integer capacity;

    @Column(name = "start_date")
    private String startDate;

    @Column(name = "end_date")
    private String endDate;

    private String status;
    private String instructor;

    @Column(name = "trainer_id", length = 100)
    private String trainerId;

    @Column(length = 60)
    private String timezone;

    @Column(name = "min_enrollment")
    private Integer minEnrollment;

    @ElementCollection(fetch = FetchType.LAZY)
    @BatchSize(size = 25)
    @CollectionTable(name = "batches_student_ids", joinColumns = @JoinColumn(name = "batch_id"))
    private List<String> studentIds = new ArrayList<>();

    @Transient
    private List<Long> courseIds = new ArrayList<>();

    @Transient
    private List<CourseSummary> courses = new ArrayList<>();

    @Transient
    private List<TrainerCourseSummary> courseTrainerSummaries = new ArrayList<>();

    @Transient
    private int assignedTrainerCount;

    @Transient
    private int unassignedCourseCount;

    @Transient
    private int conflictCourseCount;

    @Transient
    private List<CourseTrainerInput> courseTrainers;

    @Transient
    private boolean confirmRemoveAssignedCourses = false;

    @Transient
    @JsonIgnore
    private boolean studentIdsSpecified = false;

    @Transient
    @JsonIgnore
    private boolean courseIdsSpecified = false;

    public Batch() {}

    public Batch(String id, String title) {
        this.id = id;
        this.title = title;
        this.name = title;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
        this.name = title; // Sync name with title
    }

    public String getName() {
        return name != null ? name : title;
    }

    public void setName(String name) {
        this.name = name;
        this.title = name; // Sync title with name
    }

    public String getCourse() {
        return course;
    }

    public void setCourse(String course) {
        this.course = course;
    }

    public Integer getEnrolled() {
        return enrolled;
    }

    public void setEnrolled(Integer enrolled) {
        this.enrolled = enrolled;
    }

    public Integer getCapacity() {
        return capacity;
    }

    public void setCapacity(Integer capacity) {
        this.capacity = capacity;
    }

    public String getStartDate() {
        return startDate;
    }

    public void setStartDate(String startDate) {
        this.startDate = startDate;
    }

    public String getEndDate() {
        return endDate;
    }

    public void setEndDate(String endDate) {
        this.endDate = endDate;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getInstructor() {
        return instructor;
    }

    public void setInstructor(String instructor) {
        this.instructor = instructor;
    }

    public List<String> getStudentIds() {
        return studentIds;
    }

    public void setStudentIds(List<String> studentIds) {
        this.studentIds = studentIds != null ? studentIds : new ArrayList<>();
        this.enrolled = this.studentIds.size();
        this.studentIdsSpecified = true;
    }

    @JsonIgnore
    public boolean isStudentIdsSpecified() {
        return studentIdsSpecified;
    }

    public String getTrainerId() {
        return trainerId;
    }

    public void setTrainerId(String trainerId) {
        this.trainerId = trainerId;
    }

    public String getTimezone() {
        return timezone;
    }

    public void setTimezone(String timezone) {
        this.timezone = timezone;
    }

    public Integer getMinEnrollment() {
        return minEnrollment;
    }

    public void setMinEnrollment(Integer minEnrollment) {
        this.minEnrollment = minEnrollment;
    }

    public List<Long> getCourseIds() {
        return courseIds;
    }

    public void setCourseIds(List<Long> courseIds) {
        this.courseIds = courseIds != null ? courseIds : new ArrayList<>();
        this.courseIdsSpecified = true;
    }

    @JsonIgnore
    public boolean isCourseIdsSpecified() {
        return courseIdsSpecified;
    }

    public List<CourseSummary> getCourses() {
        return courses;
    }

    public void setCourses(List<CourseSummary> courses) {
        this.courses = courses != null ? courses : new ArrayList<>();
    }

    public List<TrainerCourseSummary> getCourseTrainerSummaries() {
        return courseTrainerSummaries;
    }

    public void setCourseTrainerSummaries(List<TrainerCourseSummary> courseTrainerSummaries) {
        this.courseTrainerSummaries = courseTrainerSummaries != null ? courseTrainerSummaries : new ArrayList<>();
    }

    public int getAssignedTrainerCount() {
        return assignedTrainerCount;
    }

    public void setAssignedTrainerCount(int assignedTrainerCount) {
        this.assignedTrainerCount = assignedTrainerCount;
    }

    public int getUnassignedCourseCount() {
        return unassignedCourseCount;
    }

    public void setUnassignedCourseCount(int unassignedCourseCount) {
        this.unassignedCourseCount = unassignedCourseCount;
    }

    public int getConflictCourseCount() {
        return conflictCourseCount;
    }

    public void setConflictCourseCount(int conflictCourseCount) {
        this.conflictCourseCount = conflictCourseCount;
    }

    public List<CourseTrainerInput> getCourseTrainers() {
        return courseTrainers;
    }

    public void setCourseTrainers(List<CourseTrainerInput> courseTrainers) {
        this.courseTrainers = courseTrainers;
    }

    public boolean isConfirmRemoveAssignedCourses() {
        return confirmRemoveAssignedCourses;
    }

    public void setConfirmRemoveAssignedCourses(boolean confirmRemoveAssignedCourses) {
        this.confirmRemoveAssignedCourses = confirmRemoveAssignedCourses;
    }

    public record CourseSummary(Long id, String title) {}

    public record TrainerSummary(String id, String name, String email) {}

    public record TrainerCourseSummary(Long courseId, String courseTitle, List<TrainerSummary> trainers) {}

    public record CourseTrainerInput(Long courseId, List<String> trainerIds) {}
}
