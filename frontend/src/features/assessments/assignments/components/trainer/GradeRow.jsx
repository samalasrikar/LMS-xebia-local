import React from "react";
import StudentAvatarCell from "./StudentAvatarCell";
import StatusBadge from "../shared/StatusBadge";
import GradeActions from "./GradeActions";
import { TableRow, TableCell } from "@/shared/components/ui/table";

/**
 * Single row in the Gradebook table.
 */
function getGradeLetter(percentage) {
  if (percentage === null || percentage === undefined) return "-";
  if (percentage >= 90) return "A";
  if (percentage >= 80) return "B";
  if (percentage >= 70) return "C";
  if (percentage >= 60) return "D";
  return "F";
}

const GradeRow = React.memo(function GradeRow({ submission, onRowClick, onEdit, onDelete }) {
  const s = submission;
  const isLate = Boolean(s.submittedAt && s.submittedAt.toLowerCase().includes("late"));
  const maxScore = Number(s.maxScore) > 0 ? Number(s.maxScore) : 100;
  const computedPct =
    s.percentage !== null && s.percentage !== undefined
      ? s.percentage
      : s.score !== null && s.score !== undefined
      ? Math.round((s.score / maxScore) * 100)
      : null;
  const gradeLetter = getGradeLetter(computedPct);
  const marksDisplay =
    s.score !== null && s.score !== undefined
      ? s.recordType === "quiz" && computedPct !== null
        ? `${s.score}/${maxScore} (${computedPct}%)`
        : `${s.score}/${maxScore}`
      : `--/${maxScore}`;

  return (
    <TableRow
      className="hover:bg-slate-50/50 transition-colors group cursor-pointer border-b border-slate-100"
      onClick={onRowClick}
    >
      <TableCell className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
        <input className="rounded border-slate-300 text-[#6C1D5F] focus:ring-[#6C1D5F]" type="checkbox" />
      </TableCell>
      <TableCell className="py-3 px-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <StudentAvatarCell name={s.studentName} />
          <div className="min-w-0">
            <div className="font-semibold text-slate-800 [overflow-wrap:anywhere]">{s.studentName}</div>
            {s.course && (
              <div className="text-[11px] text-slate-400 font-medium [overflow-wrap:anywhere]">{s.course}</div>
            )}
          </div>
        </div>
      </TableCell>
      <TableCell className="py-3 px-3 text-slate-500 font-medium [overflow-wrap:anywhere]">{s.batch || "—"}</TableCell>
      <TableCell className="py-3 px-3 min-w-[180px]">
        <div className="flex flex-col gap-1 min-w-0">
          <span
            className={`inline-flex w-fit items-center px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider border ${
              s.recordType === "quiz"
                ? "bg-[#6C1D5F]/10 text-[#6C1D5F] border-[#6C1D5F]/20"
                : "bg-indigo-50 text-indigo-700 border-indigo-100"
            }`}
          >
            {s.recordType === "quiz" ? "Quiz" : "Assignment"}
          </span>
          <span className="font-semibold text-slate-700 leading-snug [overflow-wrap:anywhere]">
            {s.assignmentTitle}
            {s.recordType === "assignment" && !s.isPendingRow && (s.attempt || 1) > 1 && (
              <span className="ml-1.5 inline-flex items-center px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                Attempt #{s.attempt}
              </span>
            )}
          </span>
        </div>
      </TableCell>
      <TableCell className="py-3 px-3 text-right font-bold text-slate-700 whitespace-nowrap">
        {marksDisplay}
      </TableCell>
      <TableCell className="py-3 px-3 text-center">
        <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-slate-100 font-bold text-xs text-slate-700">
          {gradeLetter}
        </span>
      </TableCell>
      <TableCell className={`py-3 px-3 whitespace-nowrap ${isLate ? "text-rose-500 font-medium" : "text-slate-500"}`}>
        {s.submittedAt || (s.dueDate ? `Due ${s.dueDate}` : "Not Submitted")}
      </TableCell>
      <TableCell className="py-3 px-3">
        <StatusBadge status={s.status} />
      </TableCell>
      <TableCell className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
        <GradeActions
          recordType={s.recordType}
          isPendingRow={Boolean(s.isPendingRow)}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </TableCell>
    </TableRow>
  );
});

export default GradeRow;
