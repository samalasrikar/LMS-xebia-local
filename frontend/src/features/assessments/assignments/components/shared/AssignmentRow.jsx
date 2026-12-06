import React from "react";
import { useNavigate } from "react-router-dom";
import StatusBadge from "./StatusBadge";
import { Eye, Edit2, Trash2 } from "lucide-react";
import ActionMenu from "@/shared/components/ui/action-menu";

/**
 * Single row in the Assignment table on the Manager Dashboard.
 */
const AssignmentRow = React.memo(function AssignmentRow({ assignment, onDelete, activeBatchFilter }) {
  const navigate = useNavigate();
  const a = assignment;

  const batchLabel = a.batchDisplay || a.batch || "—";
  const studentCount = a.targetStudentCount;
  const studentsLabel =
    a.scope === "Entire Course"
      ? studentCount != null
        ? `Entire Batch (${studentCount})`
        : "Entire Batch"
      : studentCount != null
      ? `${studentCount} ${studentCount === 1 ? "Student" : "Students"}`
      : a.scope || "—";

  const handleViewSubmissions = () => {
    const params = new URLSearchParams();
    params.set("assignmentId", String(a.id));
    params.set("type", "Assignments");
    params.set("view", "completed");
    if (a.courseId) {
      params.set("courseId", String(a.courseId));
    }
    if (activeBatchFilter && activeBatchFilter !== "All Batches") {
      params.set("batchId", activeBatchFilter);
    } else if (a.scope === "Specific Batches" && Array.isArray(a.resolvedBatchIds) && a.resolvedBatchIds.length === 1) {
      params.set("batchId", a.resolvedBatchIds[0]);
    }
    navigate(`/trainer/gradebook?${params.toString()}`);
  };

  return (
    <tr className="hover:bg-slate-50/50 transition-colors group">
      <td className="p-4">
        <div className="flex items-center gap-3">
          <div className={`w-1 h-8 rounded-full ${a.status === "Active" ? "bg-[#6C1D5F]" : a.status === "Completed" ? "bg-emerald-500" : "bg-slate-300"}`} />
          <div className="min-w-0">
            <div
              onClick={() => navigate(`/trainer/assignments/edit/${a.id}`)}
              className="text-[14px] font-bold text-slate-800 group-hover:text-[#6C1D5F] transition-colors cursor-pointer [overflow-wrap:anywhere]"
            >
              {a.title}
            </div>
            <div className="text-[12px] text-slate-400 mt-0.5 [overflow-wrap:anywhere]">{a.course}</div>
          </div>
        </div>
      </td>
      <td className="p-4 text-slate-700 [overflow-wrap:anywhere]">{batchLabel}</td>
      <td className="p-4 text-slate-700 whitespace-nowrap" title={a.targetStudentsHint || undefined}>
        {studentsLabel}
      </td>
      <td className="p-4 text-slate-700 whitespace-nowrap">{a.dueDate}</td>
      <td className="p-4">
        <StatusBadge status={a.status} />
      </td>
      <td className="p-4 text-right">
        <ActionMenu
          label={`Actions for ${a.title}`}
          items={[
            {
              label: "View Submissions",
              icon: Eye,
              onSelect: handleViewSubmissions,
            },
            {
              label: "Edit",
              icon: Edit2,
              onSelect: () => navigate(`/trainer/assignments/edit/${a.id}`),
            },
            {
              label: "Delete",
              icon: Trash2,
              destructive: true,
              onSelect: () => onDelete(a.id),
            },
          ]}
        />
      </td>
    </tr>
  );
});

export default AssignmentRow;
