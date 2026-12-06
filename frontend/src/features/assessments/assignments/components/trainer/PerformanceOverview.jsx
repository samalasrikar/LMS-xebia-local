import React from "react";
import { BarChart2 } from "lucide-react";

const PerformanceOverview = React.memo(function PerformanceOverview({
  submissions = [],
  assignment = null,
}) {
  const totalAttempts = Array.isArray(submissions) ? submissions.length : 0;
  const gradedCount = submissions.filter((s) => s.status === "Graded").length;
  const actionNeededCount = submissions.filter(
    (s) => s.status === "Rejected" || s.status === "Revision Needed"
  ).length;
  const awaitingCount = submissions.filter((s) =>
    ["Submitted", "Pending", "Resubmitted", "Under Review", "Late Submitted"].includes(s.status)
  ).length;
  const latest = totalAttempts > 0 ? submissions[0] : null;
  const maxMarks = assignment?.maxMarks > 0 ? assignment.maxMarks : 100;
  const latestPct =
    latest?.status === "Graded" && latest?.score !== null && latest?.score !== undefined
      ? Math.min(100, Math.round((latest.score / maxMarks) * 100))
      : gradedCount > 0
      ? 100
      : 0;

  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-5">
      <h3 className="text-[14px] font-bold text-slate-800 flex items-center gap-1.5">
        <BarChart2 size={16} className="text-[#6C1D5F]" />
        Submission Overview
      </h3>
      <div className="space-y-4">
        <div>
          <div className="flex justify-between text-[12.5px] mb-1 font-semibold">
            <span className="text-slate-400">
              {latest?.status === "Graded" ? "Evaluated Score" : "Total Attempts"}
            </span>
            <span className="text-[#6C1D5F]">
              {latest?.status === "Graded" && latest?.score != null
                ? `${latest.score}/${maxMarks} (${latestPct}%)`
                : totalAttempts}
            </span>
          </div>
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#6C1D5F] rounded-full transition-all"
              style={{ width: `${latestPct}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-4 border-t border-slate-100">
          <div className="bg-slate-50 p-3.5 rounded-xl text-center">
            <span className="block text-2xl font-black text-emerald-600 tracking-tighter">{gradedCount}</span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-0.5 block">Evaluated</span>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-xl text-center">
            <span className={`block text-2xl font-black tracking-tighter ${actionNeededCount > 0 ? "text-rose-600" : "text-amber-500"}`}>
              {actionNeededCount > 0 ? actionNeededCount : awaitingCount}
            </span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-0.5 block">
              {actionNeededCount > 0 ? "Rejected / Revision" : "Awaiting Review"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
});

export default PerformanceOverview;
