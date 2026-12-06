import React from "react";
import { Clock, Upload } from "lucide-react";
import StatusBadge from "../shared/StatusBadge";

const SubmissionCard = React.memo(function SubmissionCard({
  sub,
  assignment,
  onNavigateResubmit,
  onNavigateDetails,
  onNavigateResult,
}) {
  const maxMarks = assignment?.maxMarks > 0 ? assignment.maxMarks : 100;
  let accentColor = "border-l-slate-300";
  let statusLabel = sub.status;

  if (sub.status === "Graded") {
    accentColor = "border-l-emerald-500";
    statusLabel = "Graded";
  } else if (sub.status === "Rejected") {
    accentColor = "border-l-rose-600";
    statusLabel = "Rejected";
  } else if (sub.status === "Resubmitted") {
    accentColor = "border-l-indigo-500";
    statusLabel = "Resubmitted";
  } else if (sub.status === "Under Review") {
    accentColor = "border-l-sky-500";
    statusLabel = "Under Review";
  } else if (sub.status === "Submitted" || sub.status === "Pending" || sub.status === "Late Submitted") {
    accentColor = "border-l-[#f59e0b]";
    statusLabel = sub.status === "Late Submitted" ? "Late Submitted" : "Pending Review";
  } else if (sub.status === "Revision Needed") {
    accentColor = "border-l-rose-500";
    statusLabel = "Revision Needed";
  }

  const isRejected = sub.status === "Rejected";
  const isRevisionNeeded = sub.status === "Revision Needed";
  const isGraded = sub.status === "Graded";
  const isAwaitingReview = ["Submitted", "Pending", "Resubmitted", "Under Review", "Late Submitted"].includes(sub.status);
  const canResubmit = assignment?.canResubmit === true;
  const feedbackText = sub.rejectionReason || sub.feedback;
  const reviewTimestamp = sub.evaluatedAt || sub.evaluatedDate;

  return (
    <div
      className={`bg-white rounded-2xl shadow-sm border border-slate-200 border-l-4 ${accentColor} overflow-hidden flex flex-col sm:flex-row hover:shadow-md transition-all duration-300 relative`}
    >
      <div className="p-6 flex-1 flex flex-col justify-between pl-8">
        <div>
          <div className="flex justify-between items-start gap-2 mb-2">
            <h3 className="text-[14.5px] font-bold text-slate-800">
              Attempt {sub.attempt || 1} - {sub.assignmentTitle}
            </h3>
            <StatusBadge status={sub.status} label={statusLabel} />
          </div>
          <p className="text-[12px] text-slate-400 mb-4 flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1">
              <Clock size={13} />
              Submitted: {sub.submittedAt}
            </span>
            {reviewTimestamp && (
              <span>
                · Reviewed: {reviewTimestamp}
                {sub.evaluator ? ` by ${sub.evaluator}` : ""}
              </span>
            )}
          </p>
        </div>

        {/* Feedback Container */}
        {isGraded && (
          <div className="bg-emerald-50/40 p-4 rounded-xl border border-emerald-100 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Trainer Feedback</span>
              <span className="text-[13px] font-extrabold text-emerald-600">
                {sub.score !== null && sub.score !== undefined ? `${sub.score} / ${maxMarks}` : `-- / ${maxMarks}`}
              </span>
            </div>
            <p className="text-[12.5px] text-slate-600 leading-relaxed">
              {sub.feedback || "No feedback comments provided."}
            </p>
          </div>
        )}

        {isAwaitingReview && (
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 border-dashed flex items-center justify-center min-h-[70px]">
            <p className="text-[12px] text-slate-500 font-semibold flex items-center gap-1.5">
              <Clock size={14} className="text-amber-500" />
              {sub.status === "Under Review"
                ? "Your trainer is currently reviewing this submission."
                : sub.status === "Resubmitted"
                ? "Resubmitted work awaiting trainer review."
                : "Awaiting review from assigned trainer."}
            </p>
          </div>
        )}

        {(isRejected || isRevisionNeeded) && (
          <div className="bg-rose-50/50 p-4 rounded-xl border border-rose-200 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wider">
                {isRejected ? "Rejection Reason & Feedback" : "Revision Comments"}
              </span>
              <span className="text-[12px] font-bold text-rose-600">
                {isRejected ? "Rejected" : "Revision Requested"}
              </span>
            </div>
            <p className="text-[12.5px] text-rose-900 leading-relaxed whitespace-pre-line">
              {feedbackText || "Please check with your trainer for details."}
            </p>
          </div>
        )}
      </div>

      {/* Right Button Column */}
      <div className="bg-slate-50/50 p-6 border-t sm:border-t-0 sm:border-l border-slate-100 flex sm:flex-col justify-center items-center gap-3 min-w-[165px]">
        {(isRejected || isRevisionNeeded) ? (
          <>
            {canResubmit && (
              <button
                type="button"
                onClick={onNavigateResubmit}
                className="w-full text-center px-3.5 py-2 bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-[12px] font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Upload size={13} /> Resubmit Assignment
              </button>
            )}
            <button
              type="button"
              onClick={onNavigateResult}
              className="w-full text-center px-3.5 py-2 border border-rose-200 bg-white text-rose-700 text-[12px] font-bold rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
            >
              View Feedback
            </button>
          </>
        ) : isGraded ? (
          <button
            type="button"
            onClick={onNavigateResult}
            className="w-full text-center px-4 py-1.5 border border-[#6C1D5F] bg-white text-[#6C1D5F] hover:bg-[#6C1D5F]/5 text-[12px] font-bold rounded-lg transition-colors cursor-pointer"
          >
            Result Details
          </button>
        ) : (
          <button
            type="button"
            onClick={onNavigateDetails}
            className="w-full text-center px-4 py-1.5 border border-slate-200 bg-white text-slate-700 text-[12px] font-bold rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            View Details
          </button>
        )}
      </div>
    </div>
  );
});

export default SubmissionCard;
