import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Trophy,
  X,
} from "lucide-react";
import { toast } from "sonner";
import studentService from "@/features/student/services/studentService";
import ContentBlockRenderer from "@/features/courses/components/curriculum/ContentBlockRenderer";

import { ListItemsSkeleton } from "@/shared/components/ui/data-states";

export default function StudentLessonDetail() {
  const { courseId, lessonId } = useParams();
  const navigate = useNavigate();

  const [workspace, setWorkspace] = useState(null);
  const [activeSubId, setActiveSubId] = useState(lessonId ? Number(lessonId) : null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [markingComplete, setMarkingComplete] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [expandedModuleIds, setExpandedModuleIds] = useState(() => new Set());
  const lastRecordedSubIdRef = useRef(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setForbidden(false);
    try {
      const data = await studentService.getCourseWorkspace(courseId);
      setWorkspace(data);
      const modules = data?.modules || [];
      setExpandedModuleIds(new Set(modules.map((m) => m.id)));
      const requestedId = lessonId ? Number(lessonId) : null;
      const flatLessons = modules.flatMap((m) => m.subModules || []);
      const validRequested = requestedId && flatLessons.some((l) => l.id === requestedId);
      const initialSubId = validRequested
        ? requestedId
        : data?.recommendedSubModuleId || flatLessons[0]?.id || null;
      setActiveSubId(initialSubId);
    } catch (err) {
      if (err.response?.status === 403) {
        setForbidden(true);
      } else {
        toast.error(err.response?.data?.message || "Unable to load course workspace.");
      }
      setWorkspace(null);
    } finally {
      setLoading(false);
    }
  }, [courseId, lessonId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const flatLessons = useMemo(() => {
    if (!workspace?.modules) return [];
    const items = [];
    workspace.modules.forEach((mod) => {
      (mod.subModules || []).forEach((sub) => {
        items.push({ ...sub, moduleId: mod.id, moduleTitle: mod.title });
      });
    });
    return items;
  }, [workspace]);

  const activeLesson = useMemo(
    () => flatLessons.find((l) => l.id === activeSubId) || flatLessons[0] || null,
    [flatLessons, activeSubId]
  );

  useEffect(() => {
    if (!activeLesson?.moduleId) return;
    setExpandedModuleIds((prev) => {
      if (prev.has(activeLesson.moduleId)) return prev;
      const next = new Set(prev);
      next.add(activeLesson.moduleId);
      return next;
    });
  }, [activeLesson?.moduleId]);

  const toggleModule = (modId) => {
    setExpandedModuleIds((prev) => {
      const next = new Set(prev);
      if (next.has(modId)) {
        next.delete(modId);
      } else {
        next.add(modId);
      }
      return next;
    });
  };

  const activeIndex = useMemo(
    () => (activeLesson ? flatLessons.findIndex((l) => l.id === activeLesson.id) : -1),
    [flatLessons, activeLesson]
  );

  const prevLesson = activeIndex > 0 ? flatLessons[activeIndex - 1] : null;
  const nextLesson =
    activeIndex >= 0 && activeIndex < flatLessons.length - 1 ? flatLessons[activeIndex + 1] : null;

  useEffect(() => {
    if (!activeLesson?.id || forbidden) return;
    if (lastRecordedSubIdRef.current === activeLesson.id) return;
    lastRecordedSubIdRef.current = activeLesson.id;

    studentService
      .recordLessonAccess(activeLesson.id)
      .then((res) => {
        if (!res) return;
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                course: {
                  ...prev.course,
                  status: res.enrolmentStatus || prev.course.status,
                  progressPercent: res.progressPercent ?? prev.course.progressPercent,
                  lastSubModuleId: activeLesson.id,
                },
              }
            : prev
        );
      })
      .catch(() => {});
  }, [activeLesson?.id, forbidden]);

  const handleSelectLesson = (sub) => {
    setActiveSubId(sub.id);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
    navigate(`/student/courses/${courseId}/modules/${sub.moduleId}/lessons/${sub.id}`, {
      replace: true,
    });
  };

  const handleMarkComplete = async () => {
    if (!activeLesson || markingComplete) return;
    setMarkingComplete(true);
    try {
      const updated = await studentService.markLessonCompleted(activeLesson.id, true);
      setWorkspace((prev) => {
        if (!prev) return prev;
        const nextModules = (prev.modules || []).map((mod) => ({
          ...mod,
          subModules: (mod.subModules || []).map((sm) =>
            sm.id === activeLesson.id
              ? { ...sm, completed: true, completedAt: updated.completedAt }
              : sm
          ),
        }));
        return {
          ...prev,
          course: {
            ...prev.course,
            completedLessons: updated.completedLessons,
            totalLessons: updated.totalLessons,
            progressPercent: updated.progressPercent,
            status: updated.enrolmentStatus,
            completedAt: updated.courseCompletedAt,
          },
          modules: nextModules,
        };
      });

      if (updated.enrolmentStatus === "COMPLETED") {
        toast.success("Congratulations! You have completed all lessons in this course.");
      } else {
        toast.success(`Lesson marked complete (${updated.progressPercent}% course progress)`);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update lesson progress.");
    } finally {
      setMarkingComplete(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1200px] mx-auto p-6 space-y-6">
        <ListItemsSkeleton count={5} />
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="max-w-md mx-auto my-14 bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-4 shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <Lock size={22} />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Access Restricted</h2>
        <p className="text-xs text-slate-500 leading-relaxed">
          You are not actively enrolled in this course. Contact your Administrator if you believe you should have access.
        </p>
        <button
          type="button"
          onClick={() => navigate("/student/courses")}
          className="px-4 py-2 rounded-lg bg-[#6C1D5F] text-white text-xs font-bold cursor-pointer"
        >
          Back to My Courses
        </button>
      </div>
    );
  }

  if (!workspace?.course) {
    return (
      <div className="max-w-md mx-auto my-14 bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
        <h2 className="text-base font-bold text-slate-800">Course Not Found</h2>
        <button
          type="button"
          onClick={() => navigate("/student/courses")}
          className="px-4 py-2 rounded-lg bg-[#6C1D5F] text-white text-xs font-bold cursor-pointer"
        >
          Back to My Courses
        </button>
      </div>
    );
  }

  const course = workspace.course;
  const progressPercent = Math.min(100, Math.max(0, Math.round(course.progressPercent || 0)));
  const isCompletedCourse = course.status === "COMPLETED";

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-slate-50/70">
      {/* Focused Course Workspace Header */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center justify-between gap-2 sm:contents">
          <button
            type="button"
            onClick={() => navigate("/student/courses")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#6C1D5F] text-xs font-semibold text-slate-700 hover:text-[#6C1D5F] cursor-pointer shrink-0 transition-colors sm:order-1"
          >
            <ArrowLeft size={14} />
            <span className="whitespace-nowrap">Back to My Courses</span>
          </button>

          <div className="flex items-center gap-2 shrink-0 sm:order-4">
            {isCompletedCourse && (
              <button
                type="button"
                onClick={() => navigate(`/student/courses/${courseId}/completed`)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                <Trophy size={13} /> Summary
              </button>
            )}

            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-expanded={sidebarOpen}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer shrink-0 transition-colors"
              title={sidebarOpen ? "Collapse Curriculum" : "Show Curriculum"}
            >
              {sidebarOpen ? <PanelLeftClose size={14} /> : <PanelLeftOpen size={14} />}
              <span>Curriculum</span>
            </button>
          </div>
        </div>

        <div className="min-w-0 sm:flex-1 sm:order-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 break-words leading-snug">
              {course.title}
            </h1>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 border ${
                isCompletedCourse
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : progressPercent > 0
                  ? "bg-[#6C1D5F]/10 text-[#6C1D5F] border-[#6C1D5F]/20"
                  : "bg-slate-100 text-slate-600 border-slate-200"
              }`}
            >
              {isCompletedCourse ? "Completed" : progressPercent > 0 ? "In Progress" : "Not Started"}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-0.5">
            {course.completedLessons} of {course.totalLessons} lessons completed
          </p>
        </div>

        <div className="w-full sm:w-48 space-y-1 shrink-0 sm:order-3">
          <div className="flex justify-between text-[11px] font-bold">
            <span className="text-slate-500">Course Progress</span>
            <span className={isCompletedCourse ? "text-emerald-700" : "text-[#6C1D5F]"}>
              {progressPercent}%
            </span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                progressPercent >= 100 ? "bg-emerald-600" : "bg-[#6C1D5F]"
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </header>

      {/* Workspace Split Body */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {/* Mobile Curriculum Drawer Backdrop */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 top-14 bg-slate-900/35 z-20 lg:hidden"
            aria-hidden="true"
          />
        )}

        {/* Curriculum Tree Sidebar */}
        {sidebarOpen && (
          <aside className="absolute inset-y-0 left-0 z-30 w-[min(21rem,88vw)] bg-white border-r border-slate-200 shadow-xl flex flex-col min-h-0 lg:static lg:z-auto lg:w-80 xl:w-[340px] lg:shadow-none shrink-0">
            <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Course Curriculum
                </h2>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                  {workspace.modules.length} {workspace.modules.length === 1 ? "module" : "modules"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 lg:hidden cursor-pointer"
                aria-label="Close curriculum panel"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
              {workspace.modules.length === 0 ? (
                <div className="p-6 text-xs text-slate-400">No modules added yet.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {workspace.modules.map((mod, modIdx) => {
                    const subModules = mod.subModules || [];
                    const completedInModule = subModules.filter((s) => s.completed).length;
                    const isExpanded = expandedModuleIds.has(mod.id);
                    return (
                      <div key={mod.id} className="py-1.5">
                        <button
                          type="button"
                          onClick={() => toggleModule(mod.id)}
                          aria-expanded={isExpanded}
                          className="w-full px-4 py-2.5 text-left flex items-start gap-2.5 hover:bg-slate-50/80 transition-colors cursor-pointer"
                        >
                          <span className="w-5 h-5 rounded bg-[#6C1D5F]/10 text-[#6C1D5F] flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                            {modIdx + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-800 leading-snug [overflow-wrap:anywhere]">
                              {mod.title}
                            </p>
                            <p className="text-[10.5px] text-slate-400 font-medium mt-0.5">
                              {completedInModule}/{subModules.length} completed
                            </p>
                          </div>
                          {isExpanded ? (
                            <ChevronDown size={14} className="text-slate-400 shrink-0 mt-0.5" />
                          ) : (
                            <ChevronRight size={14} className="text-slate-400 shrink-0 mt-0.5" />
                          )}
                        </button>

                        {isExpanded && (
                          <div className="space-y-0.5 px-2.5 pb-1.5">
                            {subModules.map((sub) => {
                              const isActive = activeLesson?.id === sub.id;
                              return (
                                <button
                                  key={sub.id}
                                  type="button"
                                  onClick={() => handleSelectLesson({ ...sub, moduleId: mod.id })}
                                  className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-start gap-2.5 transition-colors cursor-pointer ${
                                    isActive
                                      ? "bg-[#6C1D5F]/10 text-[#6C1D5F] font-bold border border-[#6C1D5F]/15"
                                      : "text-slate-600 hover:bg-slate-50"
                                  }`}
                                >
                                  {sub.completed ? (
                                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                                  ) : (
                                    <Circle
                                      size={14}
                                      className={
                                        isActive
                                          ? "text-[#6C1D5F] shrink-0 mt-0.5"
                                          : "text-slate-300 shrink-0 mt-0.5"
                                      }
                                    />
                                  )}
                                  <span className="flex-1 min-w-0 leading-snug [overflow-wrap:anywhere]">
                                    {sub.title}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Main Lesson Canvas */}
        <section className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 lg:p-8 custom-scrollbar">
          <div className="max-w-3xl mx-auto space-y-6 pb-8">
            {!activeLesson ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
                <BookOpen size={28} className="mx-auto text-slate-400" />
                <h2 className="text-sm font-bold text-slate-800">No Lessons Available Yet</h2>
                <p className="text-xs text-slate-500">
                  Your instructors have not published lesson blocks for this course yet.
                </p>
              </div>
            ) : (
              <>
                <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#6C1D5F] [overflow-wrap:anywhere]">
                      {activeLesson.moduleTitle}
                    </span>
                    {activeLesson.completed && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                        <CheckCircle2 size={12} /> Completed
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 break-words leading-snug">
                    {activeLesson.title}
                  </h2>
                  {activeLesson.description && (
                    <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                      {activeLesson.description}
                    </p>
                  )}
                </div>

                <ContentBlockRenderer
                  blocks={activeLesson.contents}
                  isCompleted={Boolean(activeLesson.completed)}
                />

                {/* Lesson Footer Navigation & Completion Action */}
                <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-2 sm:flex sm:items-center sm:justify-between gap-2.5 sm:gap-3 shadow-xs">
                  <button
                    type="button"
                    disabled={!prevLesson}
                    onClick={() => prevLesson && handleSelectLesson(prevLesson)}
                    className="inline-flex items-center justify-center sm:justify-start gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:border-[#6C1D5F] hover:text-[#6C1D5F] disabled:opacity-40 cursor-pointer sm:order-1"
                  >
                    <ChevronLeft size={14} /> Previous Lesson
                  </button>

                  <button
                    type="button"
                    disabled={!nextLesson}
                    onClick={() => nextLesson && handleSelectLesson(nextLesson)}
                    className="inline-flex items-center justify-center sm:justify-end gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:border-[#6C1D5F] hover:text-[#6C1D5F] disabled:opacity-40 cursor-pointer sm:order-3"
                  >
                    Next Lesson <ChevronRight size={14} />
                  </button>

                  <button
                    type="button"
                    disabled={markingComplete || activeLesson.completed}
                    onClick={handleMarkComplete}
                    className={`col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer sm:order-2 ${
                      activeLesson.completed
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-[#6C1D5F] hover:bg-[#4A1E47] text-white"
                    }`}
                  >
                    <CheckCircle2 size={14} />
                    {activeLesson.completed
                      ? "Lesson Completed"
                      : markingComplete
                      ? "Saving..."
                      : "Mark as Complete"}
                  </button>
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
