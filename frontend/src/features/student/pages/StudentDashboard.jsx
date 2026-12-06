import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  BookOpen,
  ClipboardList,
  HelpCircle,
  CalendarDays,
  ArrowRight,
  Play,
  CheckCircle2,
  TrendingUp,
  Layers,
  Clock,
  User,
} from "lucide-react";
import { useAuth } from "@/features/auth/context/AuthContext";
import api from "@/shared/services/api";
import EmptyState from "@/shared/components/EmptyState";
import { ProtectedImage } from "@/features/courses/components/curriculum/ProtectedMedia";
import { publishDataSync } from "@/shared/utils/dataSync";
import { resolveNotificationRoute } from "@/shared/utils/notificationRouting";
import { useStudentDashboardQuery, useNotificationsFeed } from "@/shared/hooks/usePortalQueries";
import { Skeleton } from "@/shared/components/ui/skeleton";
import {
  StatsRowSkeleton,
  CardGridSkeleton,
  ListItemsSkeleton,
  QueryErrorState,
  RefreshingPill,
} from "@/shared/components/ui/data-states";

export default function StudentDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const studentId = user?.userId || user?.id;

  const dashboardQuery = useStudentDashboardQuery({ enabled: Boolean(studentId) });
  const notifsQuery = useNotificationsFeed({ size: 5 });

  const dashboard = dashboardQuery.data ?? null;
  const activities = useMemo(() => {
    const raw = notifsQuery.data?.items;
    return Array.isArray(raw) ? raw : [];
  }, [notifsQuery.data]);

  const isDashboardLoading = !studentId || (dashboardQuery.isPending && dashboard === null);
  const isDashboardError = Boolean(studentId) && dashboardQuery.isError && dashboard === null;
  const isNotifsLoading = notifsQuery.isPending && notifsQuery.data === undefined;
  const isRefreshing =
    (dashboardQuery.isFetching || notifsQuery.isFetching) && !isDashboardLoading;

  const studentName = dashboard?.student?.name || user?.name || "Learner";
  const batchSummary = dashboard?.student?.batchSummary || "Unassigned";
  const batches = Array.isArray(dashboard?.batches) ? dashboard.batches : [];
  const summary = dashboard?.summary || {
    enrolledCoursesCount: 0,
    inProgressCount: 0,
    completedCoursesCount: 0,
    pendingAssignmentsCount: 0,
    availableQuizzesCount: 0,
    upcomingEventsCount: 0,
    overallProgressPercent: 0,
  };
  const courses = Array.isArray(dashboard?.courses) ? dashboard.courses : [];
  const continueCourse = dashboard?.continueLearning || null;

  return (
    <div className="space-y-6 animate-fadeIn pb-8">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#6C1D5F] via-[#84117C] to-[#01AC9F] p-6 sm:p-8 text-white shadow-md">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-[640px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-white/20 backdrop-blur-md px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                Student Learning Portal
              </span>
              {isDashboardLoading ? (
                <Skeleton className="h-5 w-28 rounded-full bg-white/25" />
              ) : batches.length > 0 ? (
                batches.map((b) => (
                  <span
                    key={b.id}
                    className="inline-flex items-center gap-1 bg-white/15 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                  >
                    <Layers size={11} /> {b.name || b.id}
                  </span>
                ))
              ) : !isDashboardError ? (
                <span className="bg-white/15 px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                  Batch: {batchSummary}
                </span>
              ) : null}
              <RefreshingPill refreshing={isRefreshing} className="bg-white/15 border-white/25 text-white" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome back, {studentName}
            </h1>
            <p className="text-xs sm:text-[13.5px] text-white/85 leading-relaxed">
              Resume your enrolled courses, track lesson completion progress, and complete scheduled assessments.
            </p>
          </div>

          {isDashboardLoading ? (
            <Skeleton className="h-28 w-full sm:w-72 rounded-xl bg-white/20 shrink-0" />
          ) : continueCourse ? (
            <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-xl p-4 min-w-[260px] max-w-sm space-y-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/80">
                Continue Learning
              </span>
              <h3 className="text-sm font-bold text-white line-clamp-1">{continueCourse.title}</h3>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-white/90 font-semibold">
                  <span>
                    {continueCourse.completedLessons}/{continueCourse.totalLessons} lessons
                  </span>
                  <span>{continueCourse.progressPercent}%</span>
                </div>
                <div className="w-full h-1.5 bg-white/25 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-white rounded-full transition-all"
                    style={{ width: `${continueCourse.progressPercent}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/student/courses/${continueCourse.courseId}/learn`)}
                className="w-full py-2 px-3 rounded-lg bg-white text-[#6C1D5F] hover:bg-slate-50 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Play size={13} className="fill-current" />
                {continueCourse.progressPercent > 0 ? "Resume Course" : "Start Course"}
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* KPI Metrics */}
      {isDashboardLoading ? (
        <StatsRowSkeleton count={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" />
      ) : isDashboardError ? (
        <QueryErrorState
          title="Unable to load dashboard summary"
          message="We couldn't retrieve your courses and learning statistics right now. Please try again."
          onRetry={() => dashboardQuery.refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div
            onClick={() => navigate("/student/courses")}
            className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs hover:shadow transition-all cursor-pointer flex items-center justify-between"
          >
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Enrolled Courses</p>
              <p className="text-2xl font-black text-slate-900 mt-1">
                {summary.enrolledCoursesCount}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {summary.completedCoursesCount} completed · {summary.inProgressCount} active
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#6C1D5F]/10 text-[#6C1D5F] flex items-center justify-center">
              <BookOpen size={18} />
            </div>
          </div>

          <div
            onClick={() => navigate("/student/progress")}
            className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs hover:shadow transition-all cursor-pointer flex items-center justify-between"
          >
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Overall Progress</p>
              <p className="text-2xl font-black text-emerald-700 mt-1">
                {summary.overallProgressPercent}%
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Across assigned courses</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <TrendingUp size={18} />
            </div>
          </div>

          <div
            onClick={() => navigate("/student/assignments?status=Pending")}
            className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs hover:shadow transition-all cursor-pointer flex items-center justify-between"
          >
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Pending Assignments</p>
              <p className="text-2xl font-black text-amber-700 mt-1">
                {summary.pendingAssignmentsCount}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Awaiting your submission</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <ClipboardList size={18} />
            </div>
          </div>

          <div
            onClick={() => navigate("/student/quizzes?status=Pending")}
            className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs hover:shadow transition-all cursor-pointer flex items-center justify-between"
          >
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Available Quizzes</p>
              <p className="text-2xl font-black text-indigo-700 mt-1">
                {summary.availableQuizzesCount}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {summary.upcomingEventsCount} upcoming events
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <HelpCircle size={18} />
            </div>
          </div>
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Enrolled Courses */}
        <div className="xl:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
              My Enrolled Courses
            </h2>
            <button
              type="button"
              onClick={() => navigate("/student/courses")}
              className="text-xs font-bold text-[#6C1D5F] hover:underline flex items-center gap-1 cursor-pointer"
            >
              View All Courses <ArrowRight size={13} />
            </button>
          </div>

          {isDashboardLoading ? (
            <CardGridSkeleton count={4} className="grid-cols-1 md:grid-cols-2" hasMedia />
          ) : isDashboardError ? (
            <QueryErrorState
              compact
              title="Courses unavailable"
              message="Retry loading your dashboard to view enrolled courses."
              onRetry={() => dashboardQuery.refetch()}
            />
          ) : courses.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8">
              <EmptyState
                icon={BookOpen}
                title="No courses assigned yet"
                description="You do not have active course enrolments yet. Please contact your Administrator."
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {courses.slice(0, 4).map((course) => {
                const isCompleted = course.status === "COMPLETED";
                return (
                  <div
                    key={course.courseId}
                    onClick={() => navigate(`/student/courses/${course.courseId}/learn`)}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs hover:shadow-md hover:border-[#6C1D5F]/40 transition-all cursor-pointer flex flex-col"
                  >
                    <div className="h-32 bg-slate-100 relative overflow-hidden">
                      {course.thumbnail ? (
                        <ProtectedImage
                          src={course.thumbnail}
                          alt={course.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#6C1D5F]/15 to-[#01AC9F]/15">
                          <BookOpen size={28} className="text-[#6C1D5F]" />
                        </div>
                      )}
                      <span
                        className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          isCompleted
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : course.status === "IN_PROGRESS"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-white/90 text-slate-700 border-slate-200"
                        }`}
                      >
                        {isCompleted ? "Completed" : course.status === "IN_PROGRESS" ? "In Progress" : "Not Started"}
                      </span>
                    </div>
                    <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#6C1D5F]">
                          {course.categoryName || "Course"}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 mt-0.5 line-clamp-1">
                          {course.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1 truncate">
                          <User size={11} className={course.trainerConflict ? "text-amber-600 shrink-0" : "text-[#6C1D5F] shrink-0"} />
                          <span className={course.trainerConflict ? "text-amber-700 font-semibold truncate" : "truncate"}>
                            {course.trainerConflict
                              ? "Trainer: Pending Review"
                              : course.trainerName
                              ? `Trainer: ${course.trainerName}`
                              : "Trainer: Not Assigned"}
                          </span>
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                          <span>
                            {course.completedLessons}/{course.totalLessons} lessons
                          </span>
                          <span className="text-slate-800">{course.progressPercent}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isCompleted ? "bg-emerald-600" : "bg-[#6C1D5F]"
                            }`}
                            style={{ width: `${course.progressPercent}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Upcoming Activity & Quick Links */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
              Recent Notifications
            </h2>
            <button
              type="button"
              onClick={() => navigate("/student/notifications")}
              className="text-xs font-bold text-[#6C1D5F] hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl shadow-xs divide-y divide-slate-100">
            {isNotifsLoading ? (
              <div className="p-4">
                <ListItemsSkeleton count={3} />
              </div>
            ) : notifsQuery.isError && activities.length === 0 ? (
              <div className="p-4">
                <QueryErrorState
                  compact
                  title="Unable to load notifications"
                  onRetry={() => notifsQuery.refetch()}
                />
              </div>
            ) : activities.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No recent notifications yet.
              </div>
            ) : (
              activities.slice(0, 5).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={async () => {
                    try {
                      if (!item.read) {
                        await api.put(`/notifications/${item.id}/read`);
                        publishDataSync(["notifications"]);
                      }
                    } catch {
                      // continue navigation
                    }
                    const route = resolveNotificationRoute(item, "student");
                    navigate(route || "/student/notifications");
                  }}
                  className="w-full text-left p-3.5 space-y-1 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 truncate">{item.title}</span>
                    {!item.read && (
                      <span className="w-2 h-2 rounded-full bg-[#6C1D5F] shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 line-clamp-2">{item.description}</p>
                </button>
              ))
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 shadow-xs">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Quick Navigation
            </h3>
            <button
              type="button"
              onClick={() => navigate("/student/events")}
              className="w-full p-2.5 rounded-lg border border-slate-200 hover:border-[#6C1D5F] flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <CalendarDays size={14} className="text-[#6C1D5F]" /> Browse Events{isDashboardLoading || isDashboardError ? "" : ` (${summary.upcomingEventsCount})`}
              </span>
              <ArrowRight size={13} />
            </button>
            <button
              type="button"
              onClick={() => navigate("/student/progress")}
              className="w-full p-2.5 rounded-lg border border-slate-200 hover:border-[#6C1D5F] flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-600" /> View My Progress
              </span>
              <ArrowRight size={13} />
            </button>
            <button
              type="button"
              onClick={() => navigate("/student/profile?tab=security")}
              className="w-full p-2.5 rounded-lg border border-slate-200 hover:border-[#6C1D5F] flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Clock size={14} className="text-slate-500" /> Security &amp; Password
              </span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
