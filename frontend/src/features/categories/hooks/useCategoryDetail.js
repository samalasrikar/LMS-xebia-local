import { useState, useMemo, useCallback } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import moduleService from "@/features/courses/services/moduleService";
import subModuleService from "@/features/courses/services/subModuleService";
import { formatUpdatedLabel } from "@/shared/utils/courseFormatters";
import {
  useAuthScope,
  useCategoriesQuery,
  useCoursesQuery,
} from "@/shared/hooks/usePortalQueries";

export default function useCategoryDetail() {
  const { id } = useParams();
  const scope = useAuthScope();

  const [courseSearch, setCourseSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [levelFilter, setLevelFilter] = useState("All Levels");
  const [page, setPage] = useState(1);
  const PER_PAGE = 6;

  const categoriesQuery = useCategoriesQuery();
  const coursesQuery = useCoursesQuery();
  const modulesQuery = useQuery({
    queryKey: ["lms", scope, "modules", "all"],
    queryFn: ({ signal }) => moduleService.getAllModules({ signal }),
  });
  const subModulesQuery = useQuery({
    queryKey: ["lms", scope, "submodules", "all"],
    queryFn: ({ signal }) => subModuleService.getAllSubModules({ signal }),
  });

  const loading =
    (categoriesQuery.isPending && categoriesQuery.data === undefined) ||
    (coursesQuery.isPending && coursesQuery.data === undefined) ||
    (modulesQuery.isPending && modulesQuery.data === undefined) ||
    (subModulesQuery.isPending && subModulesQuery.data === undefined);

  const hasFetchError =
    (categoriesQuery.isError && categoriesQuery.data === undefined) ||
    (coursesQuery.isError && coursesQuery.data === undefined);

  const category = useMemo(() => {
    const cats = Array.isArray(categoriesQuery.data) ? categoriesQuery.data : [];
    return cats.find((c) => String(c.id) === String(id)) || null;
  }, [categoriesQuery.data, id]);

  const error = useMemo(() => {
    if (hasFetchError) {
      return "Failed to load category details. Please verify your connection and try again.";
    }
    if (!loading && !category) {
      return "Category not found.";
    }
    return null;
  }, [hasFetchError, loading, category]);

  const courses = useMemo(() => {
    if (!category) return [];
    const allCourses = Array.isArray(coursesQuery.data) ? coursesQuery.data : [];
    const allModules = Array.isArray(modulesQuery.data) ? modulesQuery.data : [];
    const allSubModules = Array.isArray(subModulesQuery.data) ? subModulesQuery.data : [];
    const relatedCourses = allCourses.filter((c) => String(c.categoryId) === String(id));
    return relatedCourses.map((c) => {
      const courseModules = allModules
        .filter((m) => String(m.courseId) === String(c.id))
        .map((m) => {
          const moduleSubModules = allSubModules.filter(
            (sm) => String(sm.moduleId) === String(m.id)
          );
          return {
            id: m.id,
            title: m.title || "Untitled Module",
            description: m.description || "",
            subModules: moduleSubModules.map((sm) => ({
              id: sm.id,
              title: sm.title || "Untitled Sub-module",
              description: sm.description || "",
              status: sm.status || "Active",
            })),
          };
        });
      return {
        id: c.id,
        title: c.title || "Untitled Course",
        subtitle: c.description?.slice(0, 80) || "—",
        description: c.description || "",
        level: c.difficulty || "Not set",
        duration: c.duration || "—",
        learners: c.learners ?? 0,
        status: c.status || "Published",
        updated: formatUpdatedLabel(c.updatedAt || c.createdAt),
        thumbnail: c.thumbnail || null,
        modules: courseModules,
      };
    });
  }, [category, coursesQuery.data, modulesQuery.data, subModulesQuery.data, id]);

  const load = useCallback(() => {
    categoriesQuery.refetch();
    coursesQuery.refetch();
    modulesQuery.refetch();
    subModulesQuery.refetch();
  }, [categoriesQuery, coursesQuery, modulesQuery, subModulesQuery]);

  /* ── Derived values ──────────────────────────────────────────────── */
  const filtered = courses.filter((c) => {
    const matchSearch = c.title.toLowerCase().includes(courseSearch.toLowerCase()) ||
                        (c.description && c.description.toLowerCase().includes(courseSearch.toLowerCase())) ||
                        c.modules.some(m => m.title.toLowerCase().includes(courseSearch.toLowerCase()) || 
                          m.subModules.some(sm => sm.title.toLowerCase().includes(courseSearch.toLowerCase())));
    const matchStatus = statusFilter === "All Status" || c.status === statusFilter;
    const matchLevel  = levelFilter  === "All Levels"  || c.level  === levelFilter;
    return matchSearch && matchStatus && matchLevel;
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const paginated  = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const published = courses.filter((c) => c.status === "Published").length;
  const drafts    = courses.filter((c) => c.status === "Draft").length;
  const totalLearners = courses.reduce((s, c) => s + c.learners, 0);

  // Total hierarchy modules/submodules
  const totalModules = courses.reduce((acc, c) => acc + (c.modules?.length || 0), 0);
  const totalSubModules = courses.reduce(
    (acc, c) => acc + (c.modules?.reduce((acc2, m) => acc2 + (m.subModules?.length || 0), 0) || 0),
    0
  );

  const enrollTop = [...courses]
    .sort((a, b) => b.learners - a.learners)
    .slice(0, 6);
  const maxEnroll = enrollTop[0]?.learners || 1;

  return {
    id,
    category,
    courses,
    loading,
    error,
    courseSearch,
    setCourseSearch,
    statusFilter,
    setStatusFilter,
    levelFilter,
    setLevelFilter,
    page,
    setPage,
    PER_PAGE,
    filtered,
    totalPages,
    paginated,
    published,
    drafts,
    totalLearners,
    totalModules,
    totalSubModules,
    enrollTop,
    maxEnroll,
    load,
  };
}
