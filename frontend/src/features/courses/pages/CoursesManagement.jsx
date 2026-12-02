import { useState, useEffect, useCallback } from "react";
import { PlayCircle, Star, Search, Filter, Grid, List, X, BookOpen, Layers, Users } from "lucide-react";
import courseService from "@/features/courses/services/courseService";
import moduleService from "@/features/courses/services/moduleService";
import EmptyState from "@/shared/components/EmptyState";
import { DEFAULT_THUMBNAIL } from "@/features/courses/components/courseConstants";
import { formatModuleCount, formatRating } from "@/shared/utils/courseFormatters";
import { subscribeDataSync } from "@/shared/utils/dataSync";

export default function CoursesManagement() {
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [selectedModules, setSelectedModules] = useState([]);
  const [activeTab, setActiveTab] = useState("Overview");
  const [viewMode, setViewMode] = useState("grid");
  const [statusFilter, setStatusFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadCourses = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const data = await courseService.getAllCourses();
      if (data && Array.isArray(data)) {
        setCourses(
          data.map((c) => ({
            id: c.id,
            title: c.title,
            category: c.categoryName || "General",
            status: c.status || "Published",
            active: c.active !== false,
            featured: Boolean(c.featured),
            learners: c.learners ?? 0,
            modulesCount: c.modulesCount ?? 0,
            rating: c.rating ?? null,
            duration: c.duration || "—",
            bgImage: c.thumbnail || DEFAULT_THUMBNAIL,
            desc: c.description || "No course description provided.",
            curriculumText: c.curriculum || "",
          }))
        );
      } else {
        setCourses([]);
      }
    } catch {
      if (!silent) {
        setCourses([]);
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadCourses();
    return subscribeDataSync(["courses", "curriculum", "categories"], () => {
      loadCourses({ silent: true });
    });
  }, [loadCourses]);

  useEffect(() => {
    if (!selectedCourse) {
      setSelectedModules([]);
      return;
    }
    moduleService
      .getModulesByCourseId(selectedCourse.id)
      .then((mods) => setSelectedModules(mods || []))
      .catch(() => setSelectedModules([]));
  }, [selectedCourse]);

  const filteredCourses = courses.filter((c) => {
    const matchesSearch =
      c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.category.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "All" || c.status.toUpperCase() === statusFilter.toUpperCase();
    return matchesSearch && matchesStatus;
  });

  const featuredOrTopCourse =
    courses.find((c) => c.featured) ||
    [...courses].sort((a, b) => (b.learners || 0) - (a.learners || 0))[0] ||
    null;
  const totalLearners = courses.reduce((sum, c) => sum + (c.learners || 0), 0);
  const activeCoursesCount = courses.filter((c) => c.active && c.status.toUpperCase() === "PUBLISHED").length;
  const ratedCourses = courses.filter((c) => c.rating != null);
  const avgRatingLabel =
    ratedCourses.length > 0
      ? `${(ratedCourses.reduce((sum, c) => sum + Number(c.rating), 0) / ratedCourses.length).toFixed(1)}/5`
      : "Not rated";

  return (
    <div className="space-y-6 relative min-h-[80vh]">
      {/* Hero Header Area */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h2 className="text-[26px] font-bold text-primary tracking-tight">Course Management</h2>
          <p className="text-[13px] text-slate-500 max-w-[576px]">
            Organize and monitor your organization&apos;s persisted courses, enrollments, and curriculum coverage.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() =>
              setStatusFilter((s) =>
                s === "All" ? "PUBLISHED" : s === "PUBLISHED" ? "DRAFT" : s === "DRAFT" ? "ARCHIVED" : "All"
              )
            }
            className="bg-white text-slate-700 border border-slate-200 px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 text-[12px] font-semibold hover:bg-slate-50 transition-all cursor-pointer"
          >
            <Filter size={14} className="text-slate-400" />
            <span>Status: {statusFilter}</span>
          </button>
        </div>
      </div>

      {/* Bento Grid - Stats & Highlight */}
      <div className="grid grid-cols-12 gap-6 h-auto">
        <div className="col-span-12 lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 shadow-sm relative overflow-hidden flex flex-col justify-between min-h-[220px]">
          <div className="z-10">
            <div className="inline-flex items-center px-2.5 py-0.5 bg-purple-50 text-primary border border-primary/10 rounded-full text-[10px] font-bold mb-3 uppercase tracking-wider">
              {featuredOrTopCourse?.featured ? "Featured Course" : "Catalog Overview"}
            </div>
            <h3 className="text-[20px] font-extrabold text-slate-800 mb-1">
              {featuredOrTopCourse ? featuredOrTopCourse.title : "No courses created yet"}
            </h3>
            <p className="text-[13px] text-slate-500 max-w-[520px] leading-relaxed">
              {featuredOrTopCourse
                ? featuredOrTopCourse.desc
                : "Create and publish courses to track module structures and enrolled learners here."}
            </p>
          </div>
          <div className="flex items-center gap-6 z-10 pt-4">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Learners</p>
              <p className="text-[20px] font-black text-primary">{totalLearners.toLocaleString()}</p>
            </div>
            <div className="w-px h-8 bg-slate-200"></div>
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Courses</p>
              <p className="text-[20px] font-black text-primary">{courses.length}</p>
            </div>
          </div>
        </div>

        <div className="col-span-12 lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Published &amp; Active</p>
              <p className="text-[21px] font-bold text-slate-800">{activeCoursesCount}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-purple-50 flex items-center justify-center text-primary">
              <PlayCircle size={22} />
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Modules</p>
              <p className="text-[21px] font-bold text-slate-800">
                {courses.reduce((sum, c) => sum + (c.modulesCount || 0), 0)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
              <Layers size={20} />
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Avg. Rating</p>
              <p className="text-[21px] font-bold text-slate-800">{avgRatingLabel}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center text-amber-500">
              <Star size={20} className="text-amber-500" />
            </div>
          </div>
        </div>
      </div>

      {/* Tabbed Navigation */}
      <div className="border-b border-slate-200 flex items-center gap-6 overflow-x-auto hide-scrollbar">
        {["Overview", "Learners", "Curriculum"].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`px-2 py-3.5 text-[13px] font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === tab
                ? "text-primary border-primary font-bold"
                : "text-slate-500 border-transparent hover:text-primary"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Course Grid / List Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[16px] font-bold text-slate-800">
            {activeTab === "Overview" ? "Courses" : `Courses — ${activeTab}`}
          </h3>
          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5 shadow-sm">
            <button
              type="button"
              aria-label="Grid view"
              onClick={() => setViewMode("grid")}
              className={`p-1.5 rounded cursor-pointer ${viewMode === "grid" ? "bg-purple-50 text-primary" : "text-slate-400 hover:bg-slate-50"}`}
            >
              <Grid size={15} />
            </button>
            <button
              type="button"
              aria-label="List view"
              onClick={() => setViewMode("list")}
              className={`p-1.5 rounded cursor-pointer ${viewMode === "list" ? "bg-purple-50 text-primary" : "text-slate-400 hover:bg-slate-50"}`}
            >
              <List size={15} />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="relative max-w-[448px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
          <input
            type="text"
            aria-label="Search courses"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white border border-slate-200 rounded-lg py-2 pl-9 pr-4 text-[12px] text-slate-700 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            placeholder="Search courses..."
          />
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filteredCourses.length === 0 ? (
          <EmptyState
            size="sm"
            icon={BookOpen}
            title="No courses match your filters"
            description="Try clearing your search or status filter."
            primaryAction={{
              label: "Reset Filters",
              onClick: () => {
                setSearchQuery("");
                setStatusFilter("All");
              },
            }}
          />
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCourses.map((c) => (
              <div
                key={c.id}
                onClick={() => setSelectedCourse(c)}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm group cursor-pointer hover:border-primary/45 transition-all"
              >
                <div className="relative h-40">
                  <img className="w-full h-full object-cover" src={c.bgImage} alt={c.title} />
                  <div className="absolute top-3 right-3 px-2 py-0.5 bg-white/90 backdrop-blur rounded-full text-[9px] font-bold text-primary shadow-sm border border-slate-100">
                    {c.status}
                  </div>
                </div>
                <div className="p-4 space-y-3">
                  <div className="space-y-1">
                    <p className="text-[10px] text-[#84117C] font-bold uppercase tracking-wider">{c.category}</p>
                    <h4 className="text-[14px] font-bold text-slate-800 leading-snug group-hover:text-primary transition-colors">
                      {c.title}
                    </h4>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                    <span className="flex items-center gap-1 font-semibold text-slate-600">
                      <Layers size={12} /> {formatModuleCount(c.modulesCount)}
                    </span>
                    <span className="flex items-center gap-1 font-semibold text-slate-600">
                      <Users size={12} /> {c.learners} learners
                    </span>
                    <span className="font-bold text-slate-700 bg-slate-50 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                      {c.rating != null ? `${formatRating(c.rating)} ★` : "Not rated"}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="p-3">Course</th>
                    <th className="p-3">Category</th>
                    <th className="p-3 text-center">Modules</th>
                    <th className="p-3 text-center">Learners</th>
                    <th className="p-3 text-center">Rating</th>
                    <th className="p-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[12px]">
                  {filteredCourses.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedCourse(c)}
                      className="hover:bg-slate-50/70 cursor-pointer"
                    >
                      <td className="p-3 font-semibold text-slate-800">{c.title}</td>
                      <td className="p-3 text-slate-600">{c.category}</td>
                      <td className="p-3 text-center text-slate-600">{formatModuleCount(c.modulesCount)}</td>
                      <td className="p-3 text-center font-semibold text-slate-800">{c.learners}</td>
                      <td className="p-3 text-center font-semibold text-slate-600">
                        {c.rating != null ? `${formatRating(c.rating)} ★` : "Not rated"}
                      </td>
                      <td className="p-3 text-right">
                        <span className="px-2 py-0.5 rounded-full bg-purple-50 text-primary text-[10px] font-bold">
                          {c.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Side Slide-Over Drawer Detail */}
      {selectedCourse && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setSelectedCourse(null)}></div>
          <div className="relative w-full max-w-[448px] bg-white h-full shadow-2xl flex flex-col p-6 overflow-y-auto animate-slide-in">
            <button
              onClick={() => setSelectedCourse(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X size={20} />
            </button>

            <div className="space-y-6 pt-4">
              <div className="space-y-1">
                <span className="text-[10px] text-primary font-bold uppercase tracking-wider bg-purple-50 px-2 py-0.5 rounded">
                  {selectedCourse.category}
                </span>
                <h3 className="text-[18px] font-bold text-slate-900">{selectedCourse.title}</h3>
              </div>

              <img className="w-full h-44 object-cover rounded-xl shadow-inner border border-slate-100" src={selectedCourse.bgImage} alt={selectedCourse.title} />

              <div className="space-y-2">
                <h4 className="text-[12px] font-bold text-slate-800 uppercase tracking-widest">About Course</h4>
                <p className="text-[13px] text-slate-500 leading-relaxed">{selectedCourse.desc}</p>
              </div>

              <div className="space-y-3">
                <h4 className="text-[12px] font-bold text-slate-800 uppercase tracking-widest flex items-center gap-1.5">
                  <Layers size={14} />
                  <span>Curriculum Structure ({formatModuleCount(selectedModules.length)})</span>
                </h4>
                {selectedModules.length === 0 ? (
                  <p className="text-[12px] text-slate-400 italic">No modules added yet.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedModules.map((mod) => (
                      <div key={mod.id} className="flex justify-between items-center p-3 bg-slate-50 rounded-lg border border-slate-100">
                        <div className="flex items-center gap-2 text-[12px] text-slate-700 font-semibold">
                          <BookOpen size={12} className="text-slate-400" />
                          <span>{mod.title}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 flex items-center justify-between text-[12px] text-slate-500 border-t border-slate-100">
                <span className="font-semibold text-slate-700">
                  {selectedCourse.rating != null ? `Rating: ${formatRating(selectedCourse.rating)} ★` : "Not rated"}
                </span>
                <span className="font-bold text-primary bg-purple-50 px-2.5 py-1 rounded">
                  {selectedCourse.learners} Enrolled Learners
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
