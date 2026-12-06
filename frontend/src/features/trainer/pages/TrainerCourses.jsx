import { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { BookOpen, Layers, Users, ChevronDown, ChevronRight, FileText, Shield, X, Edit3, Eye, AlertCircle } from "lucide-react";
import AppLayout from "@/app/layouts/AppLayout";
import { useAuth } from "@/features/auth/context/AuthContext";
import api from "@/shared/services/api";
import EmptyState from "@/shared/components/EmptyState";
import ActionMenu from "@/shared/components/ui/action-menu";
import { useCoursesQuery, useBatchesQuery } from "@/shared/hooks/usePortalQueries";
import { CardGridSkeleton, QueryErrorState, RefreshingPill } from "@/shared/components/ui/data-states";

export default function TrainerCourses() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const courseFilterParam = searchParams.get("courseId") || "";
  const batchFilterParam = searchParams.get("batchId") || "";
  const { user, refreshUser } = useAuth();
  const canEditContent = Boolean(user?.canEditCourseContent);
  const [modulesByCourse, setModulesByCourse] = useState({});
  const [expandedCourseId, setExpandedCourseId] = useState(null);
  const autoExpandedCourseRef = useRef("");

  useEffect(() => {
    refreshUser?.();
  }, [refreshUser]);

  const coursesQuery = useCoursesQuery();
  const batchesQuery = useBatchesQuery();

  const courses = useMemo(
    () => (Array.isArray(coursesQuery.data) ? coursesQuery.data : []),
    [coursesQuery.data]
  );
  const batches = useMemo(
    () => (Array.isArray(batchesQuery.data) ? batchesQuery.data : []),
    [batchesQuery.data]
  );

  const isInitialLoading =
    (coursesQuery.isPending && coursesQuery.data === undefined) ||
    (batchesQuery.isPending && batchesQuery.data === undefined);
  const isError =
    (coursesQuery.isError && coursesQuery.data === undefined) ||
    (batchesQuery.isError && batchesQuery.data === undefined);
  const isRefreshing =
    (coursesQuery.isFetching || batchesQuery.isFetching) && !isInitialLoading;

  const batchesByCourseId = useMemo(() => {
    const map = new Map();
    batches.forEach((batch) => {
      const ids = Array.isArray(batch.courseIds) ? batch.courseIds : [];
      ids.forEach((cid) => {
        const key = String(cid);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(batch);
      });
    });
    return map;
  }, [batches]);

  const visibleCourses = useMemo(() => {
    return courses.filter((c) => {
      if (courseFilterParam && String(c.id) !== String(courseFilterParam)) {
        return false;
      }
      if (batchFilterParam) {
        const linked = batchesByCourseId.get(String(c.id)) || [];
        return linked.some(
          (b) =>
            String(b.id) === String(batchFilterParam) ||
            (b.name && String(b.name).toLowerCase() === String(batchFilterParam).toLowerCase())
        );
      }
      return true;
    });
  }, [courses, courseFilterParam, batchFilterParam, batchesByCourseId]);

  useEffect(() => {
    if (!courseFilterParam) {
      autoExpandedCourseRef.current = "";
      return;
    }
    if (visibleCourses.length === 0) return;
    const match = visibleCourses.find((c) => String(c.id) === String(courseFilterParam));
    if (!match || autoExpandedCourseRef.current === String(match.id)) return;
    autoExpandedCourseRef.current = String(match.id);
    setExpandedCourseId(match.id);
    api
      .get("/modules", { params: { courseId: match.id } })
      .then((res) => {
        const mods = Array.isArray(res.data?.data) ? res.data.data : [];
        setModulesByCourse((prev) => (prev[match.id] ? prev : { ...prev, [match.id]: mods }));
      })
      .catch(() => {
        setModulesByCourse((prev) => (prev[match.id] ? prev : { ...prev, [match.id]: [] }));
      });
  }, [courseFilterParam, visibleCourses]);

  const toggleExpand = async (courseId) => {
    if (expandedCourseId === courseId) {
      setExpandedCourseId(null);
      return;
    }
    setExpandedCourseId(courseId);
    if (!modulesByCourse[courseId]) {
      try {
        const res = await api.get("/modules", { params: { courseId } });
        const mods = Array.isArray(res.data?.data) ? res.data.data : [];
        setModulesByCourse((prev) => ({ ...prev, [courseId]: mods }));
      } catch {
        setModulesByCourse((prev) => ({ ...prev, [courseId]: [] }));
      }
    }
  };

  return (
    <AppLayout>
      <div className="max-w-[1400px] mx-auto w-full space-y-6 pb-12">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                canEditContent
                  ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                  : "bg-[#6C1D5F]/10 text-[#6C1D5F]"
              }`}
            >
              {canEditContent && <Shield size={11} />}
              {canEditContent ? "Content Editor (Assigned Courses Only)" : "Read-Only View"}
            </span>
            <h1 className="text-2xl font-extrabold text-slate-900 mt-1">My Assigned Courses</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Courses explicitly assigned to you per batch by your Administrator. Teaching a course never auto-grants access to sibling courses in a batch.
            </p>
          </div>
          <RefreshingPill refreshing={isRefreshing} />
        </div>

        {(courseFilterParam || batchFilterParam) && (
          <div className="bg-[#6C1D5F]/5 border border-[#6C1D5F]/20 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 font-semibold">
              <span>Showing filtered courses</span>
              {batchFilterParam && (
                <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[#6C1D5F] text-[11px] font-bold">
                  Batch: {batchFilterParam}
                </span>
              )}
              {courseFilterParam && (
                <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[#6C1D5F] text-[11px] font-bold">
                  Course #{courseFilterParam}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#6C1D5F] hover:underline cursor-pointer"
            >
              <X size={13} /> Show All Assigned Courses
            </button>
          </div>
        )}

        {isInitialLoading ? (
          <CardGridSkeleton count={4} className="grid-cols-1 md:grid-cols-2" />
        ) : isError ? (
          <QueryErrorState
            title="Unable to load assigned courses"
            message="We couldn't fetch your assigned courses right now. Please try again."
            onRetry={() => {
              coursesQuery.refetch();
              batchesQuery.refetch();
            }}
          />
        ) : visibleCourses.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={(courseFilterParam || batchFilterParam) ? "No matching courses found" : "No courses assigned yet"}
            description={(courseFilterParam || batchFilterParam)
              ? "Clear the active batch or course filter to see all courses assigned to you."
              : "Courses appear here once an Administrator explicitly assigns you to teach a course within a training batch."}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleCourses.map((course) => {
              const linkedBatches = batchesByCourseId.get(String(course.id)) || [];
              const isExpanded = expandedCourseId === course.id;
              const modules = modulesByCourse[course.id];

              return (
                <div
                  key={course.id}
                  className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden flex flex-col"
                >
                  <div className="p-5 space-y-3 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                            {course.categoryName || "Course"}
                          </span>
                          {(course.sharedBatchCount > 1 || linkedBatches.length > 1) && (
                            <span
                              title={`Shared across ${(course.sharedBatchNames || []).join(", ") || `${Math.max(course.sharedBatchCount || 0, linkedBatches.length)} batches`}`}
                              className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200"
                            >
                              <AlertCircle size={10} />
                              Shared ({Math.max(course.sharedBatchCount || 0, linkedBatches.length)} Batches)
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-slate-900 mt-1.5 [overflow-wrap:anywhere]">{course.title}</h3>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                          {course.status || "Published"}
                        </span>
                        <ActionMenu
                          label={`Actions for ${course.title}`}
                          items={[
                            {
                              label: canEditContent ? "Manage Content" : "View Content (Read-Only)",
                              icon: canEditContent ? Edit3 : Eye,
                              onSelect: () => navigate(`/trainer/courses/${course.id}/curriculum`),
                            },
                            {
                              label: "Preview Course",
                              icon: BookOpen,
                              onSelect: () => navigate(`/trainer/courses/${course.id}`),
                            },
                            {
                              label: isExpanded ? "Hide Module Breakdown" : "View Module Breakdown",
                              icon: Layers,
                              onSelect: () => toggleExpand(course.id),
                            },
                            {
                              label: "View Learners",
                              icon: Users,
                              onSelect: () => navigate(`/trainer/learners?course=${encodeURIComponent(course.id)}`),
                            },
                          ]}
                        />
                      </div>
                    </div>

                    {course.description && (
                      <p className="text-xs text-slate-500 line-clamp-2">{course.description}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] font-semibold text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <FileText size={13} className="text-[#6C1D5F]" />
                        {course.modulesCount ?? course.totalModules ?? 0} {(course.modulesCount ?? course.totalModules ?? 0) === 1 ? "Module" : "Modules"}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate(`/trainer/learners?course=${encodeURIComponent(course.id)}`)}
                        className="inline-flex items-center gap-1.5 hover:text-[#6C1D5F] hover:underline cursor-pointer"
                      >
                        <Users size={13} className="text-[#6C1D5F]" />
                        {course.learners ?? course.totalLearners ?? 0} {(course.learners ?? course.totalLearners ?? 0) === 1 ? "Learner" : "Learners"}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/trainer/batches?course=${encodeURIComponent(course.title)}`)}
                        className="inline-flex items-center gap-1.5 hover:text-[#6C1D5F] hover:underline cursor-pointer"
                      >
                        <Layers size={13} className="text-[#6C1D5F]" />
                        {linkedBatches.length} {linkedBatches.length === 1 ? "Batch" : "Batches"}
                      </button>
                    </div>

                    {linkedBatches.length > 0 && (
                      <div className="pt-1 space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Teaching in Batches
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {linkedBatches.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() =>
                                navigate(
                                  `/trainer/learners?batch=${encodeURIComponent(b.id)}&course=${encodeURIComponent(course.id)}`
                                )
                              }
                              title="View learners in this batch & course"
                              className="px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-100 text-[10px] font-semibold [overflow-wrap:anywhere] cursor-pointer transition-colors"
                            >
                              {b.name || b.id}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-2.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleExpand(course.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6C1D5F] hover:text-[#4A1E47] cursor-pointer"
                      >
                        {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        <span>{isExpanded ? "Hide Module Breakdown" : "View Module Breakdown"}</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/trainer/courses/${course.id}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          <Eye size={12} /> Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/trainer/courses/${course.id}/curriculum`)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                            canEditContent
                              ? "bg-[#6C1D5F] hover:bg-[#521347] text-white shadow-xs"
                              : "bg-slate-200 hover:bg-slate-300 text-slate-700"
                          }`}
                        >
                          {canEditContent ? <Edit3 size={12} /> : <BookOpen size={12} />}
                          {canEditContent ? "Manage Content" : "View Content (Read-Only)"}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200/70 space-y-1.5">
                        {!modules ? (
                          <p className="text-[11px] text-slate-400">Loading modules...</p>
                        ) : modules.length === 0 ? (
                          <p className="text-[11px] text-slate-400 italic">No modules authored yet.</p>
                        ) : (
                          modules.map((m, idx) => (
                            <div
                              key={m.id}
                              className="flex items-center justify-between text-[11.5px] bg-white border border-slate-200 rounded-lg px-3 py-2"
                            >
                              <span className="font-semibold text-slate-800">
                                {idx + 1}. {m.title}
                              </span>
                              <span className="text-[10px] text-slate-400 font-semibold">
                                {m.duration || "Self-paced"}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
