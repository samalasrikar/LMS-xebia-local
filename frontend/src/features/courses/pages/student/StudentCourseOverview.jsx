import React, { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  Play,
  CheckCircle,
  Clock,
  BookOpen,
  Layers,
  Globe,
  PlayCircle,
  Lock,
  ArrowLeft,
  User,
} from "lucide-react";
import studentService from "@/features/student/services/studentService";
import StatusBadge from "@/features/assessments/assignments/components/shared/StatusBadge";
import { useAuth } from "@/features/auth/context/AuthContext";
import { formatModuleCount } from "@/shared/utils/courseFormatters";
import { useAuthScope, useAssignmentsQuery } from "@/shared/hooks/usePortalQueries";
import { ListItemsSkeleton, QueryErrorState } from "@/shared/components/ui/data-states";

export default function StudentCourseOverview() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const scope = useAuthScope();
  const studentId = user?.userId || user?.id || "";
  const [expandedModules, setExpandedModules] = useState([]);

  const workspaceQuery = useQuery({
    queryKey: ["lms", scope, "student-course-workspace", courseId],
    queryFn: ({ signal }) => studentService.getCourseWorkspace(courseId, { signal }),
    enabled: Boolean(courseId),
    retry: (count, err) => (err?.response?.status === 403 ? false : count < 1),
  });

  const assignmentsQuery = useAssignmentsQuery(studentId);

  const workspace = workspaceQuery.data ?? null;
  const accessDenied = workspaceQuery.error?.response?.status === 403;
  const loading = workspaceQuery.isPending && workspace === null;
  const isError = workspaceQuery.isError && !accessDenied && workspace === null;

  useEffect(() => {
    const mods = Array.isArray(workspace?.modules) ? workspace.modules : [];
    if (mods.length > 0 && expandedModules.length === 0) {
      setExpandedModules([mods[0].id]);
    }
  }, [workspace, expandedModules.length]);

  const courseAssignments = useMemo(() => {
    const allAssignments = Array.isArray(assignmentsQuery.data) ? assignmentsQuery.data : [];
    const courseTitleLower = String(workspace?.course?.title || "").trim().toLowerCase();
    return allAssignments.filter(
      (a) =>
        String(a.courseId) === String(courseId) ||
        (courseTitleLower && String(a.course || "").trim().toLowerCase() === courseTitleLower)
    );
  }, [assignmentsQuery.data, workspace, courseId]);

  const toggleModule = (id) => {
    setExpandedModules((prev) =>
      prev.includes(id) ? prev.filter((mId) => mId !== id) : [...prev, id]
    );
  };

  if (loading) {
    return (
      <div className="max-w-[1100px] w-full mx-auto py-8 space-y-6">
        <ListItemsSkeleton count={5} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="max-w-[1100px] w-full mx-auto py-8">
        <QueryErrorState
          title="Unable to load course overview"
          message="We couldn't fetch this course's curriculum right now. Please try again."
          onRetry={() => workspaceQuery.refetch()}
        />
      </div>
    );
  }

  if (accessDenied) {
    return (
      <div className="max-w-[700px] w-full mx-auto py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
          <Lock size={22} />
        </div>
        <h2 className="text-xl font-bold text-slate-800">Access Restricted</h2>
        <p className="text-sm text-slate-500">
          You are not currently enrolled in this course. Contact your administrator if you need access.
        </p>
        <button
          onClick={() => navigate("/student/courses")}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#6C1D5F] text-white text-sm font-semibold hover:bg-[#521347] cursor-pointer"
        >
          <ArrowLeft size={16} /> Back to My Courses
        </button>
      </div>
    );
  }

  if (!workspace?.course) {
    return (
      <div className="max-w-[1100px] w-full mx-auto py-16 text-center text-slate-500">
        Course not found.
      </div>
    );
  }

  const course = workspace.course;
  const modules = Array.isArray(workspace.modules) ? workspace.modules : [];
  const totalLessons = course.totalLessons ?? modules.reduce((sum, m) => sum + (m.subModules?.length || 0), 0);
  const completedLessons = course.completedLessons ?? 0;
  const progressPct = Math.round(course.progressPercent ?? 0);

  return (
    <div className="max-w-[1100px] w-full mx-auto space-y-8 animate-fadeIn">
      <div className="relative rounded-2xl overflow-hidden min-h-[200px] sm:h-[240px] bg-gradient-to-r from-[#4A1E47] via-[#6C1D5F] to-[#84117C]">
        <div className="relative z-10 h-full flex flex-col justify-between p-5 sm:p-8 text-white gap-4">
          <div className="flex flex-wrap gap-2">
            <span className="bg-white/20 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase border border-white/20">
              {course.categoryName || "General"}
            </span>
            <span className="bg-black/20 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase border border-white/10 flex items-center gap-1.5">
              <Globe size={12} /> English
            </span>
          </div>
          <div className="max-w-2xl space-y-3">
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight leading-tight">
              {course.title}
            </h1>
            <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-[13px] font-medium text-white/90">
              <span className="flex items-center gap-2">
                <Clock size={16} className="text-white/70" />
                {course.duration || "Self Paced"}
              </span>
              <span className="flex items-center gap-2">
                <Layers size={16} className="text-white/70" />
                {formatModuleCount(modules.length)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 space-y-5">
            <h2 className="text-[18px] font-bold text-slate-800">Course Overview</h2>
            <p className="text-[13.5px] text-slate-500 leading-relaxed">
              {course.description || "No overview provided."}
            </p>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 pt-3 border-t border-slate-100">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Difficulty</span>
                <p className="text-[13px] font-bold text-slate-800 mt-1">{course.difficulty || "Not set"}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Source</span>
                <p className="text-[13px] font-bold text-slate-800 mt-1">{course.source || "Enrolled"}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Duration</span>
                <p className="text-[13px] font-bold text-slate-800 mt-1">{course.duration || "N/A"}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Lessons</span>
                <p className="text-[13px] font-bold text-slate-800 mt-1">{completedLessons} / {totalLessons} Completed</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Trainer</span>
                <p
                  className={`text-[13px] font-bold mt-1 flex items-center gap-1.5 [overflow-wrap:anywhere] ${
                    course.trainerConflict
                      ? "text-amber-700"
                      : course.trainerName
                      ? "text-slate-800"
                      : "text-slate-400"
                  }`}
                >
                  <User size={13} className="shrink-0 text-[#6C1D5F]" />
                  <span>
                    {course.trainerConflict
                      ? "Pending Review"
                      : course.trainerName || "Not Assigned"}
                  </span>
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-black text-slate-800">Course Curriculum</h2>
                <p className="text-[12.5px] text-slate-400 mt-0.5">
                  {formatModuleCount(modules.length)} · {totalLessons} lessons
                </p>
              </div>
              {modules.length > 0 && (
                <button
                  onClick={() => setExpandedModules(modules.map((m) => m.id))}
                  className="text-[12px] font-bold text-slate-500 hover:text-slate-700 flex items-center gap-1 cursor-pointer bg-transparent border-none outline-none"
                >
                  Expand All
                  <ChevronDown size={14} />
                </button>
              )}
            </div>

            <div className="space-y-3">
              {modules.length === 0 ? (
                <div className="bg-white border border-slate-200/80 rounded-2xl p-6 text-center text-[13px] text-slate-400">
                  No modules published in this course yet.
                </div>
              ) : (
                modules.map((mod, modIdx) => {
                  const isExpanded = expandedModules.includes(mod.id);
                  const lessons = mod.subModules || [];
                  return (
                    <div
                      key={mod.id}
                      className="rounded-2xl border overflow-hidden transition-all duration-200 bg-white border-slate-200/80"
                    >
                      <button
                        onClick={() => toggleModule(mod.id)}
                        className="w-full flex items-center gap-3 p-4 text-left cursor-pointer bg-transparent border-none outline-none hover:bg-slate-50/50"
                      >
                        <BookOpen size={18} className="text-[#6C1D5F] shrink-0" />
                        <div className="flex-1 min-w-0">
                          <h3 className="text-[14px] font-bold text-slate-800">
                            {mod.title || `Module ${modIdx + 1}`}
                          </h3>
                          <p className="text-[11px] text-slate-400 font-medium mt-0.5 uppercase tracking-wider">
                            {lessons.length} LESSONS
                          </p>
                        </div>
                        {isExpanded ? (
                          <ChevronUp size={18} className="text-slate-400 shrink-0" />
                        ) : (
                          <ChevronDown size={18} className="text-slate-400 shrink-0" />
                        )}
                      </button>

                      {isExpanded && lessons.length > 0 && (
                        <div className="border-t border-slate-100 bg-slate-50/30">
                          {lessons.map((lesson) => (
                            <button
                              key={lesson.id}
                              onClick={() =>
                                navigate(`/student/courses/${courseId}/modules/${mod.id}/lessons/${lesson.id}`)
                              }
                              className="w-full flex items-center gap-3 px-6 py-3.5 text-left border-b border-slate-50 last:border-0 transition-colors bg-transparent border-none outline-none hover:bg-slate-50 cursor-pointer"
                            >
                              {lesson.completed ? (
                                <CheckCircle size={18} className="text-emerald-600 shrink-0" />
                              ) : (
                                <div className="w-5 h-5 rounded-full bg-[#6C1D5F] flex items-center justify-center shrink-0">
                                  <Play size={10} className="text-white ml-0.5" fill="white" />
                                </div>
                              )}
                              <span className="flex-1 text-[13px] font-medium text-slate-700">
                                {lesson.title}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="space-y-5">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-4">
            <h3 className="text-[15px] font-bold text-slate-800">Course Progress</h3>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="text-slate-500 font-medium">Completion</span>
                <span className="font-bold text-[#6C1D5F]">{progressPct}%</span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-[#6C1D5F] rounded-full transition-all" style={{ width: `${progressPct}%` }} />
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="text-slate-500 font-medium">Total Modules</span>
                <span className="font-bold text-slate-700">{modules.length}</span>
              </div>
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="text-slate-500 font-medium">Lessons Completed</span>
                <span className="font-bold text-slate-700">{completedLessons} / {totalLessons}</span>
              </div>
            </div>

            {totalLessons > 0 && (
              <button
                onClick={() => navigate(`/student/courses/${courseId}/learn`)}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#6C1D5F] text-white text-[13px] font-bold hover:bg-[#521347] transition-all cursor-pointer border-none outline-none shadow-sm shadow-[#6C1D5F]/15"
              >
                {completedLessons > 0 ? "Continue Learning" : "Start Learning"}
                <PlayCircle size={16} />
              </button>
            )}
          </div>

          {courseAssignments.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-bold text-slate-800">Course Assignments</h3>
                <span className="text-[11px] font-bold text-slate-400">{courseAssignments.length}</span>
              </div>
              <div className="space-y-2.5">
                {courseAssignments.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() =>
                      navigate(
                        a.displayStatus === "Reviewed"
                          ? `/student/assignments/${a.id}/result`
                          : `/student/assignments/${a.id}`
                      )
                    }
                    className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-[#6C1D5F]/40 bg-slate-50/40 hover:bg-white transition-all space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 truncate">{a.title}</span>
                      <StatusBadge status={a.displayStatus || "Pending"} />
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Due: {a.dueDate || "No limit"}
                      {a.displayStatus === "Reviewed" && a.score != null ? ` · Score: ${a.score}/${a.maxMarks}` : ""}
                    </p>
                    {a.displayStatus === "Rejected" && (a.rejectionReason || a.feedback) && (
                      <p className="text-[11px] text-rose-700 bg-rose-50 px-2.5 py-1.5 rounded-lg border border-rose-200 line-clamp-2">
                        {a.rejectionReason || a.feedback}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
