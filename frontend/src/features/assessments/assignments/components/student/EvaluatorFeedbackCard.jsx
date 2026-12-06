import React from "react";
import { Award, Clock } from "lucide-react";

const EvaluatorFeedbackCard = React.memo(function EvaluatorFeedbackCard({
  submission,
}) {
  const evaluatorName = submission?.evaluator || "Instructor";
  const evaluatorInitials = evaluatorName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(n => n[0]?.toUpperCase() || "")
    .join("") || "IN";
  const isRejected = submission?.status === "Rejected";
  const displayFeedback = submission?.rejectionReason || submission?.feedback || "No feedback comments provided.";
  const evaluatedTimestamp = submission?.evaluatedAt || submission?.evaluatedDate || "Recently";

  return (
    <div className={`bg-white rounded-2xl p-6 border shadow-sm relative overflow-hidden group ${
      isRejected ? "border-rose-200" : "border-slate-200/80"
    }`}>
      <h2 className="text-[15px] font-bold text-slate-855 mb-4 flex items-center gap-1.5">
        <Award size={16} className={isRejected ? "text-rose-600" : "text-[#84117C]"} />
        {isRejected ? "Rejection Reason & Trainer Feedback" : "Evaluator Feedback"}
      </h2>
      <div className={`text-[13px] leading-relaxed whitespace-pre-line ${
        isRejected ? "text-rose-800 bg-rose-50/60 p-4 rounded-xl border border-rose-100" : "text-slate-600"
      }`}>
        {displayFeedback}
      </div>

      {/* Evaluator Footer */}
      <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${
            isRejected ? "bg-rose-100 text-rose-700" : "bg-[#84117C]/10 text-[#84117C]"
          }`}>
            {evaluatorInitials}
          </div>
          <div>
            <p className="font-bold text-slate-800 text-[13px]">{evaluatorName}</p>
            <p className="text-[11px] text-slate-400 font-semibold">Reviewer</p>
          </div>
        </div>
        <span className="text-[11px] text-slate-400 flex items-center gap-1">
          <Clock size={12} /> Reviewed: {evaluatedTimestamp}
        </span>
      </div>
    </div>
  );
});

export default EvaluatorFeedbackCard;
