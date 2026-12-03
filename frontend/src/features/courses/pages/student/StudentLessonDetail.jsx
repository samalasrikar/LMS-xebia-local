import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Lock,
  Menu,
  X,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import studentService from "@/features/student/services/studentService";
import ContentBlockRenderer from "@/features/courses/components/curriculum/ContentBlockRenderer";

export default function StudentLessonDetail() {
  const { courseId, lessonId } = useParams();
  const navigate = useNavigate();

  const [workspace, setWorkspace] = useState(null);
  const [activeSubId, setActiveSubId] = useState(lessonId ? Number(lessonId) : null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [markingComplete, setMarkingComplete] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const lastRecordedSubIdRef = useRef(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setForbidden(false);
    try {
      const data = await studentService.getCourseWorkspace(courseId);
      setWorkspace(data);
      const requestedId = lessonId ? Number(lessonId) : null;
      const flatLessons = (data?.modules || []).flatMap((m) => m.subModules || []);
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
      <div className="p-12 text-center text-xs text-slate-400 font-semibold">
        Loading Course Learning Workspace...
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

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] -m-4 sm:-m-6 bg-slate-50">
      {/* Workspace Header */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate("/student/courses")}
            className="p-2 rounded-lg border border-slate-200 hover:border-[#6C1D5F] text-slate-600 hover:text-[#6C1D5F] cursor-pointer shrink-0"
            title="Back to My Courses"
          >
            <ArrowLeft size={15} />
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
            title="Toggle Curriculum Tree"
          >
            {sidebarOpen ? <X size={15} /> : <Menu size={15} />}
          </button>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
              {course.title}
            </h1>
            <p className="text-[11px] text-slate-500">
              {course.completedLessons} of {course.totalLessons} lessons completed
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-36 sm:w-48 space-y-1">
            <div className="flex justify-between text-[10.5px] font-bold">
              <span className="text-slate-500">Course Progress</span>
              <span className="text-[#6C1D5F]">{course.progressPercent}%</span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  course.progressPercent >= 100 ? "bg-emerald-600" : "bg-[#6C1D5F]"
                }`}
                style={{ width: `${course.progressPercent}%` }}
              />
            </div>
          </div>

          {course.status === "COMPLETED" && (
            <button
              type="button"
              onClick={() => navigate(`/student/courses/${courseId}/completed`)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              <Trophy size={13} /> Completed
            </button>
          )}
        </div>
      </header>

      {/* Workspace Split Body */}
      <div className="flex-1 flex overflow-hidden">
        {/* Curriculum Tree Sidebar */}
        {sidebarOpen && (
          <aside className="w-72 sm:w-80 bg-white border-r border-slate-200 overflow-y-auto shrink-0">
            <div className="p-4 border-b border-slate-100">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Course Curriculum
              </h2>
            </div>

            {workspace.modules.length === 0 ? (
              <div className="p-6 text-xs text-slate-400">No modules added yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {workspace.modules.map((mod, modIdx) => (
                  <div key={mod.id} className="py-2">
                    <div className="px-4 py-2 text-xs font-bold text-slate-800 flex items-center gap-2">
                      <span className="w-5 h-5 rounded bg-[#6C1D5F]/10 text-[#6C1D5F] flex items-center justify-center text-[10px] shrink-0">
                        {modIdx + 1}
                      </span>
                      <span className="truncate">{mod.title}</span>
                    </div>
                    <div className="space-y-0.5 px-2">
                      {(mod.subModules || []).map((sub) => {
                        const isActive = activeLesson?.id === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => handleSelectLesson({ ...sub, moduleId: mod.id })}
                            className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                              isActive
                                ? "bg-[#6C1D5F]/10 text-[#6C1D5F] font-bold"
                                : "text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            {sub.completed ? (
                              <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                            ) : (
                              <Circle
                                size={14}
                                className={isActive ? "text-[#6C1D5F] shrink-0" : "text-slate-300 shrink-0"}
                              />
                            )}
                            <span className="truncate">{sub.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}

        {/* Main Lesson Canvas */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-8">
          <div className="max-w-3xl mx-auto space-y-6 pb-12">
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
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#6C1D5F]">
                      {activeLesson.moduleTitle}
                    </span>
                    {activeLesson.completed && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 size={12} /> Completed
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                    {activeLesson.title}
                  </h2>
                  {activeLesson.description && (
                    <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                      {activeLesson.description}
                    </p>
                  )}
                </div>

                <ContentBlockRenderer blocks={activeLesson.contents} />

                {/* Lesson Footer Navigation & Completion Action */}
                <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                  <button
                    type="button"
                    disabled={!prevLesson}
                    onClick={() => prevLesson && handleSelectLesson(prevLesson)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:border-[#6C1D5F] hover:text-[#6C1D5F] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft size={14} /> Previous Lesson
                  </button>

                  <button
                    type="button"
                    disabled={markingComplete || activeLesson.completed}
                    onClick={handleMarkComplete}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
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

                  <button
                    type="button"
                    disabled={!nextLesson}
                    onClick={() => nextLesson && handleSelectLesson(nextLesson)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:border-[#6C1D5F] hover:text-[#6C1D5F] disabled:opacity-40 cursor-pointer"
                  >
                    Next Lesson <ChevronRight size={14} />
                  </button>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
