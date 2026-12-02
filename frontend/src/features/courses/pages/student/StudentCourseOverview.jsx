import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  ChevronUp,
  Play,
  Lock,
  CheckCircle,
  Clock,
  BookOpen,
  User,
  Layers,
  Globe,
  Download,
  MessageSquare,
  PlayCircle,
} from "lucide-react";
import courseService from "@/features/courses/services/courseService";
import moduleService from "@/features/courses/services/moduleService";
import subModuleService from "@/features/courses/services/subModuleService";
import { formatModuleCount } from "@/shared/utils/courseFormatters";

export default function StudentCourseOverview() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const [expandedModules, setExpandedModules] = useState([]);
  const [course, setCourse] = useState(null);
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCourse = async () => {
      try {
        const [data, mods, allSubModules] = await Promise.all([
          courseService.getCourseById(courseId),
          moduleService.getModulesByCourseId(courseId).catch(() => []),
          subModuleService.getAllSubModules().catch(() => []),
        ]);
        const sortedMods = [...(mods || [])]
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
          .map((m) => ({
            ...m,
            subModules: (allSubModules || [])
              .filter((sm) => Number(sm.moduleId) === Number(m.id))
              .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
          }));
        setCourse(data);
        setModules(sortedMods);
        if (sortedMods.length > 0) {
          setExpandedModules([sortedMods[0].id]);
        }
      } catch (err) {
        console.error("Failed to load course details:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchCourse();
  }, [courseId]);

  const toggleModule = (id) => {
    setExpandedModules((prev) => 
      prev.includes(id) ? prev.filter((mId) => mId !== id) : [...prev, id]
    );
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case "completed":
        return <CheckCircle size={20} className="text-emerald-500" />;
      case "in_progress":
        return (
          <div className="w-5 h-5 rounded-full border-2 border-[#6C1D5F] flex items-center justify-center">
            <div className="w-2 h-2 rounded-full bg-[#6C1D5F]" />
          </div>
        );
      case "locked":
      default:
        return <Lock size={18} className="text-slate-300" />;
    }
  };

  const getLessonIcon = (status) => {
    switch (status) {
      case "completed":
        return <CheckCircle size={16} className="text-emerald-500" />;
      case "in_progress":
        return (
          <div className="w-5 h-5 rounded-full bg-[#6C1D5F] flex items-center justify-center">
            <Play size={10} className="text-white ml-0.5" fill="white" />
          </div>
        );
      case "locked":
      default:
        return <Lock size={14} className="text-slate-300" />;
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1100px] w-full mx-auto px-6 md:px-8 py-16 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#6C1D5F]" />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="max-w-[1100px] w-full mx-auto px-6 md:px-8 py-16 text-center text-slate-500">
        Course not found.
      </div>
    );
  }

  const totalLessons = modules.reduce((sum, m) => sum + (m.subModules?.length || 0), 0);
  const bannerGradient = "from-[#4A1E47] via-[#6C1D5F] to-[#84117C]";

  return (
    <div className="max-w-[1100px] w-full mx-auto px-4 sm:px-6 md:px-8 py-6 sm:py-8 space-y-8 animate-fadeIn">
      {/* ── Hero Banner ─────────────────────────────────────────── */}
      <div className={`relative rounded-2xl overflow-hidden min-h-[200px] sm:h-[240px] bg-gradient-to-r ${bannerGradient}`}>
        {/* Decorative overlay pattern */}
        <div className="absolute inset-0 opacity-10 pointer-events-none">
          <div className="absolute -right-20 -top-20 w-80 h-80 rounded-full border-[40px] border-white" />
          <div className="absolute right-40 bottom-10 w-40 h-40 rounded-full border-[20px] border-white" />
        </div>
        
        <div className="relative z-10 h-full flex flex-col justify-between p-5 sm:p-8 text-white gap-4">
          <div className="flex justify-between items-start">
            <div className="flex flex-wrap gap-2">
              <span className="bg-white/20 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase border border-white/20 shadow-sm">
                {course.categoryName || "General"}
              </span>
              <span className="bg-black/20 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase border border-white/10 flex items-center gap-1.5 shadow-sm">
                <Globe size={12} /> {course.language || "English"}
              </span>
            </div>
          </div>
          <div className="max-w-2xl space-y-3">
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight leading-tight drop-shadow-sm">
              {course.title}
            </h1>
            <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-[12.5px] sm:text-[13px] font-medium text-white/90">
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

      {/* ── Main Content Grid ──────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Overview + Curriculum */}
        <div className="lg:col-span-2 space-y-6">
          {/* Course Overview Card */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 space-y-5">
            <h2 className="text-[18px] font-bold text-slate-800">Course Overview</h2>
            <p className="text-[13.5px] text-slate-500 leading-relaxed">{course.description || "No overview provided."}</p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-3 border-t border-slate-100">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Difficulty</span>
                <p className="text-[13px] font-bold text-slate-800 mt-1">{course.difficulty || "Not set"}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Language</span>
                <p className="text-[13px] font-bold text-slate-800 mt-1">{course.language || "English"}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Duration</span>
                <p className="text-[13px] font-bold text-slate-800 mt-1">{course.duration || "N/A"}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Lessons</span>
                <p className="text-[13px] font-bold text-slate-800 mt-1">{totalLessons} Total</p>
              </div>
            </div>
          </div>

          {/* Course Curriculum */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-black text-slate-800">Course Curriculum</h2>
                <p className="text-[12.5px] text-slate-400 mt-0.5">
                  {formatModuleCount(modules.length)} · {totalLessons} lessons
                </p>
              </div>
              <button 
                onClick={() => setExpandedModules(modules.map(m => m.id))}
                className="text-[12px] font-bold text-slate-500 hover:text-slate-700 flex items-center gap-1 cursor-pointer bg-transparent border-none outline-none"
              >
                Expand All
                <ChevronDown size={14} />
              </button>
            </div>

            {/* Module Accordion */}
            <div className="space-y-3">
              {modules.length === 0 ? (
                <div className="bg-white border border-slate-200/80 rounded-2xl p-6 text-center text-[13px] text-slate-400">
                  No modules published in this course yet.
                </div>
              ) : modules.map((mod, modIdx) => {
                const isExpanded = expandedModules.includes(mod.id);
                return (
                  <div
                    key={mod.id}
                    className="rounded-2xl border overflow-hidden transition-all duration-200 bg-white border-slate-200/80"
                  >
                    {/* Module Header */}
                    <button
                      onClick={() => toggleModule(mod.id)}
                      className="w-full flex items-center gap-3 p-4 text-left cursor-pointer bg-transparent border-none outline-none transition-colors hover:bg-slate-50/50"
                    >
                      <BookOpen size={18} className="text-[#6C1D5F] shrink-0" />
                      <div className="flex-1 min-w-0">
                        <h3 className="text-[14px] font-bold text-slate-800">
                          {mod.title || `Module ${modIdx + 1}`}
                        </h3>
                        <p className="text-[11px] text-slate-400 font-medium mt-0.5 uppercase tracking-wider">
                          {mod.subModules?.length || 0} LESSONS
                        </p>
                      </div>

                      {isExpanded ? (
                        <ChevronUp size={18} className="text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown size={18} className="text-slate-400 shrink-0" />
                      )}
                    </button>

                    {/* Expanded Lessons */}
                    {isExpanded && mod.subModules && mod.subModules.length > 0 && (
                      <div className="border-t border-slate-100 bg-slate-50/30">
                        {mod.subModules.map((lesson, idx) => (
                          <button
                            key={lesson.id || idx}
                            onClick={() =>
                              navigate(`/student/courses/${courseId}/modules/${mod.id}/lessons/${lesson.id}`)
                            }
                            className="w-full flex items-center gap-3 px-6 py-3.5 text-left border-b border-slate-50 last:border-0 transition-colors bg-transparent border-none outline-none hover:bg-slate-50 cursor-pointer"
                          >
                            <div className="w-5 h-5 rounded-full bg-[#6C1D5F] flex items-center justify-center shrink-0">
                              <Play size={10} className="text-white ml-0.5" fill="white" />
                            </div>
                            <span className="flex-1 text-[13px] font-medium text-slate-700">
                              {lesson.title}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

        </div>

        {/* Right Column: Course Info Card */}
        <div className="space-y-5">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-4">
            <h3 className="text-[15px] font-bold text-slate-800">Course Summary</h3>

            <div className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="text-slate-500 font-medium">Total Modules</span>
                <span className="font-bold text-[#6C1D5F]">{modules.length}</span>
              </div>
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="text-slate-500 font-medium">Total Lessons</span>
                <span className="font-bold text-slate-700">{totalLessons}</span>
              </div>
            </div>

            {modules.length > 0 && modules[0]?.subModules?.length > 0 && (
              <button
                onClick={() => {
                  const mod = modules[0];
                  const lessonId = mod.subModules[0].id;
                  navigate(`/student/courses/${courseId}/modules/${mod.id}/lessons/${lessonId}`);
                }}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#6C1D5F] text-white text-[13px] font-bold hover:bg-[#521347] transition-all cursor-pointer border-none outline-none shadow-sm shadow-[#6C1D5F]/15"
              >
                Start Learning
                <PlayCircle size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
