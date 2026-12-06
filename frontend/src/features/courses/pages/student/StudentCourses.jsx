import React, { useCallback, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  Search,
  Clock,
  Play,
  CheckCircle2,
  Layers,
  ChevronRight,
  TrendingUp,
  User,
} from "lucide-react";
import studentService from "@/features/student/services/studentService";
import EmptyState from "@/shared/components/EmptyState";
import { ProtectedImage } from "@/features/courses/components/curriculum/ProtectedMedia";
import { useAuthScope } from "@/shared/hooks/usePortalQueries";
import { CardGridSkeleton, QueryErrorState, RefreshingPill } from "@/shared/components/ui/data-states";

const FILTER_TABS = [
  { id: "ALL", label: "All Courses" },
  { id: "NOT_STARTED", label: "Not Started" },
  { id: "IN_PROGRESS", label: "In Progress" },
  { id: "COMPLETED", label: "Completed" },
];

export default function StudentCourses() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const scope = useAuthScope();
  const searchQuery = searchParams.get("q") || "";
  const rawStatus = searchParams.get("status") || "ALL";
  const statusFilter = ["ALL", "NOT_STARTED", "IN_PROGRESS", "COMPLETED"].includes(rawStatus)
    ? rawStatus
    : "ALL";

  const updateFilters = useCallback(
    (updates, options = { replace: false }) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          Object.entries(updates).forEach(([key, value]) => {
            if (value == null || value === "" || (key === "status" && value === "ALL")) {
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

  const coursesQuery = useQuery({
    queryKey: ["lms", scope, "student-courses"],
    queryFn: ({ signal }) => studentService.getEnrolledCourses({ signal }),
  });

  const courses = useMemo(
    () => (Array.isArray(coursesQuery.data) ? coursesQuery.data : []),
    [coursesQuery.data]
  );
  const loading = coursesQuery.isPending && coursesQuery.data === undefined;
  const isError = coursesQuery.isError && coursesQuery.data === undefined;
  const isRefreshing = coursesQuery.isFetching && !loading;

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return courses.filter((c) => {
      const matchesSearch =
        !q ||
        c.title?.toLowerCase().includes(q) ||
        c.description?.toLowerCase().includes(q) ||
        c.categoryName?.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (statusFilter === "ALL") return true;
      return (c.status || "NOT_STARTED").toUpperCase() === statusFilter;
    });
  }, [courses, searchQuery, statusFilter]);

  const statusBadge = (status) => {
    if (status === "COMPLETED") {
      return {
        label: "Completed",
        classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
        cta: "Review Course",
      };
    }
    if (status === "IN_PROGRESS") {
      return {
        label: "In Progress",
        classes: "bg-amber-50 text-amber-800 border-amber-200",
        cta: "Continue Learning",
      };
    }
    return {
      label: "Not Started",
      classes: "bg-slate-100 text-slate-700 border-slate-200",
      cta: "Start Course",
    };
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">My Courses</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Only courses assigned to you through your batches or direct enrolments appear here.
          </p>
        </div>
        <RefreshingPill refreshing={isRefreshing} />
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => updateFilters({ status: tab.id })}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? "bg-[#6C1D5F] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => updateFilters({ q: e.target.value }, { replace: true })}
            placeholder="Search enrolled courses..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-800 focus:bg-white focus:border-[#6C1D5F] outline-none"
          />
        </div>
      </div>

      {loading ? (
        <CardGridSkeleton count={6} className="grid-cols-1 md:grid-cols-2 lg:grid-cols-3" hasMedia />
      ) : isError ? (
        <QueryErrorState
          title="Unable to load your courses"
          message="We couldn't fetch your enrolled courses right now. Please try again."
          onRetry={() => coursesQuery.refetch()}
        />
      ) : filteredCourses.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10">
          <EmptyState
            icon={BookOpen}
            title={courses.length === 0 ? "No courses assigned yet" : "No matching courses found"}
            description={
              courses.length === 0
                ? "You do not have active course enrolments yet. Please contact your Administrator."
                : "Try clearing your search or switching status filters."
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredCourses.map((course) => {
            const meta = statusBadge(course.status);
            return (
              <div
                key={course.courseId}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs hover:shadow-md hover:border-[#6C1D5F]/40 transition-all flex flex-col"
              >
                <div
                  onClick={() => navigate(`/student/courses/${course.courseId}/learn`)}
                  className="h-40 bg-slate-100 relative overflow-hidden cursor-pointer"
                >
                  {course.thumbnail ? (
                    <ProtectedImage
                      src={course.thumbnail}
                      alt={course.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#6C1D5F]/15 to-[#01AC9F]/15">
                      <BookOpen size={36} className="text-[#6C1D5F]" />
                    </div>
                  )}
                  <span
                    className={`absolute top-3 right-3 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${meta.classes}`}
                  >
                    {meta.label}
                  </span>
                  <span className="absolute bottom-3 left-3 px-2 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-semibold">
                    {course.source === "BOTH"
                      ? "Batch + Direct"
                      : course.source === "DIRECT"
                      ? "Direct Enrolment"
                      : "Batch Enrolment"}
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold uppercase tracking-wider text-[#6C1D5F]">
                      <span>{course.categoryName || "Course"}</span>
                      {course.difficulty && (
                        <span className="text-slate-400">{course.difficulty}</span>
                      )}
                    </div>
                    <h3
                      onClick={() => navigate(`/student/courses/${course.courseId}/learn`)}
                      className="text-base font-bold text-slate-900 hover:text-[#6C1D5F] cursor-pointer line-clamp-1"
                    >
                      {course.title}
                    </h3>
                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {course.description || "Structured course modules and interactive materials."}
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                      <span className="inline-flex items-center gap-1">
                        <Layers size={12} className="text-[#6C1D5F]" />
                        {course.completedLessons}/{course.totalLessons} Lessons
                      </span>
                      {course.duration && (
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} /> {course.duration}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] font-medium min-w-0">
                      <User size={12} className={course.trainerConflict ? "text-amber-600 shrink-0" : "text-[#6C1D5F] shrink-0"} />
                      <span className="text-slate-400 shrink-0">Trainer:</span>
                      <span
                        className={`truncate font-semibold ${
                          course.trainerConflict
                            ? "text-amber-700"
                            : course.trainerName
                            ? "text-slate-700"
                            : "text-slate-400"
                        }`}
                      >
                        {course.trainerConflict
                          ? "Pending Assignment Review"
                          : course.trainerName || "Not Assigned"}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] font-bold">
                        <span className="text-slate-400">Progress</span>
                        <span className="text-slate-800">{course.progressPercent}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            course.status === "COMPLETED" ? "bg-emerald-600" : "bg-[#6C1D5F]"
                          }`}
                          style={{ width: `${course.progressPercent}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => navigate(`/student/courses/${course.courseId}/learn`)}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        {course.status === "COMPLETED" ? (
                          <CheckCircle2 size={14} />
                        ) : (
                          <Play size={13} className="fill-current" />
                        )}
                        <span>{meta.cta}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/student/progress?courseId=${encodeURIComponent(course.courseId)}`)}
                        title="View course progress"
                        className="p-2.5 rounded-xl border border-slate-200 hover:border-[#6C1D5F] text-slate-600 hover:text-[#6C1D5F] cursor-pointer"
                      >
                        <TrendingUp size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/student/courses/${course.courseId}`)}
                        title="Course overview"
                        className="p-2.5 rounded-xl border border-slate-200 hover:border-[#6C1D5F] text-slate-600 hover:text-[#6C1D5F] cursor-pointer"
                      >
                        <ChevronRight size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
