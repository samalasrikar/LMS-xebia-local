package com.lms.backend.learning.category;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface CategoryRepository extends JpaRepository<Category, Long> {

    boolean existsByName(String name);

    @Query("SELECT c.name, COUNT(co) FROM Category c LEFT JOIN c.courses co GROUP BY c.id, c.name ORDER BY c.id ASC")
    List<Object[]> findCategoryNamesAndCourseCounts();

}