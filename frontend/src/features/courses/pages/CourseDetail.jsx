import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Pencil,
  Layers,
  Clock,
  Users,
  Star,
  Globe,
  Award,
  BookOpen,
  ChevronDown,
  ChevronRight,
  CheckCircle,
  AlertCircle,
} from "lucide-react";
import AppLayout from "@/app/layouts/AppLayout";
import { useAuth } from "@/features/auth/context/AuthContext";
import { Button } from "@/shared/components/ui/button";
import { STATUS_BADGE, DIFF_BADGE, DEFAULT_THUMBNAIL } from "@/features/courses/components/courseConstants";
import courseService from "@/features/courses/services/courseService";
import moduleService from "@/features/courses/services/moduleService";
import subModuleService from "@/features/courses/services/subModuleService";
import { formatModuleCount, formatRating, formatUpdatedLabel } from "@/shared/utils/courseFormatters";
import { subscribeDataSync } from "@/shared/utils/dataSync";

import { ListItemsSkeleton, QueryErrorState } from "@/shared/components/ui/data-states";

export default function CourseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, refreshUser } = useAuth();
  const isTrainerView = location.pathname.startsWith("/trainer") || user?.role === "trainer";
  const canEditContent = isTrainerView ? Boolean(user?.canEditCourseContent) : true;
  const curriculumPath = isTrainerView ? `/trainer/courses/${id}/curriculum` : `/courses/${id}/curriculum`;
  const coursesListPath = isTrainerView ? "/trainer/courses" : "/courses";
  const [course, setCourse] = useState(null);

  useEffect(() => {
    refreshUser?.();
  }, [refreshUser]);
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedModules, setExpandedModules] = useState(new Set());

  const loadCourse = useCallback(async ({ silent = false } = {}) => {
    if (!id) return;
    if (!silent) {
      setLoading(true);
    }
    setError("");
    try {
      const [courseData, courseModules, allSubModules] = await Promise.all([
        courseService.getCourseById(id),
        moduleService.getModulesByCourseId(id).catch(() => []),
        subModuleService.getAllSubModules().catch(() => []),
      ]);

      setCourse(courseData || null);
      const sortedMods = [...(courseModules || [])]
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map((m) => ({
          ...m,
          subModules: (allSubModules || [])
            .filter((sm) => Number(sm.moduleId) === Number(m.id))
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        }));
      setModules(sortedMods);
      if (sortedMods.length > 0) {
        setExpandedModules((prev) => (prev.size > 0 ? prev : new Set([sortedMods[0].id])));
      }
    } catch (err) {
      console.error("Failed to load course details:", err);
      setError("Failed to load course details.");
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [id]);

  useEffect(() => {
    loadCourse();
    return subscribeDataSync(["courses", "curriculum", "categories"], () => {
      loadCourse({ silent: true });
    });
  }, [loadCourse]);

  const toggleModule = (modId) => {
    setExpandedModules((prev) => {
      const next = new Set(prev);
      next.has(modId) ? next.delete(modId) : next.add(modId);
      return next;
    });
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="max-w-[1200px] mx-auto py-8">
          <ListItemsSkeleton count={5} />
        </div>
      </AppLayout>
    );
  }

  if (error || !course) {
    return (
      <AppLayout>
        <div className="max-w-[1200px] mx-auto py-12">
          <QueryErrorState
            title={error ? "Unable to load course details" : "Course not found"}
            message={error || "The requested course could not be found."}
            onRetry={error ? loadCourse : undefined}
          />
        </div>
      </AppLayout>
    );
  }

  const statusKey = (course.status || "published").toLowerCase();
  const statusBadge = STATUS_BADGE[statusKey] ?? STATUS_BADGE.draft;
  const diffBadge = DIFF_BADGE[course.difficulty] ?? DIFF_BADGE.Intermediate;
  const updatedLabel = formatUpdatedLabel(course.updatedAt || course.createdAt);
  const totalSubModules = modules.reduce((acc, m) => acc + (m.subModules?.length || 0), 0);

  return (
    <AppLayout>
      <div className="max-w-[1200px] mx-auto space-y-6 pb-16 text-left">
        {/* Header bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate(coursesListPath)}
            className="flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-500 hover:text-[#6C1D5F] cursor-pointer bg-transparent border-none p-0"
          >
            <ArrowLeft size={14} /> {isTrainerView ? "Back to My Courses" : "Back to Courses"}
          </button>
          <div className="flex items-center gap-2.5">
            <Button
              variant="outline"
              onClick={() => navigate(curriculumPath)}
              className="gap-1.5 text-[12.5px] cursor-pointer"
            >
              <Layers size={14} /> {isTrainerView ? (canEditContent ? "Manage Content" : "View Curriculum (Read-Only)") : "Curriculum Builder"}
            </Button>
            {!isTrainerView && (
              <Button
                onClick={() => navigate(`/courses/${course.id}/edit`)}
                className="gap-1.5 text-[12.5px] bg-[#6C1D5F] hover:bg-[#521347] text-white cursor-pointer"
              >
                <Pencil size={14} /> Edit Course
              </Button>
            )}
          </div>
        </div>

        {/* Course Overview Card */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-3">
            <div className="h-56 md:h-auto bg-slate-100">
              <img
                src={course.thumbnail || DEFAULT_THUMBNAIL}
                alt={course.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="md:col-span-2 p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono text-slate-400 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                  ID: {course.id}
                </span>
                {course.courseCode && (
                  <span className="text-[11px] font-bold text-[#6C1D5F] bg-purple-50 px-2 py-0.5 rounded border border-purple-100">
                    {course.courseCode}
                  </span>
                )}
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${statusBadge.cls}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                  {statusBadge.label}
                </span>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${diffBadge}`}>
                  {course.difficulty || "Not set"}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${course.active !== false ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                  {course.active !== false ? "Active" : "Inactive"}
                </span>
                {course.featured && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                    <Star size={11} className="fill-amber-400 text-amber-400" /> Featured
                  </span>
                )}
                {course.sharedBatchCount > 1 && (
                  <span
                    title={`Shared across ${(course.sharedBatchNames || []).join(", ")}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
                  >
                    <AlertCircle size={11} /> Shared across {course.sharedBatchCount} batches
                  </span>
                )}
              </div>

              <div>
                <h1 className="text-[22px] font-bold text-slate-900 leading-snug">{course.title}</h1>
                <p className="text-[13px] text-slate-500 mt-1.5 leading-relaxed">
                  {course.description || "No description provided."}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-[12px]">
                <div className="flex items-center gap-2 text-slate-600">
                  <Layers size={14} className="text-slate-400" />
                  <span>{formatModuleCount(modules.length)} ({totalSubModules} lessons)</span>
                </div>
                <div className="flex items-center gap-2 text-slate-600">
                  <Users size={14} className="text-slate-400" />
                  <span>{course.learners ?? 0} learners</span>
                </div>
                <div className="flex items-center gap-2 text-slate-600">
                  <Clock size={14} className="text-slate-400" />
                  <span>{course.duration || "—"} · Updated {updatedLabel}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-600">
                  <Star size={14} className="text-amber-400" />
                  <span>{course.rating != null ? formatRating(course.rating) : "Not rated"}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-2 text-[12px] text-slate-500">
                <span className="flex items-center gap-1">
                  <BookOpen size={13} /> Category: <strong className="text-slate-700">{course.categoryName || "General"}</strong>
                </span>
                <span className="flex items-center gap-1">
                  <Globe size={13} /> Language: <strong className="text-slate-700">{course.language || "English"}</strong>
                </span>
                {course.hasCertificate && (
                  <span className="flex items-center gap-1 text-emerald-700 font-medium">
                    <Award size={13} /> Certificate Included
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Curriculum Modules */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-[15px] font-bold text-slate-800">
                Curriculum ({formatModuleCount(modules.length)})
              </h2>
              <button
                type="button"
                onClick={() => navigate(curriculumPath)}
                className="text-[12px] font-semibold text-[#6C1D5F] hover:underline cursor-pointer bg-transparent border-none p-0"
              >
                {isTrainerView
                  ? canEditContent
                    ? "Manage Content in Curriculum Builder"
                    : "View Full Curriculum"
                  : "Manage in Curriculum Builder"}
              </button>
            </div>

            {modules.length === 0 ? (
              <p className="text-[13px] text-slate-400 py-6 text-center">
                No modules have been added to this course yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {modules.map((mod, idx) => {
                  const isOpen = expandedModules.has(mod.id);
                  return (
                    <div key={mod.id} className="border border-slate-200 rounded-lg overflow-hidden">
                      <button
                        type="button"
                        onClick={() => toggleModule(mod.id)}
                        className="w-full flex items-center justify-between px-4 py-3 bg-slate-50/70 hover:bg-slate-50 text-left cursor-pointer border-none"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {isOpen ? <ChevronDown size={15} className="text-slate-400" /> : <ChevronRight size={15} className="text-slate-400" />}
                          <span className="text-[13px] font-bold text-slate-800 truncate">
                            {idx + 1}. {mod.title}
                          </span>
                        </div>
                        <span className="text-[11px] font-medium text-slate-400 shrink-0">
                          {mod.subModules?.length || 0} submodules
                        </span>
                      </button>
                      {isOpen && (
                        <div className="divide-y divide-slate-100 bg-white">
                          {mod.subModules?.length === 0 ? (
                            <div className="px-4 py-2.5 text-[12px] text-slate-400 italic">No submodules in this module.</div>
                          ) : (
                            mod.subModules.map((sm, smIdx) => (
                              <div key={sm.id} className="px-6 py-2.5 text-[12.5px] text-slate-700 flex items-center gap-2">
                                <span className="text-[11px] text-slate-400 font-mono">{smIdx + 1}.</span>
                                <span>{sm.title}</span>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Takeaways & Prerequisites */}
          <div className="space-y-5">
            {course.takeaways && course.takeaways.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h3 className="text-[14px] font-bold text-slate-800">Key Takeaways</h3>
                <ul className="space-y-2 text-[12.5px] text-slate-600">
                  {course.takeaways.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle size={14} className="text-emerald-600 mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <h3 className="text-[14px] font-bold text-slate-800">Prerequisites</h3>
              <p className="text-[12.5px] text-slate-500 leading-relaxed">
                {course.prerequisites || "No prerequisites specified."}
              </p>
            </div>

            {course.curriculum && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <h3 className="text-[14px] font-bold text-slate-800">Curriculum Summary</h3>
                <p className="text-[12.5px] text-slate-500 leading-relaxed whitespace-pre-line">
                  {course.curriculum}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
