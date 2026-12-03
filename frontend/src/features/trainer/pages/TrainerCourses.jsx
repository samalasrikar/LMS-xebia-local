import { useState, useEffect, useMemo } from "react";
import { BookOpen, Layers, Users, ChevronDown, ChevronRight, FileText, Shield } from "lucide-react";
import AppLayout from "@/app/layouts/AppLayout";
import { useAuth } from "@/features/auth/context/AuthContext";
import courseService from "@/features/courses/services/courseService";
import batchService from "@/features/batches/services/batchService";
import api from "@/shared/services/api";
import EmptyState from "@/shared/components/EmptyState";

export default function TrainerCourses() {
  const { user } = useAuth();
  const canEditContent = Boolean(user?.canEditCourseContent);
  const [courses, setCourses] = useState([]);
  const [batches, setBatches] = useState([]);
  const [modulesByCourse, setModulesByCourse] = useState({});
  const [expandedCourseId, setExpandedCourseId] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      courseService.getAllCourses().catch(() => []),
      batchService.getBatches().catch(() => []),
    ])
      .then(([coursesData, batchesData]) => {
        if (!active) return;
        setCourses(Array.isArray(coursesData) ? coursesData : []);
        setBatches(Array.isArray(batchesData) ? batchesData : []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const batchesByCourseId = useMemo(() => {
    const map = new Map();
    batches.forEach((batch) => {
      const ids = Array.isArray(batch.courseIds) ? batch.courseIds : [];
      ids.forEach((cid) => {
        if (!map.has(cid)) map.set(cid, []);
        map.get(cid).push(batch);
      });
    });
    return map;
  }, [batches]);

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

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-xs text-slate-400 font-semibold">
            Loading assigned courses...
          </div>
        ) : courses.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10">
            <EmptyState
              icon={BookOpen}
              title="No courses assigned yet"
              description="Courses appear here once an Administrator explicitly assigns you to teach a course within a training batch."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {courses.map((course) => {
              const linkedBatches = batchesByCourseId.get(course.id) || [];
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
                        <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                          {course.categoryName || "Course"}
                        </span>
                        <h3 className="text-base font-bold text-slate-900 mt-1.5 [overflow-wrap:anywhere]">{course.title}</h3>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                        {course.status || "Published"}
                      </span>
                    </div>

                    {course.description && (
                      <p className="text-xs text-slate-500 line-clamp-2">{course.description}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] font-semibold text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <FileText size={13} className="text-[#6C1D5F]" />
                        {course.modulesCount ?? course.totalModules ?? 0} {(course.modulesCount ?? course.totalModules ?? 0) === 1 ? "Module" : "Modules"}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Users size={13} className="text-[#6C1D5F]" />
                        {course.learners ?? course.totalLearners ?? 0} {(course.learners ?? course.totalLearners ?? 0) === 1 ? "Learner" : "Learners"}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Layers size={13} className="text-[#6C1D5F]" />
                        {linkedBatches.length} {linkedBatches.length === 1 ? "Batch" : "Batches"}
                      </span>
                    </div>

                    {linkedBatches.length > 0 && (
                      <div className="pt-1 space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Teaching in Batches
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {linkedBatches.map((b) => (
                            <span
                              key={b.id}
                              className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100 text-[10px] font-semibold [overflow-wrap:anywhere]"
                            >
                              {b.name || b.id}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-2.5">
                    <button
                      type="button"
                      onClick={() => toggleExpand(course.id)}
                      className="w-full flex items-center justify-between text-xs font-bold text-[#6C1D5F] hover:text-[#4A1E47] cursor-pointer"
                    >
                      <span>{isExpanded ? "Hide Module Breakdown" : "View Module Breakdown"}</span>
                      {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </button>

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
