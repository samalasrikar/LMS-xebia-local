import React, { useState, useMemo, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import assignmentService from "../../services/assignmentService";
import { useAuth } from "@/features/auth/context/AuthContext";
import { Calendar } from "lucide-react";
import { useAuthScope } from "@/shared/hooks/usePortalQueries";
import { ListItemsSkeleton, QueryErrorState, RefreshingPill } from "@/shared/components/ui/data-states";

import Breadcrumbs from "../../components/shared/Breadcrumbs";
import SubmissionCard from "../../components/trainer/SubmissionCard";
import PerformanceOverview from "../../components/trainer/PerformanceOverview";
import SubmissionFilters from "../../components/trainer/SubmissionFilters";

export default function StudentMySubmissions() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const scope = useAuthScope();
  const [filterState, setFilterState] = useState("All");

  const studentId = user?.userId || user?.id || "";

  const submissionsDetailQuery = useQuery({
    queryKey: ["lms", scope, "submissions", "student-detail", id, studentId],
    queryFn: async ({ signal }) => {
      const [asData, subData] = await Promise.all([
        assignmentService.getAssignmentById(id, { signal }),
        assignmentService.getStudentSubmissions(studentId, { signal }),
      ]);
      const filtered = (Array.isArray(subData) ? subData : []).filter(
        (s) => String(s.assignmentId) === String(id)
      );
      return { assignment: asData, submissions: filtered };
    },
    enabled: Boolean(studentId && id),
  });

  const assignment = submissionsDetailQuery.data?.assignment ?? null;
  const submissions = useMemo(
    () => submissionsDetailQuery.data?.submissions || [],
    [submissionsDetailQuery.data]
  );
  const isInitialLoading =
    !studentId || (submissionsDetailQuery.isPending && submissionsDetailQuery.data === undefined);
  const isError =
    Boolean(studentId) && submissionsDetailQuery.isError && submissionsDetailQuery.data === undefined;
  const isRefreshing = submissionsDetailQuery.isFetching && !isInitialLoading;

  const filteredSubs = useMemo(() => {
    return submissions.filter(s => {
      if (filterState === "All") return true;
      if (filterState === "Graded") return s.status === "Graded";
      if (filterState === "Pending Review") {
        return ["Submitted", "Pending", "Resubmitted", "Under Review", "Late Submitted"].includes(s.status);
      }
      if (filterState === "Resubmitted") return s.status === "Resubmitted";
      if (filterState === "Rejected") return s.status === "Rejected";
      if (filterState === "Needs Revision") return s.status === "Revision Needed" || s.status === "Needs Revision";
      return true;
    });
  }, [submissions, filterState]);

  const handleNavigateResubmit = useCallback(() => {
    if (assignment) navigate(`/student/assignments/${assignment.id}`);
  }, [assignment, navigate]);

  const handleNavigateDetails = useCallback(() => {
    if (assignment) navigate(`/student/assignments/${assignment.id}`);
  }, [assignment, navigate]);

  const handleNavigateResult = useCallback(() => {
    if (assignment) navigate(`/student/assignments/${assignment.id}/result`);
  }, [assignment, navigate]);

  if (isInitialLoading) {
    return (
      <div className="max-w-[1050px] w-full mx-auto space-y-6 pb-8">
        <ListItemsSkeleton count={4} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="max-w-[1050px] w-full mx-auto py-8">
        <QueryErrorState
          title="Unable to load submission history"
          message="We couldn't retrieve your submission attempts for this assignment."
          onRetry={() => submissionsDetailQuery.refetch()}
        />
      </div>
    );
  }

  if (!assignment) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] text-slate-400">
        Assignment not found.
      </div>
    );
  }

  const breadcrumbItems = [
    { label: "Dashboard", to: "/student" },
    { label: "Assignments", to: "/student/assignments" },
    { label: "Submissions" },
  ];

  return (
    <div className="max-w-[1050px] w-full mx-auto space-y-6 animate-fadeIn pb-8">
      {/* Breadcrumbs & Header */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Breadcrumbs items={breadcrumbItems} />
          <RefreshingPill refreshing={isRefreshing} />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mt-2">
          <div>
            <h1 className="text-2xl font-black text-slate-800 tracking-tight">Submission History</h1>
            <p className="text-[13px] text-slate-400 mt-1">{assignment.title}</p>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-100 text-slate-600 px-4 py-2 rounded-xl text-[12px] font-bold border border-slate-200 shrink-0">
            <Calendar size={14} />
            <span>Due date: {assignment.dueDate}</span>
          </div>
        </div>
      </div>

      {/* Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Submissions Cards */}
        <div className="lg:col-span-8 space-y-5">
          {filteredSubs.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 text-slate-400">
              No submissions match the selected filter.
            </div>
          ) : (
            filteredSubs.map((sub) => (
              <SubmissionCard
                key={sub.id}
                sub={sub}
                assignment={assignment}
                onNavigateResubmit={handleNavigateResubmit}
                onNavigateDetails={handleNavigateDetails}
                onNavigateResult={handleNavigateResult}
              />
            ))
          )}
        </div>

        {/* Right Column: Sidebar Stats */}
        <div className="lg:col-span-4 space-y-6">
          <PerformanceOverview submissions={submissions} assignment={assignment} />
          <SubmissionFilters filterState={filterState} onFilterChange={setFilterState} />
        </div>
      </div>
    </div>
  );
}
