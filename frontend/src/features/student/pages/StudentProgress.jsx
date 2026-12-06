import React, { useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, CheckCircle2, Play, TrendingUp, Award, X } from "lucide-react";
import studentService from "@/features/student/services/studentService";
import StatusBadge from "@/features/assessments/assignments/components/shared/StatusBadge";
import { useAuth } from "@/features/auth/context/AuthContext";
import { queryKeys } from "@/shared/lib/queryClient";
import { useAuthScope, useAssignmentsQuery } from "@/shared/hooks/usePortalQueries";
import {
  StatsRowSkeleton,
  ListItemsSkeleton,
  QueryErrorState,
  RefreshingPill,
} from "@/shared/components/ui/data-states";
import EmptyState from "@/shared/components/EmptyState";

export default function StudentProgress() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const scope = useAuthScope();
  const studentId = user?.userId || user?.id || "";
  const courseFilterParam = searchParams.get("courseId") || "";

  const progressQuery = useQuery({
    queryKey: queryKeys.studentProgress(scope),
    queryFn: ({ signal }) => studentService.getStudentProgress({ signal }),
  });

  const gradesQuery = useQuery({
    queryKey: queryKeys.studentGrades(scope, { page: 0, size: 50 }),
    queryFn: ({ signal }) => studentService.getGradesPaginated({ page: 0, size: 50 }, { signal }),
  });

  const assignmentsQuery = useAssignmentsQuery(studentId);

  const courses = useMemo(
    () => (Array.isArray(progressQuery.data) ? progressQuery.data : []),
    [progressQuery.data]
  );

  const grades = useMemo(() => {
    const res = gradesQuery.data;
    return Array.isArray(res?.data) ? res.data : res?.data?.content || [];
  }, [gradesQuery.data]);

  const assignments = useMemo(
    () => (Array.isArray(assignmentsQuery.data) ? assignmentsQuery.data : []),
    [assignmentsQuery.data]
  );

  const loading = progressQuery.isPending && progressQuery.data === undefined;
  const isError = progressQuery.isError && progressQuery.data === undefined;
  const isRefreshing =
    (progressQuery.isFetching || gradesQuery.isFetching || assignmentsQuery.isFetching) && !loading;

  const visibleCourses = useMemo(() => {
    if (!courseFilterParam) return courses;
    return courses.filter((c) => String(c.courseId) === String(courseFilterParam));
  }, [courses, courseFilterParam]);

  const totalCourses = courses.length;
  const completedCourses = courses.filter((c) => c.status === "COMPLETED").length;
  const totalLessons = courses.reduce((sum, c) => sum + (c.totalLessons || 0), 0);
  const completedLessons = courses.reduce((sum, c) => sum + (c.completedLessons || 0), 0);
  const avgProgress =
    totalCourses > 0
      ? Math.round(courses.reduce((sum, c) => sum + (c.progressPercent || 0), 0) / totalCourses)
      : 0;

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">My Learning Progress</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live completion metrics calculated from your persisted lesson completions across enrolled courses.
          </p>
        </div>
        <RefreshingPill refreshing={isRefreshing} />
      </div>

      {/* KPI Cards */}
      {loading ? (
        <StatsRowSkeleton count={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" />
      ) : !isError ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase">Enrolled Courses</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{totalCourses}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#6C1D5F]/10 text-[#6C1D5F] flex items-center justify-center">
              <BookOpen size={18} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase">Courses Completed</p>
              <p className="text-2xl font-black text-emerald-700 mt-1">{completedCourses}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 size={18} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase">Lessons Completed</p>
              <p className="text-2xl font-black text-indigo-700 mt-1">
                {`${completedLessons}/${totalLessons}`}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <TrendingUp size={18} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase">Average Progress</p>
              <p className="text-2xl font-black text-[#6C1D5F] mt-1">{`${avgProgress}%`}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#6C1D5F]/10 text-[#6C1D5F] flex items-center justify-center">
              <Award size={18} />
            </div>
          </div>
        </div>
      ) : null}

      {/* Course Progress Breakdown */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-800">Course Completion Breakdown</h2>
          {courseFilterParam && (
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#6C1D5F] hover:underline cursor-pointer"
            >
              <X size={13} /> Show All Courses
            </button>
          )}
        </div>
        {loading ? (
          <div className="p-5">
            <ListItemsSkeleton count={4} />
          </div>
        ) : isError ? (
          <div className="p-6">
            <QueryErrorState
              title="Unable to load learning progress"
              message="We couldn't fetch your course completion metrics right now. Please try again."
              onRetry={() => {
                progressQuery.refetch();
                gradesQuery.refetch();
                assignmentsQuery.refetch();
              }}
            />
          </div>
        ) : visibleCourses.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={BookOpen}
              title={courseFilterParam ? "No matching course progress found" : "No enrolled courses yet"}
              description={courseFilterParam
                ? "Clear the course filter to view progress across all enrolled courses."
                : "Course progress will appear here once you start learning your enrolled courses."}
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleCourses.map((course) => (
              <div
                key={course.courseId}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 truncate">{course.title}</h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        course.status === "COMPLETED"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : course.status === "IN_PROGRESS"
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                    >
                      {course.status === "COMPLETED"
                        ? "Completed"
                        : course.status === "IN_PROGRESS"
                        ? "In Progress"
                        : "Not Started"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {course.completedLessons} of {course.totalLessons} lessons completed
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="w-36 space-y-1">
                    <div className="flex justify-between text-[11px] font-bold">
                      <span className="text-slate-400">Progress</span>
                      <span className="text-slate-800">{course.progressPercent}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          course.status === "COMPLETED" ? "bg-emerald-600" : "bg-[#6C1D5F]"
                        }`}
                        style={{ width: `${course.progressPercent}%` }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/student/grades?q=${encodeURIComponent(course.title || "")}`)}
                    className="px-3 py-2 rounded-lg border border-slate-200 hover:border-[#6C1D5F] text-xs font-bold text-slate-600 hover:text-[#6C1D5F] cursor-pointer shrink-0"
                  >
                    Grades
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/student/courses/${course.courseId}/learn`)}
                    className="px-3 py-2 rounded-lg bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Play size={12} className="fill-current" />
                    {course.status === "COMPLETED" ? "Review" : "Continue"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Assignment Submissions & Results */}
      {assignments.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">Assignment Status &amp; Results</h2>
            <button
              type="button"
              onClick={() => navigate("/student/assignments")}
              className="text-xs font-bold text-[#6C1D5F] hover:underline cursor-pointer"
            >
              Open Assignments
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase text-slate-400">
                  <th className="px-5 py-3">Assignment</th>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Score / Feedback</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 font-semibold text-slate-800">{a.title}</td>
                    <td className="px-5 py-3 text-slate-500">{a.course}</td>
                    <td className="px-5 py-3">
                      <StatusBadge status={a.displayStatus || "Pending"} />
                    </td>
                    <td className="px-5 py-3 text-slate-600 max-w-xs">
                      {a.displayStatus === "Reviewed" && a.score != null ? (
                        <span className="font-bold text-emerald-700">{a.score} / {a.maxMarks}</span>
                      ) : a.displayStatus === "Rejected" ? (
                        <span className="text-rose-700 line-clamp-1">{a.rejectionReason || a.feedback || "Rejected"}</span>
                      ) : (
                        <span className="text-slate-400">Due {a.dueDate || "—"}</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            a.displayStatus === "Reviewed"
                              ? `/student/assignments/${a.id}/result`
                              : `/student/assignments/${a.id}`
                          )
                        }
                        className="px-3 py-1 rounded-lg border border-slate-200 hover:border-[#6C1D5F] text-[11px] font-bold text-[#6C1D5F] cursor-pointer"
                      >
                        {a.displayStatus === "Rejected" && a.canResubmit !== false ? "Resubmit" : "Open"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Assessment Grades (when recorded) */}
      {grades.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-800">Recorded Course Grades</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase text-slate-400">
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3">Trainer</th>
                  <th className="px-5 py-3">Score</th>
                  <th className="px-5 py-3">Grade</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {grades.map((g) => (
                  <tr key={g.id}>
                    <td className="px-5 py-3 font-semibold text-slate-800">{g.course}</td>
                    <td className="px-5 py-3 text-slate-500">{g.instructor || "—"}</td>
                    <td className="px-5 py-3 font-bold text-slate-700">{g.percentage}%</td>
                    <td className="px-5 py-3 font-bold text-[#6C1D5F]">{g.grade}</td>
                    <td className="px-5 py-3 text-slate-500">{g.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
