import React, { useMemo, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Calendar,
  Clock,
  CheckCircle,
  AlertTriangle,
  ArrowRight,
  Filter,
  ArrowUpDown,
  Award,
  Send,
  Eye,
  XCircle,
  RotateCcw
} from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import { useAuth } from "@/features/auth/context/AuthContext";
import { Badge } from "@/shared/components/ui/badge";
import { Card, CardContent } from "@/shared/components/ui/card";
import {
  useAssignmentsQuery,
  useStudentAssignmentStatsQuery,
} from "@/shared/hooks/usePortalQueries";
import {
  StatsRowSkeleton,
  CardGridSkeleton,
  QueryErrorState,
  RefreshingPill,
} from "@/shared/components/ui/data-states";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";

export default function StudentAssignmentDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const rawStatus = searchParams.get("status") || "All";
  const filterStatus = [
    "All",
    "Pending",
    "Submitted",
    "Resubmitted",
    "Under Review",
    "Late Submitted",
    "Reviewed",
    "Rejected",
    "Needs Revision",
    "Overdue",
  ].includes(rawStatus)
    ? rawStatus
    : "All";
  const rawSort = searchParams.get("sort") || "Newest";
  const sortOrder = rawSort === "Oldest" ? "Oldest" : "Newest";

  const updateFilters = useCallback(
    (updates) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(updates).forEach(([key, value]) => {
          if (
            value == null ||
            value === "" ||
            (key === "status" && value === "All") ||
            (key === "sort" && value === "Newest")
          ) {
            next.delete(key);
          } else {
            next.set(key, String(value));
          }
        });
        return next;
      });
    },
    [setSearchParams]
  );

  const studentId = user?.userId || user?.id || "";

  const assignmentsQuery = useAssignmentsQuery(studentId);
  const statsQuery = useStudentAssignmentStatsQuery(studentId);

  const assignments = useMemo(
    () => (Array.isArray(assignmentsQuery.data) ? assignmentsQuery.data : []),
    [assignmentsQuery.data]
  );
  const stats = statsQuery.data ?? null;

  const isAssignmentsLoading = !studentId || (assignmentsQuery.isPending && assignmentsQuery.data === undefined);
  const isStatsLoading = !studentId || (statsQuery.isPending && stats === null);
  const isAssignmentsError = Boolean(studentId) && assignmentsQuery.isError && assignmentsQuery.data === undefined;
  const isRefreshing =
    (assignmentsQuery.isFetching || statsQuery.isFetching) && !isAssignmentsLoading;

  const filteredAssignments = useMemo(() => {
    let filtered = [...assignments];

    // FILTER
    if (filterStatus !== "All") {
      filtered = filtered.filter(
        a => a.displayStatus === filterStatus
      );
    }

    // SORT
    filtered.sort((a, b) => {
      const dateA = new Date(a.dueDate);
      const dateB = new Date(b.dueDate);

      if (sortOrder === "Newest") {
        return dateB - dateA;
      }

      return dateA - dateB;
    });

    return filtered;
  }, [assignments, filterStatus, sortOrder]);

  return (
    <div className="max-w-[1100px] w-full mx-auto space-y-6 animate-fadeIn">
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight">Assignment Dashboard</h1>
          <p className="text-[13px] text-slate-400 mt-1">Manage and track your coursework progress.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RefreshingPill refreshing={isRefreshing} />
          <Select value={filterStatus} onValueChange={(val) => updateFilters({ status: val })}>
            <SelectTrigger className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[12px] text-slate-600 h-9 font-bold w-36">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Statuses</SelectItem>
              <SelectItem value="Pending">Pending</SelectItem>
              <SelectItem value="Rejected">Rejected</SelectItem>
              <SelectItem value="Needs Revision">Needs Revision</SelectItem>
              <SelectItem value="Submitted">Submitted</SelectItem>
              <SelectItem value="Resubmitted">Resubmitted</SelectItem>
              <SelectItem value="Under Review">Under Review</SelectItem>
              <SelectItem value="Late Submitted">Late Submitted</SelectItem>
              <SelectItem value="Reviewed">Reviewed</SelectItem>
              <SelectItem value="Overdue">Overdue</SelectItem>
            </SelectContent>
          </Select>

          <Select value={sortOrder} onValueChange={(val) => updateFilters({ sort: val })}>
            <SelectTrigger className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[12px] text-slate-600 h-9 font-bold w-28">
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Newest">Newest</SelectItem>
              <SelectItem value="Oldest">Oldest</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* ── Stats Bento Grid ── */}
      {isStatsLoading ? (
        <StatsRowSkeleton
          count={6}
          className="grid-cols-2 md:grid-cols-3 lg:grid-cols-6"
          cardClassName="h-[100px]"
        />
      ) : !isAssignmentsError && stats ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {/* Pending */}
          <Card
            onClick={() => updateFilters({ status: filterStatus === "Pending" ? "All" : "Pending" })}
            className={`bg-white rounded-xl border-l-4 border-l-[#FF6200] border-y-slate-200 border-r-slate-200 shadow-sm flex flex-col justify-between h-[100px] hover:shadow-md transition-all cursor-pointer ${
              filterStatus === "Pending" ? "ring-2 ring-[#FF6200]/30" : ""
            }`}
          >
            <CardContent className="p-5 flex flex-col justify-between h-full w-full">
              <div className="flex justify-between items-start w-full">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Pending</span>
                <Clock size={16} className="text-[#FF6200]" />
              </div>
              <div className="text-[26px] font-black text-slate-900 leading-none">{stats.pending ?? 0}</div>
            </CardContent>
          </Card>
          {/* Rejected */}
          <Card
            onClick={() => updateFilters({ status: filterStatus === "Rejected" ? "All" : "Rejected" })}
            className={`bg-white rounded-xl border-l-4 border-l-rose-600 border-y-slate-200 border-r-slate-200 shadow-sm flex flex-col justify-between h-[100px] hover:shadow-md transition-all cursor-pointer ${
              filterStatus === "Rejected" ? "ring-2 ring-rose-600/30" : ""
            }`}
          >
            <CardContent className="p-5 flex flex-col justify-between h-full w-full">
              <div className="flex justify-between items-start w-full">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Rejected</span>
                <XCircle size={16} className="text-rose-600" />
              </div>
              <div className="text-[26px] font-black text-rose-700 leading-none">{stats.rejected ?? 0}</div>
            </CardContent>
          </Card>
          {/* Submitted */}
          <Card
            onClick={() => updateFilters({ status: filterStatus === "Submitted" ? "All" : "Submitted" })}
            className={`bg-white rounded-xl border-l-4 border-l-[#6C1D5F] border-y-slate-200 border-r-slate-200 shadow-sm flex flex-col justify-between h-[100px] hover:shadow-md transition-all cursor-pointer ${
              filterStatus === "Submitted" ? "ring-2 ring-[#6C1D5F]/30" : ""
            }`}
          >
            <CardContent className="p-5 flex flex-col justify-between h-full w-full">
              <div className="flex justify-between items-start w-full">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Submitted</span>
                <Send size={16} className="text-[#6C1D5F]" />
              </div>
              <div className="text-[26px] font-black text-slate-900 leading-none">{stats.submitted ?? 0}</div>
            </CardContent>
          </Card>
          {/* Reviewed */}
          <Card
            onClick={() => updateFilters({ status: filterStatus === "Reviewed" ? "All" : "Reviewed" })}
            className={`bg-white rounded-xl border-l-4 border-l-emerald-500 border-y-slate-200 border-r-slate-200 shadow-sm flex flex-col justify-between h-[100px] hover:shadow-md transition-all cursor-pointer ${
              filterStatus === "Reviewed" ? "ring-2 ring-emerald-500/30" : ""
            }`}
          >
            <CardContent className="p-5 flex flex-col justify-between h-full w-full">
              <div className="flex justify-between items-start w-full">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Reviewed</span>
                <CheckCircle size={16} className="text-emerald-500" />
              </div>
              <div className="text-[26px] font-black text-slate-900 leading-none">{stats.reviewed ?? 0}</div>
            </CardContent>
          </Card>
          {/* Overdue */}
          <Card
            onClick={() => updateFilters({ status: filterStatus === "Overdue" ? "All" : "Overdue" })}
            className={`bg-white rounded-xl border-l-4 border-l-rose-500 border-y-slate-200 border-r-slate-200 shadow-sm flex flex-col justify-between h-[100px] hover:shadow-md transition-all cursor-pointer ${
              filterStatus === "Overdue" ? "ring-2 ring-rose-500/30" : ""
            }`}
          >
            <CardContent className="p-5 flex flex-col justify-between h-full w-full">
              <div className="flex justify-between items-start w-full">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Overdue</span>
                <AlertTriangle size={16} className="text-rose-500" />
              </div>
              <div className="text-[26px] font-black text-slate-900 leading-none">{stats.overdue ?? 0}</div>
            </CardContent>
          </Card>
          {/* Late Submitted */}
          <Card
            onClick={() => updateFilters({ status: filterStatus === "Late Submitted" ? "All" : "Late Submitted" })}
            className={`bg-white rounded-xl border-l-4 border-l-amber-500 border-y-slate-200 border-r-slate-200 shadow-sm flex flex-col justify-between h-[100px] hover:shadow-md transition-all cursor-pointer ${
              filterStatus === "Late Submitted" ? "ring-2 ring-amber-500/30" : ""
            }`}
          >
            <CardContent className="p-5 flex flex-col justify-between h-full w-full">
              <div className="flex justify-between items-start w-full">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Late Submitted</span>
                <AlertTriangle size={16} className="text-amber-500" />
              </div>
              <div className="text-[26px] font-black text-slate-900 leading-none">{stats.lateSubmitted ?? 0}</div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* ── Assignments Card List ── */}
      {isAssignmentsLoading ? (
        <CardGridSkeleton count={6} className="grid-cols-1 md:grid-cols-2 lg:grid-cols-3" />
      ) : isAssignmentsError ? (
        <QueryErrorState
          title="Unable to load your assignments"
          message="We couldn't retrieve your assignments right now. Please try again."
          onRetry={() => {
            assignmentsQuery.refetch();
            statsQuery.refetch();
          }}
        />
      ) : filteredAssignments.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-2">
          <p className="text-sm font-bold text-slate-700">
            {filterStatus === "All"
              ? "No assignments assigned yet"
              : `No ${filterStatus.toLowerCase()} assignments found`}
          </p>
          <p className="text-xs text-slate-400">
            {filterStatus === "All"
              ? "Assignments published by your trainers for your courses will appear here."
              : "Adjust the status filter to view other coursework."}
          </p>
          {filterStatus !== "All" && (
            <button
              type="button"
              onClick={() => updateFilters({ status: "All" })}
              className="mt-2 inline-flex items-center px-3 py-1.5 rounded-lg bg-[#6C1D5F]/10 text-[#6C1D5F] text-xs font-bold hover:bg-[#6C1D5F]/20 cursor-pointer"
            >
              Show All Assignments
            </button>
          )}
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredAssignments.map((a) => {
          let accentBorder = "border-l-slate-200";
          let badgeStyle = "bg-slate-100 text-slate-600 border-slate-200";
          let showScore = false;

          if (a.displayStatus === "Overdue") {
            accentBorder = "border-l-rose-500 hover:border-rose-500";
            badgeStyle = "bg-rose-50 text-rose-700 border-rose-200";
          } else if (a.displayStatus === "Rejected") {
            accentBorder = "border-l-rose-600 hover:border-rose-600";
            badgeStyle = "bg-rose-100 text-rose-800 border-rose-200";
          } else if (a.displayStatus === "Pending") {
            accentBorder = "border-l-[#FF6200] hover:border-[#6C1D5F]";
            badgeStyle = "bg-orange-50 text-orange-700 border-orange-100";
          } else if (a.displayStatus === "Needs Revision") {
            accentBorder = "border-l-rose-500 hover:border-rose-500";
            badgeStyle = "bg-rose-50 text-rose-700 border-rose-200";
          } else if (a.displayStatus === "Resubmitted") {
            accentBorder = "border-l-indigo-500 hover:border-indigo-500";
            badgeStyle = "bg-indigo-50 text-indigo-700 border-indigo-200";
          } else if (a.displayStatus === "Under Review") {
            accentBorder = "border-l-sky-500 hover:border-sky-500";
            badgeStyle = "bg-sky-50 text-sky-700 border-sky-200";
          } else if (a.displayStatus === "Submitted" || a.displayStatus === "Late Submitted") {
            accentBorder = "border-l-[#6C1D5F] hover:border-[#6C1D5F]";
            badgeStyle = "bg-[#6C1D5F]/10 text-[#6C1D5F] border-[#6C1D5F]/20";
          } else if (a.displayStatus === "Reviewed") {
            accentBorder = "border-l-emerald-500 hover:border-emerald-500";
            badgeStyle = "bg-emerald-50 text-emerald-700 border-emerald-100";
            showScore = true;
          }

          const isRejected = a.displayStatus === "Rejected";
          const rejectionFeedback = a.rejectionReason || a.feedback;
          const reviewTimeLabel = a.evaluatedAt || a.evaluatedDate;

          return (
            <Card
              key={a.id}
              className={`bg-white rounded-2xl shadow-sm border border-slate-200 border-l-4 ${accentBorder} flex flex-col overflow-hidden hover:shadow-md transition-all duration-300 group`}
            >
              <CardContent className="p-5 flex-1 flex flex-col gap-4 w-full">
                <div className="flex justify-between items-start w-full">
                  <Badge className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider border hover:bg-transparent ${badgeStyle}`}>
                    {a.displayStatus}
                  </Badge>
                  <span className={`text-[11px] font-semibold flex items-center gap-1 ${a.displayStatus === "Overdue" ? "text-rose-500" : "text-slate-400"}`}>
                    <Calendar size={12} />
                    {a.dueDate}
                  </span>
                </div>
                <div>
                  <h3 className="text-[14px] font-bold text-slate-800 group-hover:text-[#6C1D5F] transition-colors leading-snug">
                    {a.title}
                  </h3>
                  <p className="text-[12px] text-slate-400 mt-1">{a.course}</p>
                </div>

                {isRejected && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                        Rejection Feedback
                      </span>
                      {reviewTimeLabel && (
                        <span className="text-[10px] text-rose-500">{reviewTimeLabel}</span>
                      )}
                    </div>
                    <p className="text-[11.5px] text-rose-900 line-clamp-2">
                      {rejectionFeedback || "Open assignment details to view trainer feedback."}
                    </p>
                  </div>
                )}

                <div className="mt-auto pt-4 border-t border-slate-100 flex justify-between items-center w-full gap-2">
                  <div className="flex flex-col">
                    <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">
                      {showScore ? "Score" : "Max Marks"}
                    </span>
                    <span className={`text-[12.5px] font-bold ${showScore ? "text-emerald-600" : "text-slate-700"}`}>
                      {showScore ? `${a.score} / ${a.maxMarks}` : a.maxMarks}
                    </span>
                  </div>

                  {a.displayStatus === "Pending" || a.displayStatus === "Overdue" ? (
                    <Button
                      onClick={() => navigate(`/student/assignments/${a.id}`)}
                      className="h-8 px-3.5 bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-[12px] font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      Start Draft
                    </Button>
                  ) : isRejected || a.displayStatus === "Needs Revision" ? (
                    a.canResubmit !== false ? (
                      <Button
                        onClick={() => navigate(`/student/assignments/${a.id}`)}
                        className="h-8 px-3.5 bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw size={12} /> Resubmit Assignment
                      </Button>
                    ) : (
                      <Button
                        onClick={() => navigate(`/student/assignments/${a.id}/result`)}
                        variant="outline"
                        className="h-8 px-3.5 bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 text-[12px] font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        Feedback
                      </Button>
                    )
                  ) : a.displayStatus === "Reviewed" ? (
                    <Button
                      onClick={() => navigate(`/student/assignments/${a.id}/result`)}
                      variant="outline"
                      className="h-8 px-3.5 bg-white border border-[#6C1D5F] text-[#6C1D5F] hover:bg-[#6C1D5F]/5 text-[12px] font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      Feedback
                    </Button>
                  ) : (
                    <Button
                      onClick={() => navigate(`/student/assignments/${a.id}`)}
                      variant="outline"
                      className="h-8 px-3.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[12px] font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      View Details
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      )}
    </div>
  );
}
