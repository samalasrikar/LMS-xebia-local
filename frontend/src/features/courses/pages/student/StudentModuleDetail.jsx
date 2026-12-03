import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Lock,
  Play,
  BookOpen,
} from "lucide-react";
import studentService from "@/features/student/services/studentService";

export default function StudentModuleDetail() {
  const { courseId, moduleId } = useParams();
  const navigate = useNavigate();
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setAccessDenied(false);
    studentService
      .getCourseWorkspace(courseId)
      .then((data) => {
        if (active) setWorkspace(data);
      })
      .catch((err) => {
        if (!active) return;
        if (err?.response?.status === 403) {
          setAccessDenied(true);
        } else {
          setWorkspace(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [courseId]);

  if (loading) {
    return (
      <div className="max-w-[960px] mx-auto py-16 flex justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#6C1D5F]" />
      </div>
    );
  }

  if (accessDenied) {
    return (
      <div className="max-w-[700px] mx-auto py-16 px-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
          <Lock size={22} />
        </div>
        <h2 className="text-xl font-bold text-slate-800">Access Restricted</h2>
        <p className="text-sm text-slate-500">
          You are not enrolled in this course. Contact your administrator if you need access.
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

  const modules = Array.isArray(workspace?.modules) ? workspace.modules : [];
  const currentModule = modules.find((m) => String(m.id) === String(moduleId));

  if (!workspace?.course || !currentModule) {
    return (
      <div className="max-w-[960px] mx-auto py-16 px-6 text-center space-y-4">
        <p className="text-slate-500">Module not found in this course.</p>
        <button
          onClick={() => navigate(`/student/courses/${courseId}`)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft size={16} /> Back to Course Overview
        </button>
      </div>
    );
  }

  const lessons = Array.isArray(currentModule.subModules) ? currentModule.subModules : [];
  const completedCount = lessons.filter((l) => l.completed).length;
  const pct = lessons.length > 0 ? Math.round((completedCount * 100) / lessons.length) : 0;
  const nextPendingLesson = lessons.find((l) => !l.completed) || lessons[0];

  return (
    <div className="max-w-[960px] w-full mx-auto px-4 sm:px-6 md:px-8 py-6 sm:py-8 space-y-6 animate-fadeIn">
      <button
        onClick={() => navigate(`/student/courses/${courseId}`)}
        className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-[#6C1D5F] cursor-pointer bg-transparent border-none"
      >
        <ArrowLeft size={14} /> {workspace.course.title}
      </button>

      <div className="bg-white border border-slate-200/80 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#6C1D5F]">
              Module Overview
            </span>
            <h1 className="text-2xl font-black text-slate-800">{currentModule.title}</h1>
            <p className="text-sm text-slate-500">
              {completedCount} of {lessons.length} lessons completed ({pct}%)
            </p>
          </div>
          {nextPendingLesson && (
            <button
              onClick={() =>
                navigate(`/student/courses/${courseId}/modules/${currentModule.id}/lessons/${nextPendingLesson.id}`)
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6C1D5F] text-white text-sm font-bold hover:bg-[#521347] cursor-pointer shrink-0"
            >
              Open Workspace <ArrowRight size={16} />
            </button>
          )}
        </div>

        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
          <div className="h-full bg-[#6C1D5F] rounded-full transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
          <BookOpen size={16} className="text-[#6C1D5F]" />
          <h2 className="text-base font-bold text-slate-800">Module Lessons</h2>
        </div>

        {lessons.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-400">
            No lessons published in this module yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {lessons.map((lesson, idx) => (
              <button
                key={lesson.id}
                onClick={() =>
                  navigate(`/student/courses/${courseId}/modules/${currentModule.id}/lessons/${lesson.id}`)
                }
                className="w-full flex items-center gap-4 px-6 py-4 text-left hover:bg-slate-50/70 transition-colors cursor-pointer bg-transparent border-none"
              >
                {lesson.completed ? (
                  <CheckCircle size={18} className="text-emerald-600 shrink-0" />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-[#6C1D5F] text-white flex items-center justify-center shrink-0">
                    <Play size={11} className="ml-0.5" fill="white" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-800 truncate">
                    {idx + 1}. {lesson.title}
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#6C1D5F]">
                  {lesson.completed ? "Completed" : "Open"}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
