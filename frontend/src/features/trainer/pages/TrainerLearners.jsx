import { useState, useCallback, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AppLayout from "@/app/layouts/AppLayout";
import {
  Users,
  CheckCircle2,
  TrendingUp,
  Search,
  Eye,
  ChevronRight,
  Mail,
  Phone,
  BookOpen,
  Layers,
} from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui/select";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/shared/components/ui/dialog";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import EmptyState from "@/shared/components/EmptyState";
import { useStudentsAllQuery, useBatchesQuery } from "@/shared/hooks/usePortalQueries";
import {
  StatsRowSkeleton,
  TableSkeleton,
  QueryErrorState,
  RefreshingPill,
} from "@/shared/components/ui/data-states";

export default function TrainerLearners() {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("q") || "";
  const batchFilter = searchParams.get("batch") || "all";
  const courseFilter = searchParams.get("course") || "all";
  const [viewLearner, setViewLearner] = useState(null);

  const updateFilters = useCallback(
    (updates, options = { replace: false }) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          Object.entries(updates).forEach(([key, value]) => {
            if (value == null || value === "" || value === "all") {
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

  const learnersQuery = useStudentsAllQuery();
  const batchesQuery = useBatchesQuery();

  const learners = useMemo(
    () => (Array.isArray(learnersQuery.data) ? learnersQuery.data : []),
    [learnersQuery.data]
  );
  const batches = useMemo(
    () => (Array.isArray(batchesQuery.data) ? batchesQuery.data : []),
    [batchesQuery.data]
  );

  const isInitialLoading =
    (learnersQuery.isPending && learnersQuery.data === undefined) ||
    (batchesQuery.isPending && batchesQuery.data === undefined);
  const isError =
    (learnersQuery.isError && learnersQuery.data === undefined) ||
    (batchesQuery.isError && batchesQuery.data === undefined);
  const isRefreshing =
    (learnersQuery.isFetching || batchesQuery.isFetching) && !isInitialLoading;

  const assignedCoursesOptions = useMemo(() => {
    const map = new Map();
    batches.forEach((b) => {
      (b.courses || []).forEach((c) => {
        if (c?.id != null && !map.has(String(c.id))) {
          map.set(String(c.id), { id: String(c.id), title: c.title || `Course ${c.id}` });
        }
      });
    });
    learners.forEach((l) => {
      (l.assignedCourses || []).forEach((c) => {
        if (c?.id != null && !map.has(String(c.id))) {
          map.set(String(c.id), { id: String(c.id), title: c.title || `Course ${c.id}` });
        }
      });
    });
    return Array.from(map.values()).sort((a, b) => a.title.localeCompare(b.title));
  }, [batches, learners]);

  const filteredLearners = useMemo(() => {
    const q = search.trim().toLowerCase();
    return learners.filter((learner) => {
      const matchesBatch =
        batchFilter === "all" || (learner.batches || []).some((b) => b.id === batchFilter);
      if (!matchesBatch) return false;
      const matchesCourse =
        courseFilter === "all" ||
        (learner.assignedCourses || []).some((c) => String(c.id) === String(courseFilter));
      if (!matchesCourse) return false;
      if (!q) return true;
      return (
        (learner.name || "").toLowerCase().includes(q) ||
        (learner.email || "").toLowerCase().includes(q) ||
        (learner.phoneNumber || "").toLowerCase().includes(q) ||
        (learner.id || "").toLowerCase().includes(q)
      );
    });
  }, [learners, search, batchFilter, courseFilter]);

  const stats = useMemo(() => {
    const total = filteredLearners.length;
    const active = filteredLearners.filter((l) => l.active).length;
    const avgProgress =
      total > 0
        ? Math.round(
            filteredLearners.reduce((sum, l) => sum + (Number(l.progress) || 0), 0) / total
          )
        : 0;
    return { total, active, avgProgress };
  }, [filteredLearners]);

  return (
    <AppLayout>
      <div className="space-y-6 pb-10 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
              <Link to="/trainer" className="hover:text-[#6C1D5F]">Trainer Portal</Link>
              <ChevronRight size={13} />
              <span className="text-slate-700 font-semibold">My Learners</span>
            </div>
            <h1 className="text-xl font-bold text-slate-900">Batch Learners &amp; Progress</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Monitor learners enrolled in your explicitly assigned batch-course teaching pairs and review their scoped progress.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <RefreshingPill refreshing={isRefreshing} />
            <Link
              to="/trainer/batches"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6C1D5F] hover:text-[#4A1E47] shrink-0"
            >
              <Layers size={14} /> View My Batches
            </Link>
          </div>
        </div>

        {isInitialLoading ? (
          <StatsRowSkeleton count={3} className="grid-cols-1 sm:grid-cols-3" />
        ) : !isError ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between shadow-xs min-w-0">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Assigned Learners</p>
                <p className="text-2xl font-black text-slate-900 mt-1">{stats.total}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-[#6C1D5F]/10 text-[#6C1D5F] flex items-center justify-center shrink-0">
                <Users size={18} />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between shadow-xs min-w-0">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Active Learners</p>
                <p className="text-2xl font-black text-emerald-700 mt-1">{stats.active}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 size={18} />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between shadow-xs min-w-0">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Avg Completion</p>
                <p className="text-2xl font-black text-indigo-700 mt-1">{stats.avgProgress}%</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <TrendingUp size={18} />
              </div>
            </div>
          </div>
        ) : null}

        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden min-w-0">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => updateFilters({ q: e.target.value }, { replace: true })}
                placeholder="Search learners by name, email, phone, or ID..."
                className="pl-9 h-9 text-xs bg-slate-50 border-slate-200"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Select value={batchFilter} onValueChange={(val) => updateFilters({ batch: val })}>
                <SelectTrigger className="w-full sm:w-52 h-9 text-xs bg-slate-50 border-slate-200 font-semibold">
                  <SelectValue placeholder="Filter by batch" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All My Batches ({batches.length})</SelectItem>
                  {batches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name || b.title || b.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={courseFilter} onValueChange={(val) => updateFilters({ course: val })}>
                <SelectTrigger className="w-full sm:w-52 h-9 text-xs bg-slate-50 border-slate-200 font-semibold">
                  <SelectValue placeholder="Filter by course" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All My Courses ({assignedCoursesOptions.length})</SelectItem>
                  {assignedCoursesOptions.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {(search || batchFilter !== "all" || courseFilter !== "all") && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => updateFilters({ q: null, batch: null, course: null })}
                  className="h-9 text-xs font-bold text-[#6C1D5F] border-slate-200 cursor-pointer"
                >
                  Clear Filters
                </Button>
              )}
            </div>
          </div>

          {isInitialLoading ? (
            <div className="p-4">
              <TableSkeleton rows={6} columns={6} />
            </div>
          ) : isError ? (
            <div className="p-6">
              <QueryErrorState
                title="Unable to load batch learners"
                message="We couldn't fetch learners for your assigned cohorts right now. Please try again."
                onRetry={() => {
                  learnersQuery.refetch();
                  batchesQuery.refetch();
                }}
              />
            </div>
          ) : batches.length === 0 ? (
            <div className="p-10">
              <EmptyState
                icon={Layers}
                title="No teaching assignments yet"
                description="Once an LMS administrator assigns you to teach one or more courses within a batch, enrolled learners matching those assignments will appear here."
              />
            </div>
          ) : filteredLearners.length === 0 ? (
            <div className="p-10">
              <EmptyState
                icon={Users}
                title="No learners match this view"
                description="Your assigned batch-course pairs currently have no matching learners for the selected search, batch, or course filter."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-3">Learner</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Assigned Batches</th>
                    <th className="px-4 py-3">Courses</th>
                    <th className="px-4 py-3">Overall Progress</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredLearners.map((learner) => {
                    const initials = (learner.name || "L")
                      .split(" ")
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((part) => part[0]?.toUpperCase())
                      .join("");
                    const progress = Math.min(100, Math.max(0, Number(learner.progress) || 0));
                    const courses = learner.assignedCourses || [];
                    return (
                      <tr key={learner.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3 align-top">
                          <div className="flex items-center gap-2.5 min-w-[170px]">
                            <div className="w-8 h-8 rounded-full bg-[#6C1D5F]/10 text-[#6C1D5F] font-bold text-[11px] flex items-center justify-center shrink-0">
                              {initials || "L"}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 [overflow-wrap:anywhere]">{learner.name}</p>
                              <p className="text-[11px] text-slate-400 font-mono">{learner.id}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top min-w-[180px]">
                          <p className="text-slate-700 font-medium [overflow-wrap:anywhere]">{learner.email}</p>
                          <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                            {learner.phoneNumber || "—"}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top min-w-[150px]">
                          <div className="flex flex-wrap gap-1">
                            {(learner.batches || []).map((b) => (
                              <span
                                key={b.id}
                                className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 [overflow-wrap:anywhere]"
                              >
                                {b.name}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top min-w-[170px]">
                          {courses.length === 0 ? (
                            <span className="text-slate-400">0 courses</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {courses.slice(0, 2).map((c) => (
                                <span
                                  key={c.id}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#6C1D5F]/10 text-[#6C1D5F] text-[10px] font-semibold [overflow-wrap:anywhere]"
                                >
                                  <BookOpen size={10} className="shrink-0" /> {c.title}
                                </span>
                              ))}
                              {courses.length > 2 && (
                                <span className="text-[10px] font-semibold text-slate-500">
                                  +{courses.length - 2} more
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top min-w-[140px]">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#6C1D5F] rounded-full transition-all"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                            <span className="font-bold text-slate-700 w-9 text-right">{progress}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top text-right">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => setViewLearner(learner)}
                            className="cursor-pointer text-[11px]"
                          >
                            <Eye size={12} className="mr-1" /> Progress
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Learner Progress Details Modal */}
      <Dialog open={Boolean(viewLearner)} onOpenChange={(open) => !open && setViewLearner(null)}>
        <DialogContent size="xl" className="p-0 gap-0">
          <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 shrink-0 bg-white">
            <DialogTitle className="text-base font-bold text-slate-900">Learner Progress Breakdown</DialogTitle>
            <DialogDescription className="text-xs text-slate-500 mt-1 [overflow-wrap:anywhere]">
              {viewLearner?.name} · {viewLearner?.id}
            </DialogDescription>
          </DialogHeader>

          {viewLearner && (
            <>
              <DialogBody className="px-6 py-5 space-y-5 bg-white">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl border border-slate-200 min-w-0">
                    <p className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                      <Mail size={11} /> Email
                    </p>
                    <p className="font-semibold text-slate-800 mt-1 [overflow-wrap:anywhere]">{viewLearner.email}</p>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 min-w-0">
                    <p className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                      <Phone size={11} /> Mobile
                    </p>
                    <p className="font-mono font-semibold text-slate-800 mt-1">
                      {viewLearner.phoneNumber || "—"}
                    </p>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">Enrolled Course Progress</span>
                    <span className="font-bold text-[#6C1D5F]">{viewLearner.progress || 0}% Overall</span>
                  </div>
                  {(viewLearner.assignedCourses || []).length === 0 ? (
                    <p className="text-xs text-slate-400">No active course enrolments yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {viewLearner.assignedCourses.map((course) => {
                        const pct = Math.min(100, Math.max(0, Number(course.progressPercent) || 0));
                        return (
                          <div key={course.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-800 [overflow-wrap:anywhere]">
                                {course.title}
                              </span>
                              <span className="text-[11px] font-bold text-slate-600 shrink-0">
                                {course.enrolmentStatus || "NOT_STARTED"} · {pct}%
                              </span>
                            </div>
                            <div className="h-2 bg-white rounded-full overflow-hidden border border-slate-200/70">
                              <div
                                className="h-full bg-[#6C1D5F] rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </DialogBody>

              <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 shrink-0">
                <Button
                  type="button"
                  onClick={() => setViewLearner(null)}
                  className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white cursor-pointer h-9 px-5 text-xs font-bold"
                >
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
