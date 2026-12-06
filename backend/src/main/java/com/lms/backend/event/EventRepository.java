package com.lms.backend.event;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;

@Repository
public interface EventRepository extends JpaRepository<Event, String> {
    @Query("SELECT COUNT(e) FROM Event e WHERE e.timelineEnd IS NULL OR e.timelineEnd >= :now")
    long countUpcomingOrOngoingEvents(@Param("now") LocalDateTime now);
}
