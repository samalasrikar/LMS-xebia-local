import React from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import assignmentService from "../../services/assignmentService";
import { useAuth } from "@/features/auth/context/AuthContext";
import { ChevronRight, FileText, ArrowLeft, RotateCcw } from "lucide-react";
import { useAuthScope } from "@/shared/hooks/usePortalQueries";
import { ListItemsSkeleton, QueryErrorState } from "@/shared/components/ui/data-states";

import Breadcrumbs from "../../components/shared/Breadcrumbs";
import FileCard from "../../components/shared/FileCard";
import StatusBadge from "../../components/shared/StatusBadge";
import ResultSummaryCard from "../../components/student/ResultSummaryCard";
import EvaluatorFeedbackCard from "../../components/student/EvaluatorFeedbackCard";
import ScoreGauge from "../../components/shared/ScoreGauge";

export default function StudentAssignmentResult() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const scope = useAuthScope();
  const studentId = user?.userId || user?.id || "";

  const resultQuery = useQuery({
    queryKey: ["lms", scope, "submissions", "student-result", id, studentId],
    queryFn: async ({ signal }) => {
      const [asData, subData] = await Promise.all([
        assignmentService.getAssignmentById(id, { signal }),
        assignmentService.getStudentSubmissions(studentId, { signal }),
      ]);
      const matching = (Array.isArray(subData) ? subData : []).filter(
        (s) => String(s.assignmentId) === String(id)
      );
      const sub =
        matching.find((s) => ["Graded", "Rejected", "Revision Needed"].includes(s.status)) ||
        matching[0] ||
        null;
      return { assignment: asData, submission: sub };
    },
    enabled: Boolean(studentId && id),
  });

  const assignment = resultQuery.data?.assignment ?? null;
  const submission = resultQuery.data?.submission ?? null;
  const loading = Boolean(studentId) && resultQuery.isPending && resultQuery.data === undefined;
  const isError = Boolean(studentId) && resultQuery.isError && resultQuery.data === undefined;

  const breadcrumbItems = [
    { label: "Dashboard", to: "/student" },
    { label: "Assignments", to: "/student/assignments" },
    { label: "Results" },
  ];

  if (loading) {
    return (
      <div className="max-w-[1050px] w-full mx-auto space-y-6 pb-8">
        <ListItemsSkeleton count={3} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="max-w-[1050px] w-full mx-auto py-8">
        <QueryErrorState
          title="Unable to load assignment result"
          message="We couldn't fetch your evaluation details right now. Please try again."
          onRetry={() => resultQuery.refetch()}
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

  if (!submission) {
    return (
      <div className="max-w-[1050px] w-full mx-auto space-y-6 animate-fadeIn pb-8">
        {/* Breadcrumbs & Header */}
        <div className="space-y-3">
          <Breadcrumbs items={breadcrumbItems} />

          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(`/student/assignments/${assignment.id}/submissions`)}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 transition-colors"
            >
              <ArrowLeft size={14} />
            </button>
            <div>
              <h1 className="text-2xl font-black text-slate-800 tracking-tight">Assignment Feedback</h1>
              <p className="text-[13px] text-slate-400 mt-1">{assignment.title}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center text-slate-500">
          No graded submission found for this assignment.
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1050px] w-full mx-auto space-y-6 animate-fadeIn pb-8">
      {/* Breadcrumbs & Header */}
      <div className="space-y-3">
        <Breadcrumbs items={breadcrumbItems} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(`/student/assignments/${assignment.id}/submissions`)}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <ArrowLeft size={14} />
            </button>
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <h1 className="text-2xl font-black text-slate-800 tracking-tight">Assignment Feedback</h1>
                <StatusBadge status={submission.status} />
              </div>
              <p className="text-[13px] text-slate-400">{assignment.title}</p>
            </div>
          </div>
          {(submission.status === "Rejected" || submission.status === "Revision Needed") &&
            assignment.canResubmit !== false && (
              <button
                type="button"
                onClick={() => navigate(`/student/assignments/${assignment.id}`)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <RotateCcw size={13} /> Resubmit Assignment
              </button>
            )}
        </div>
      </div>

      {/* Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Result Details & Feedback */}
        <div className="lg:col-span-8 space-y-6">
          <ResultSummaryCard assignment={assignment} submission={submission} />
          <EvaluatorFeedbackCard submission={submission} />
        </div>

        {/* Right Column: Grade & Files */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          {submission.status === "Graded" ? (
            <ScoreGauge score={submission.score} />
          ) : (
            <div className={`bg-white rounded-2xl p-6 border shadow-sm space-y-2 ${
              submission.status === "Rejected" ? "border-rose-200 bg-rose-50/40" : "border-slate-200/80"
            }`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Evaluation Status</p>
              <div>
                <StatusBadge status={submission.status} />
              </div>
              {(submission.evaluatedAt || submission.evaluatedDate) && (
                <p className="text-xs text-slate-500 pt-1">
                  Reviewed: {submission.evaluatedAt || submission.evaluatedDate}
                </p>
              )}
              {submission.status === "Rejected" && assignment.canResubmit !== false && (
                <button
                  type="button"
                  onClick={() => navigate(`/student/assignments/${assignment.id}`)}
                  className="mt-2 w-full py-2 rounded-lg bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-xs font-bold cursor-pointer"
                >
                  Resubmit Assignment
                </button>
              )}
            </div>
          )}

          {/* Submitted Artifacts Card */}
          {submission.files && submission.files.length > 0 && (
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex-grow">
              <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-1.5">
                <FileText size={14} className="text-slate-400" /> Submitted Artifacts
              </h3>
              <ul className="space-y-2.5">
                {submission.files.map((file, idx) => (
                  <li key={idx}>
                    <FileCard
                      name={file.name}
                      size={file.size}
                      onClick={() => alert(`Downloading ${file.name}...`)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
