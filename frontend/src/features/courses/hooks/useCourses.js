import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import courseService from "@/features/courses/services/courseService";
import { TABS, DEFAULT_THUMBNAIL } from "@/features/courses/components/courseConstants";
import { formatUpdatedLabel } from "@/shared/utils/courseFormatters";
import { publishDataSync, subscribeDataSync } from "@/shared/utils/dataSync";
import { queryClient, queryKeys } from "@/shared/lib/queryClient";
import { useAuthScope, useCategoriesQuery, useCoursesQuery } from "@/shared/hooks/usePortalQueries";

const DEFAULT_PAGE_SIZE = 8;

function parseDurationHours(durationStr) {
  if (!durationStr || durationStr === "—") return 0;
  const numMatch = String(durationStr).match(/[\d.]+/);
  if (!numMatch) return 0;
  const val = parseFloat(numMatch[0]);
  const lower = String(durationStr).toLowerCase();
  if (lower.includes("week")) return val * 40;
  if (lower.includes("day")) return val * 8;
  return val;
}

function compareCourses(a, b, sortBy) {
  switch (sortBy) {
    case "id-asc":
      return (a.id ?? 0) - (b.id ?? 0);
    case "title-asc":
      return (a.title || "").localeCompare(b.title || "");
    case "title-desc":
      return (b.title || "").localeCompare(a.title || "");
    case "category-asc":
      return (a.category || "").localeCompare(b.category || "");
    case "category-desc":
      return (b.category || "").localeCompare(a.category || "");
    case "difficulty-asc":
      return (a.difficulty || "").localeCompare(b.difficulty || "");
    case "difficulty-desc":
      return (b.difficulty || "").localeCompare(a.difficulty || "");
    case "duration-asc":
      return parseDurationHours(a.duration) - parseDurationHours(b.duration);
    case "duration-desc":
      return parseDurationHours(b.duration) - parseDurationHours(a.duration);
    case "status-asc":
      return (a.status || "").localeCompare(b.status || "");
    case "status-desc":
      return (b.status || "").localeCompare(a.status || "");
    case "active-desc":
      return Number(b.active) - Number(a.active);
    case "active-asc":
      return Number(a.active) - Number(b.active);
    case "featured-desc":
      return Number(b.featured) - Number(a.featured);
    case "featured-asc":
      return Number(a.featured) - Number(b.featured);
    case "learners-desc":
      return (b.learners || 0) - (a.learners || 0);
    case "learners-asc":
      return (a.learners || 0) - (b.learners || 0);
    case "updated-asc": {
      const ta = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const tb = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return ta - tb;
    }
    case "updated-desc": {
      const ta = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const tb = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return tb - ta;
    }
    case "newest":
    default:
      return (b.id ?? 0) - (a.id ?? 0);
  }
}

function mapCourseRecord(c) {
  const updatedTimestamp = c.updatedAt || c.createdAt || null;
  return {
    id: c.id,
    title: c.title || "",
    courseCode: c.courseCode || "",
    description: c.description || "",
    curriculum: c.curriculum || "",
    categoryId: c.categoryId,
    category: c.categoryName || "General",
    duration: c.duration || "—",
    difficulty: c.difficulty || "Not set",
    status: (c.status || "published").toLowerCase(),
    featured: Boolean(c.featured),
    active: c.active !== false,
    modules: c.modulesCount ?? 0,
    rating: c.rating ?? null,
    learners: c.learners ?? 0,
    updatedAt: updatedTimestamp,
    updated: formatUpdatedLabel(updatedTimestamp),
    thumbnail: c.thumbnail || DEFAULT_THUMBNAIL,
  };
}

export default function useCourses() {
  const [searchParams, setSearchParams] = useSearchParams();
  const scope = useAuthScope();
  const [mutating, setMutating] = useState(false);
  const searchQuery = searchParams.get("q") || "";
  const parsedTab = Number.parseInt(searchParams.get("tab") || "0", 10);
  const activeTab = Number.isNaN(parsedTab) || parsedTab < 0 ? 0 : parsedTab;
  const selectedCat = searchParams.get("category") || "All";
  const selectedDiff = searchParams.get("diff") || "All";
  const [viewMode, setViewMode] = useState("list");
  const [selected, setSelected] = useState(new Set());
  const [openDropdown, setOpenDropdown] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState(null);
  const sortBy = searchParams.get("sort") || "newest";
  const parsedPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const page = Number.isNaN(parsedPage) || parsedPage < 1 ? 1 : parsedPage;
  const pageSize = DEFAULT_PAGE_SIZE;
  const [analyticsCourse, setAnalyticsCourse] = useState(null);

  const updateFilters = useCallback(
    (updates, options = { replace: false }) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          Object.entries(updates).forEach(([key, value]) => {
            if (
              value == null ||
              value === "" ||
              value === "All" ||
              (key === "tab" && Number(value) <= 0) ||
              (key === "page" && Number(value) <= 1) ||
              (key === "sort" && value === "newest")
            ) {
              next.delete(key);
            } else {
              next.set(key, String(value));
            }
          });
          return next;
        },
        options
      );
    },
    [setSearchParams]
  );

  const setPage = useCallback(
    (valOrUpdater) => {
      const nextPage = typeof valOrUpdater === "function" ? valOrUpdater(page) : valOrUpdater;
      updateFilters({ page: Math.max(1, Number(nextPage) || 1) });
    },
    [page, updateFilters]
  );

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 3000);
  }, []);

  const coursesQuery = useCoursesQuery();
  const categoriesQuery = useCategoriesQuery();

  const courses = useMemo(() => {
    const list = Array.isArray(coursesQuery.data) ? coursesQuery.data : [];
    return list.map(mapCourseRecord);
  }, [coursesQuery.data]);

  const categories = useMemo(
    () => (Array.isArray(categoriesQuery.data) ? categoriesQuery.data : []),
    [categoriesQuery.data]
  );

  const isInitialLoading = coursesQuery.isPending && coursesQuery.data === undefined;
  const isError = coursesQuery.isError && coursesQuery.data === undefined;
  const isRefreshing = (coursesQuery.isFetching || categoriesQuery.isFetching) && !isInitialLoading;
  const loading = isInitialLoading || mutating;
  const setLoading = setMutating;

  const loadData = useCallback(async () => {
    await Promise.all([coursesQuery.refetch(), categoriesQuery.refetch()]);
  }, [coursesQuery, categoriesQuery]);

  useEffect(() => {
    return subscribeDataSync(["courses", "curriculum", "categories"], () => {
      coursesQuery.refetch();
      categoriesQuery.refetch();
    });
  }, [coursesQuery, categoriesQuery]);

  const setSearch = (val) => {
    updateFilters({ q: val, page: 1 }, { replace: true });
  };

  const setActiveTab = (idx) => {
    updateFilters({ tab: idx, page: 1 });
  };

  const setSelectedCat = (cat) => {
    updateFilters({ category: cat, page: 1 });
  };

  const setSelectedDiff = (diff) => {
    updateFilters({ diff: diff, page: 1 });
  };

  const setSortBy = (nextSort) => {
    updateFilters({ sort: nextSort, page: 1 });
  };

  const handleSortColumn = (colKey) => {
    const togglePairs = {
      id: ["newest", "id-asc"],
      title: ["title-asc", "title-desc"],
      category: ["category-asc", "category-desc"],
      difficulty: ["difficulty-asc", "difficulty-desc"],
      duration: ["duration-desc", "duration-asc"],
      status: ["status-asc", "status-desc"],
      active: ["active-desc", "active-asc"],
      featured: ["featured-desc", "featured-asc"],
      learners: ["learners-desc", "learners-asc"],
      updated: ["updated-desc", "updated-asc"],
    };
    const pair = togglePairs[colKey];
    if (!pair) return;
    setSortBy(sortBy === pair[0] ? pair[1] : pair[0]);
  };

  /* ─── Filtering & Sorting ────────────────────────────────────── */
  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const tabFilter = TABS[activeTab]?.filter ?? null;

    return courses
      .filter((c) => {
        const matchSearch =
          !query ||
          c.title.toLowerCase().includes(query) ||
          c.courseCode.toLowerCase().includes(query) ||
          c.category.toLowerCase().includes(query);

        const matchTab =
          tabFilter === null
            ? true
            : tabFilter === "featured"
              ? Boolean(c.featured)
              : c.status === tabFilter;

        const matchCat = selectedCat === "All" || c.category === selectedCat;
        const matchDiff =
          selectedDiff === "All" ||
          c.difficulty.toLowerCase() === selectedDiff.toLowerCase();

        return matchSearch && matchTab && matchCat && matchDiff;
      })
      .sort((a, b) => compareCourses(a, b, sortBy));
  }, [courses, searchQuery, activeTab, selectedCat, selectedDiff, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage, pageSize]);

  /* ─── Selection ──────────────────────────────────────────────── */
  const toggleSelect = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const toggleAll = () => {
    const targetList = filtered;
    const allChecked = targetList.length > 0 && targetList.every((c) => selected.has(c.id));
    setSelected(allChecked ? new Set() : new Set(targetList.map((c) => c.id)));
  };

  const toggleFeatured = async (id) => {
    const current = courses.find((c) => c.id === id);
    if (!current) return;
    const nextFeatured = !current.featured;

    queryClient.setQueryData(queryKeys.courses(scope), (prev) =>
      Array.isArray(prev) ? prev.map((c) => (c.id === id ? { ...c, featured: nextFeatured } : c)) : prev
    );

    try {
      const updated = await courseService.updateCourseFlags(id, { featured: nextFeatured });
      if (updated) {
        queryClient.setQueryData(queryKeys.courses(scope), (prev) =>
          Array.isArray(prev) ? prev.map((c) => (c.id === id ? updated : c)) : prev
        );
      }
      publishDataSync(["courses", "curriculum"]);
      showToast(nextFeatured ? "Course marked as featured." : "Course removed from featured.");
    } catch (err) {
      console.error("Failed to toggle featured flag:", err);
      queryClient.setQueryData(queryKeys.courses(scope), (prev) =>
        Array.isArray(prev) ? prev.map((c) => (c.id === id ? { ...c, featured: current.featured } : c)) : prev
      );
      showToast("Failed to update featured status.", "error");
    }
  };

  const toggleActive = async (id) => {
    const current = courses.find((c) => c.id === id);
    if (!current) return;
    const nextActive = !current.active;

    queryClient.setQueryData(queryKeys.courses(scope), (prev) =>
      Array.isArray(prev) ? prev.map((c) => (c.id === id ? { ...c, active: nextActive } : c)) : prev
    );

    try {
      const updated = await courseService.updateCourseFlags(id, { active: nextActive });
      if (updated) {
        queryClient.setQueryData(queryKeys.courses(scope), (prev) =>
          Array.isArray(prev) ? prev.map((c) => (c.id === id ? updated : c)) : prev
        );
      }
      publishDataSync(["courses", "curriculum"]);
      showToast(nextActive ? "Course activated." : "Course deactivated.");
    } catch (err) {
      console.error("Failed to toggle active flag:", err);
      queryClient.setQueryData(queryKeys.courses(scope), (prev) =>
        Array.isArray(prev) ? prev.map((c) => (c.id === id ? { ...c, active: current.active } : c)) : prev
      );
      showToast("Failed to update active status.", "error");
    }
  };

  /* ─── Delete ─────────────────────────────────────────────────── */
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.isBulk) {
        let successCount = 0;
        let failCount = 0;
        await Promise.all(
          Array.from(deleteTarget.ids).map(async (id) => {
            try {
              await courseService.deleteCourse(id);
              successCount++;
            } catch (err) {
              console.error(`Failed to delete course ${id}:`, err);
              failCount++;
            }
          })
        );
        setSelected(new Set());
        await loadData();
        publishDataSync(["courses", "curriculum", "categories"]);
        if (failCount > 0) {
          showToast(`Deleted ${successCount} courses. Failed to delete ${failCount} courses.`, "error");
        } else {
          showToast("Selected courses deleted successfully.", "success");
        }
      } else {
        await courseService.deleteCourse(deleteTarget.id);
        setSelected((prev) => {
          const next = new Set(prev);
          next.delete(deleteTarget.id);
          return next;
        });
        await loadData();
        publishDataSync(["courses", "curriculum", "categories"]);
        showToast("Course deleted successfully.", "success");
      }
      setDeleteTarget(null);
    } catch (err) {
      console.error(err);
      showToast("An error occurred during deletion.", "error");
    } finally {
      setDeleting(false);
    }
  };

  /* ─── Bulk Actions ───────────────────────────────────────────── */
  const handleBulkStatusChange = async (statusVal) => {
    const normalizedStatus = statusVal.charAt(0).toUpperCase() + statusVal.slice(1).toLowerCase();
    setLoading(true);
    let successCount = 0;
    let failCount = 0;
    try {
      await Promise.all(
        Array.from(selected).map(async (id) => {
          try {
            const full = await courseService.getCourseById(id);
            if (full) {
              const req = {
                title: full.title,
                description: full.description,
                thumbnail: full.thumbnail,
                curriculum: full.curriculum,
                difficulty: full.difficulty,
                duration: full.duration,
                categoryId: full.categoryId,
                status: normalizedStatus,
                active: full.active,
                featured: full.featured,
                slug: full.slug,
                language: full.language,
                targetAudience: full.targetAudience,
                hasCertificate: full.hasCertificate,
                currency: full.currency,
                price: full.price,
                courseCode: full.courseCode,
                teaserVideoUrl: full.teaserVideoUrl,
                prerequisites: full.prerequisites,
                takeaways: full.takeaways,
              };
              await courseService.updateCourse(id, req);
              successCount++;
            }
          } catch (err) {
            console.error(`Failed to update course status for ID ${id}:`, err);
            failCount++;
          }
        })
      );
    } finally {
      setSelected(new Set());
      await loadData();
      publishDataSync(["courses", "curriculum", "categories"]);
      if (failCount > 0) {
        showToast(`Bulk action: ${successCount} updated successfully, ${failCount} failed.`, "error");
      } else {
        showToast(`Successfully updated status to ${normalizedStatus} for selected courses.`, "success");
      }
    }
  };

  const handleBulkFeature = async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    setLoading(true);
    let successCount = 0;
    let failCount = 0;
    try {
      await Promise.all(
        ids.map(async (id) => {
          try {
            await courseService.updateCourseFlags(id, { featured: true });
            successCount++;
          } catch (err) {
            console.error(`Failed to feature course ${id}:`, err);
            failCount++;
          }
        })
      );
    } finally {
      setSelected(new Set());
      await loadData();
      publishDataSync(["courses", "curriculum"]);
      if (failCount > 0) {
        showToast(`Featured ${successCount} courses; ${failCount} failed.`, "error");
      } else {
        showToast("Successfully marked selected courses as Featured.", "success");
      }
    }
  };

  const duplicateCourse = async (id) => {
    setLoading(true);
    try {
      const duplicated = await courseService.duplicateCourse(id);
      showToast(`Course "${duplicated?.title || "Copy"}" created successfully.`, "success");
      await loadData();
      publishDataSync(["courses", "curriculum", "categories"]);
    } catch (err) {
      console.error("Failed to duplicate course:", err);
      showToast(err.response?.data?.message || "Error duplicating course.", "error");
    } finally {
      setLoading(false);
    }
  };

  return {
    courses,
    categories,
    loading,
    isError,
    isRefreshing,
    searchQuery,
    setSearch,
    activeTab,
    setActiveTab,
    selectedCat,
    setSelectedCat,
    selectedDiff,
    setSelectedDiff,
    viewMode,
    setViewMode,
    selected,
    setSelected,
    openDropdown,
    setOpenDropdown,
    deleteTarget,
    setDeleteTarget,
    deleting,
    toast,
    showToast,
    filtered,
    paginated,
    page: safePage,
    setPage,
    pageSize,
    totalPages,
    toggleSelect,
    toggleAll,
    toggleFeatured,
    toggleActive,
    confirmDelete,
    handleBulkStatusChange,
    handleBulkFeature,
    loadData,
    sortBy,
    setSortBy,
    handleSortColumn,
    analyticsCourse,
    setAnalyticsCourse,
    duplicateCourse,
  };
}
