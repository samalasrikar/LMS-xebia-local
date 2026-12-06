import React, { useMemo, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { HelpCircle, Clock, Percent, Play, Eye, BookOpen, Star } from "lucide-react";
import { useAuth } from "@/features/auth/context/AuthContext";
import { useQuizzesQuery, useStudentQuizStatsQuery } from "@/shared/hooks/usePortalQueries";
import { CardGridSkeleton, QueryErrorState, RefreshingPill, StatsRowSkeleton } from "@/shared/components/ui/data-states";
import { Skeleton } from "@/shared/components/ui/skeleton";

export default function StudentQuizDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const studentId = user?.userId || user?.id || "";

  const quizzesQuery = useQuizzesQuery(studentId);
  const statsQuery = useStudentQuizStatsQuery(studentId);
  const quizzes = useMemo(() => quizzesQuery.data ?? [], [quizzesQuery.data]);
  const stats = statsQuery.data;
  const isInitialLoading = (quizzesQuery.isPending && quizzesQuery.data === undefined) || !studentId;
  const isStatsLoading = statsQuery.isPending && stats === undefined;
  const isRefreshing = (quizzesQuery.isFetching || statsQuery.isFetching) && !isInitialLoading;
  const hasFatalError = quizzesQuery.isError && quizzesQuery.data === undefined;
  const rawStatus = searchParams.get("status") || "All";
  const statusFilter = ["All", "Pending", "Completed"].includes(rawStatus) ? rawStatus : "All";

  const setStatusFilter = useCallback(
    (nextStatus) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (!nextStatus || nextStatus === "All") next.delete("status");
        else next.set("status", nextStatus);
        return next;
      });
    },
    [setSearchParams]
  );

  const filteredQuizzes = useMemo(() => {
    if (statusFilter === "Completed") {
      return quizzes.filter((q) => q.attemptStatus === "Completed");
    }
    if (statusFilter === "Pending") {
      return quizzes.filter((q) => q.attemptStatus !== "Completed");
    }
    return quizzes;
  }, [quizzes, statusFilter]);

  return (
    <div className="p-4 md:p-7 xl:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
              <HelpCircle className="text-[#6C1D5F]" size={26} />
              Student Assessment Quizzes
            </h1>
            <RefreshingPill refreshing={isRefreshing} />
          </div>
          <p className="text-xs text-slate-400 mt-1">Review assigned assessments, complete tests, and view feedback</p>
        </div>
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg self-start sm:self-auto">
          {["All", "Pending", "Completed"].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                statusFilter === tab ? "bg-white text-[#6C1D5F] shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Stats Section */}
      {isInitialLoading || isStatsLoading ? (
        <StatsRowSkeleton count={4} className="grid grid-cols-2 lg:grid-cols-4 gap-4" />
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => setStatusFilter("All")}
            className={`text-left bg-white p-5 rounded-xl border shadow-sm flex flex-col gap-1 cursor-pointer transition-all hover:shadow-md ${
              statusFilter === "All" ? "border-[#6C1D5F]/40" : "border-slate-100"
            }`}
          >
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Assigned Quizzes</span>
            <div className="text-2xl font-black text-slate-800 mt-0.5">
              {stats?.assigned ?? quizzes.length}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === "Completed" ? "All" : "Completed")}
            className={`text-left bg-white p-5 rounded-xl border shadow-sm flex flex-col gap-1 cursor-pointer transition-all hover:shadow-md ${
              statusFilter === "Completed" ? "border-emerald-400 ring-1 ring-emerald-200" : "border-slate-100"
            }`}
          >
            <span className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider">Completed</span>
            <div className="text-2xl font-black text-emerald-700 mt-0.5">
              {stats?.completed ?? quizzes.filter((q) => q.attemptStatus === "Completed").length}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === "Pending" ? "All" : "Pending")}
            className={`text-left bg-white p-5 rounded-xl border shadow-sm flex flex-col gap-1 cursor-pointer transition-all hover:shadow-md ${
              statusFilter === "Pending" ? "border-indigo-400 ring-1 ring-indigo-200" : "border-slate-100"
            }`}
          >
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Pending Attempts</span>
            <div className="text-2xl font-black text-slate-800 mt-0.5">
              {stats?.pending ?? quizzes.filter((q) => q.attemptStatus !== "Completed").length}
            </div>
          </button>
          <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm flex flex-col gap-1">
            <span className="text-[10px] text-[#6C1D5F] font-bold uppercase tracking-wider">Average Score</span>
            <div className="text-2xl font-black text-[#6C1D5F] mt-0.5 flex items-center gap-1">
              {stats ? `${stats.averageScore ?? 0}%` : <Skeleton className="h-7 w-12" />}
              <Star size={16} className="fill-[#6C1D5F]" />
            </div>
          </div>
        </div>
      )}

      {/* Quizzes List Cards */}
      {isInitialLoading ? (
        <CardGridSkeleton count={3} />
      ) : hasFatalError ? (
        <QueryErrorState
          title="Unable to load quizzes"
          message="We couldn't fetch your assigned assessments. Please check your connection and retry."
          onRetry={() => {
            quizzesQuery.refetch();
            statsQuery.refetch();
          }}
        />
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 pt-2">
        {filteredQuizzes.map((quiz) => {
          const isCompleted = quiz.attemptStatus === "Completed";
          const attempt = quiz;

          return (
            <div
              key={quiz.id}
              className={`bg-white border rounded-2xl p-5 shadow-sm transition-all hover:shadow-md flex flex-col relative overflow-hidden ${
                isCompleted ? "border-emerald-100" : "border-slate-100"
              }`}
            >
              {/* Top Row: Course badge & Status badge */}
              <div className="flex justify-between items-start mb-3">
                <span className="text-[10px] bg-[#ffd7f5] text-[#653660] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  {quiz.course}
                </span>
                <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  isCompleted ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700"
                }`}>
                  {isCompleted ? "Completed" : "Assigned"}
                </span>
              </div>

              {/* Title & Description */}
              <div className="flex-1 space-y-2">
                <h3 className="text-[14px] font-black text-slate-800 tracking-tight leading-snug">{quiz.name}</h3>
                {quiz.description && <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">{quiz.description}</p>}
              </div>

              {/* Metadata */}
              <div className="grid grid-cols-3 gap-2 py-4 text-[10px] font-bold text-slate-500 border-t border-slate-50 mt-4">
                <div className="flex items-center gap-1">
                  <BookOpen size={12} className="text-slate-400" />
                  <span>{quiz.questionsCount} Questions</span>
                </div>
                <div className="flex items-center gap-1">
                  <Clock size={12} className="text-slate-400" />
                  <span>{quiz.duration} mins</span>
                </div>
                <div className="flex items-center gap-1">
                  <Percent size={12} className="text-slate-400" />
                  <span>Pass: {quiz.passingMarks}</span>
                </div>
              </div>

              {/* Action buttons */}
              <div className="border-t border-slate-50 pt-4 flex gap-2">
                {isCompleted ? (
                  <>
                    {/* View Attempt score */}
                    <div className="flex-1 flex flex-col">
                      <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Score Achieved</span>
                      <span className="text-xs font-bold text-slate-800">{attempt.score} / {quiz.questionsCount} ({attempt.percentage}%)</span>
                    </div>
                    <button
                      onClick={() => navigate(`/student/quizzes/${quiz.id}/result`)}
                      type="button"
                      className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <Eye size={14} /> Review
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => navigate(`/student/quizzes/${quiz.id}/play`)}
                    type="button"
                    className="w-full py-2 bg-[#6C1D5F] hover:bg-[#4A1E47] text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1 cursor-pointer shadow-sm"
                  >
                    <Play size={14} className="fill-white" /> Start Assessment
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {filteredQuizzes.length === 0 && (
          <div className="col-span-full text-center py-16 space-y-4">
            <div className="w-14 h-14 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-slate-400">
              <HelpCircle size={24} />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-700">
                {quizzes.length === 0 ? "No Quizzes Assigned" : `No ${statusFilter.toLowerCase()} quizzes found`}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {quizzes.length === 0
                  ? "Your trainer has not published any quizzes for your enrolled courses yet."
                  : "Switch status tabs to inspect your other assigned quizzes."}
              </p>
              {statusFilter !== "All" && (
                <button
                  type="button"
                  onClick={() => setStatusFilter("All")}
                  className="mt-3 px-3 py-1.5 rounded-lg bg-[#6C1D5F]/10 text-[#6C1D5F] text-xs font-bold hover:bg-[#6C1D5F]/20 cursor-pointer"
                >
                  Show All Quizzes
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
