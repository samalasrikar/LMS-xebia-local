import React, { useState, useMemo, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import assignmentService from "../../services/assignmentService";
import { AlertTriangle, CheckCircle, Clock, History, RotateCcw, XCircle } from "lucide-react";
import { getApiErrorMessage } from "@/shared/utils/apiError";
import { publishDataSync } from "@/shared/utils/dataSync";
import { useAuthScope } from "@/shared/hooks/usePortalQueries";
import { ListItemsSkeleton, QueryErrorState } from "@/shared/components/ui/data-states";

import Toast from "../../components/shared/Toast";
import Breadcrumbs from "../../components/shared/Breadcrumbs";
import FileCard from "../../components/shared/FileCard";
import StatusBadge from "../../components/shared/StatusBadge";
import AssignmentOverview from "../../components/shared/AssignmentOverview";
import AssignmentMetadataCard from "../../components/shared/AssignmentMetadataCard";
import SubmissionUploadForm from "../../components/student/SubmissionUploadForm";
import { useAuth } from "@/features/auth/context/AuthContext";

export default function StudentAssignmentDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const scope = useAuthScope();
  const studentId = user?.userId || user?.id || "";
  const [submitting, setSubmitting] = useState(false);

  const [toast, setToast] = useState(null);
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [notes, setNotes] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const resubmitSectionRef = useRef(null);

  const detailQuery = useQuery({
    queryKey: ["lms", scope, "assignments", "detail", id, studentId],
    queryFn: async ({ signal }) => {
      const [assignData, subList] = await Promise.all([
        assignmentService.getAssignmentById(id, { signal }),
        studentId
          ? assignmentService.getStudentSubmissions(studentId, { signal }).catch(() => [])
          : Promise.resolve([]),
      ]);
      const matchingSubs = (Array.isArray(subList) ? subList : []).filter(
        (s) => String(s.assignmentId) === String(id)
      );
      return { assignment: assignData, attempts: matchingSubs };
    },
    enabled: Boolean(id),
  });

  const assignment = detailQuery.data?.assignment ?? null;
  const attempts = useMemo(
    () => detailQuery.data?.attempts || [],
    [detailQuery.data]
  );
  const isInitialLoading = detailQuery.isPending && detailQuery.data === undefined;
  const isError = detailQuery.isError && detailQuery.data === undefined;

  const handleDrag = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, []);

  const addFiles = useCallback((files) => {
    const newFiles = files.map(file => ({
      name: file.name,
      size: (file.size / 1024 / 1024).toFixed(2) + " MB",
      type: file.name.split(".").pop()
    }));
    setUploadedFiles(prev => [...prev, ...newFiles]);
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const files = [...e.dataTransfer.files];
      addFiles(files);
    }
  }, [addFiles]);

  const handleFileChange = useCallback((e) => {
    if (e.target.files && e.target.files[0]) {
      const files = [...e.target.files];
      addFiles(files);
    }
  }, [addFiles]);

  const handleRemoveFile = useCallback((index) => {
    setUploadedFiles(prev => prev.filter((_, i) => i !== index));
  }, []);

  const handleSubmit = useCallback(async () => {
    if (!assignment || submitting) return;
    if (uploadedFiles.length === 0) {
      setToast("Please upload at least one file before submitting.");
      return;
    }
    if (!studentId) {
      setToast("Unable to determine logged-in learner account.");
      return;
    }

    const nextAttempt = (assignment.attemptsUsed ?? attempts.length ?? 0) + 1;
    const payload = {
      assignmentId: assignment.id,
      assignmentTitle: assignment.title,
      attempt: nextAttempt,
      files: uploadedFiles,
      studentNote: notes
    };

    try {
      setSubmitting(true);
      await assignmentService.submitAssignment(studentId, payload);
      publishDataSync(["assignments", "submissions", "notifications", "dashboard"]);
      setUploadedFiles([]);
      setNotes("");
      const isResubmit = attempts.length > 0;
      setToast(isResubmit ? "Assignment resubmitted successfully!" : "Assignment submitted successfully!");
      await detailQuery.refetch();
      setTimeout(() => {
        navigate(`/student/assignments/${assignment.id}/submissions`);
      }, 900);
    } catch (err) {
      setToast(getApiErrorMessage(err, "Unable to submit assignment. Please review attempt limits or deadlines."));
    } finally {
      setSubmitting(false);
    }
  }, [assignment, submitting, uploadedFiles, notes, navigate, studentId, attempts.length, detailQuery]);

  const handleCancel = useCallback(() => {
    navigate("/student/assignments");
  }, [navigate]);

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
          title="Unable to load assignment details"
          message="We couldn't fetch this assignment right now. Please try again."
          onRetry={() => detailQuery.refetch()}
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

  const latestAttempt = attempts[0] || null;
  const effectiveDisplayStatus = assignment.displayStatus || latestAttempt?.status || "Pending";
  const isRejected = effectiveDisplayStatus === "Rejected" || latestAttempt?.status === "Rejected";
  const isNeedsRevision = effectiveDisplayStatus === "Needs Revision" || latestAttempt?.status === "Revision Needed";
  const isReviewed = effectiveDisplayStatus === "Reviewed" || latestAttempt?.status === "Graded";
  const isAwaitingReview = ["Submitted", "Resubmitted", "Under Review", "Late Submitted"].includes(effectiveDisplayStatus);
  const canSubmitNewAttempt =
    !isReviewed && !isAwaitingReview && ((isRejected || isNeedsRevision) ? assignment.canResubmit !== false : !assignment.resubmitBlockedReason);
  const isOverdue = effectiveDisplayStatus === "Overdue";
  const rejectionText =
    latestAttempt?.rejectionReason ||
    assignment.rejectionReason ||
    latestAttempt?.feedback ||
    assignment.feedback ||
    "No detailed reason recorded.";
  const evaluatedTimestamp =
    latestAttempt?.evaluatedAt ||
    assignment.evaluatedAt ||
    latestAttempt?.evaluatedDate ||
    assignment.evaluatedDate;
  const evaluatorName = latestAttempt?.evaluator || assignment.evaluator || "Instructor";
  const nextAttemptNumber = (assignment.attemptsUsed ?? attempts.length ?? 0) + 1;

  const breadcrumbItems = [
    { label: "Dashboard", to: "/student" },
    { label: "Assignments", to: "/student/assignments" },
    { label: assignment.title },
  ];

  return (
    <div className="max-w-[1050px] w-full mx-auto space-y-6 animate-fadeIn pb-8">
      {/* Breadcrumbs & Header */}
      <div className="space-y-3">
        <Breadcrumbs items={breadcrumbItems} />

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mt-2">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <StatusBadge status={effectiveDisplayStatus} />
              {attempts.length > 0 && (
                <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                  Attempts Used: {assignment.attemptsUsed ?? attempts.length}
                  {assignment.maxAttempts ? ` / ${assignment.maxAttempts}` : " (Unlimited)"}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-black text-slate-800 tracking-tight">{assignment.title}</h1>
            <p className="text-[13px] text-slate-400 mt-1">{assignment.course}</p>
          </div>

          <div className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12px] font-bold border shrink-0 ${
            isRejected
              ? "bg-rose-50 text-rose-700 border-rose-200"
              : isOverdue
              ? "bg-rose-50 text-rose-700 border-rose-100 animate-pulse"
              : "bg-amber-50 text-amber-700 border-amber-100"
          }`}>
            <AlertTriangle size={14} />
            <span>
              {isOverdue
                ? `Overdue: Due ${assignment.dueDate}`
                : `Due date: ${assignment.dueDate}`}
            </span>
          </div>
        </div>
      </div>

      {/* Prominent Rejection Alert Banner */}
      {(isRejected || isNeedsRevision) && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 mt-0.5">
                <XCircle size={18} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[15px] font-bold text-rose-900">
                    {isRejected ? "Assignment Submission Rejected" : "Revisions Requested"}
                  </h2>
                  <StatusBadge status={isRejected ? "Rejected" : "Needs Revision"} />
                </div>
                <p className="text-xs text-rose-700 mt-0.5">
                  Reviewed by <span className="font-semibold">{evaluatorName}</span>
                  {evaluatedTimestamp ? ` on ${evaluatedTimestamp}` : ""}
                  {latestAttempt?.attempt ? ` · Attempt #${latestAttempt.attempt}` : ""}
                </p>
              </div>
            </div>
            {assignment.canResubmit !== false && (
              <button
                type="button"
                onClick={() => resubmitSectionRef.current?.scrollIntoView({ behavior: "smooth" })}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <RotateCcw size={13} /> Resubmit Assignment
              </button>
            )}
          </div>
          <div className="bg-white/90 border border-rose-200 rounded-xl p-4 text-[13px] text-rose-950 whitespace-pre-line">
            <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600 mb-1">
              Rejection Reason &amp; Trainer Feedback
            </p>
            {rejectionText}
          </div>
          {assignment.canResubmit === false && assignment.resubmitBlockedReason && (
            <p className="text-xs font-semibold text-rose-700">
              Resubmission unavailable: {assignment.resubmitBlockedReason}
            </p>
          )}
        </div>
      )}

      {/* Bento Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Instructions, Material, and Prior Attempts */}
        <div className="lg:col-span-8 space-y-6">
          <AssignmentOverview assignment={assignment} isOverdue={isOverdue} />

          {/* Reference Materials Card */}
          {assignment.attachments && assignment.attachments.length > 0 && (
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
              <h2 className="text-[15px] font-bold text-slate-800 mb-4">Reference Materials</h2>
              <div className="flex flex-col gap-3">
                {assignment.attachments.map((file, idx) => (
                  <FileCard
                    key={idx}
                    name={file.name}
                    size={file.size}
                    type={file.type}
                    onClick={() => {
                      alert(file.type === "link" ? `Navigating to documentation link...` : `Downloading ${file.name}...`);
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Preserved Attempt History */}
          {attempts.length > 0 && (
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-bold text-slate-800 flex items-center gap-2">
                  <History size={16} className="text-[#6C1D5F]" />
                  Your Submission Attempts ({attempts.length})
                </h2>
                <button
                  type="button"
                  onClick={() => navigate(`/student/assignments/${assignment.id}/submissions`)}
                  className="text-xs font-bold text-[#6C1D5F] hover:underline cursor-pointer"
                >
                  View Full History
                </button>
              </div>
              <div className="space-y-3">
                {attempts.map((sub) => (
                  <div key={sub.id} className="rounded-xl border border-slate-200 p-4 space-y-2 bg-slate-50/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800">Attempt #{sub.attempt || 1}</span>
                        <StatusBadge status={sub.status} />
                      </div>
                      <span className="text-[11px] text-slate-400">Submitted: {sub.submittedAt || "—"}</span>
                    </div>
                    {sub.studentNote && (
                      <p className="text-xs text-slate-600 italic">Note: &ldquo;{sub.studentNote}&rdquo;</p>
                    )}
                    {(sub.rejectionReason || sub.feedback) && (
                      <div className={`rounded-lg p-3 text-xs border ${
                        sub.status === "Rejected" || sub.status === "Revision Needed"
                          ? "bg-rose-50 border-rose-200 text-rose-900"
                          : "bg-emerald-50 border-emerald-200 text-emerald-900"
                      }`}>
                        <span className="font-bold">
                          {sub.status === "Rejected" ? "Rejection Feedback: " : "Trainer Feedback: "}
                        </span>
                        {sub.rejectionReason || sub.feedback}
                        {(sub.evaluatedAt || sub.evaluatedDate) && (
                          <span className="block text-[10.5px] opacity-75 mt-1">
                            Reviewed {sub.evaluatedAt || sub.evaluatedDate}
                            {sub.evaluator ? ` by ${sub.evaluator}` : ""}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Submission / Resubmission Area */}
        <div ref={resubmitSectionRef} className="lg:col-span-4 flex flex-col gap-6">
          <AssignmentMetadataCard assignment={assignment} />

          {canSubmitNewAttempt ? (
            <SubmissionUploadForm
              title={
                isRejected || isNeedsRevision
                  ? `Resubmit Assignment (Attempt #${nextAttemptNumber})`
                  : "Your Submission"
              }
              submitLabel={isRejected || isNeedsRevision ? "Resubmit Assignment" : "Submit"}
              submitting={submitting}
              dragActive={dragActive}
              uploadedFiles={uploadedFiles}
              notes={notes}
              onNotesChange={setNotes}
              onDrag={handleDrag}
              onDrop={handleDrop}
              onFileChange={handleFileChange}
              onRemoveFile={handleRemoveFile}
              onSubmit={handleSubmit}
              onCancel={handleCancel}
            />
          ) : (
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                {isReviewed ? (
                  <CheckCircle size={18} className="text-emerald-600" />
                ) : (
                  <Clock size={18} className="text-amber-500" />
                )}
                <h2 className="text-[15px] font-bold text-slate-800">
                  {isReviewed
                    ? "Assignment Evaluated"
                    : isAwaitingReview
                    ? "Submission Under Review"
                    : "Submission Closed"}
                </h2>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {assignment.resubmitBlockedReason ||
                  (isReviewed
                    ? "Your submission has been graded and finalized."
                    : "Your submission has been received and is awaiting evaluation by your trainer.")}
              </p>
              <div className="flex flex-col gap-2 pt-1">
                {isReviewed && (
                  <button
                    type="button"
                    onClick={() => navigate(`/student/assignments/${assignment.id}/result`)}
                    className="w-full py-2 rounded-lg bg-[#6C1D5F] hover:bg-[#4A1E47] text-white font-bold text-xs cursor-pointer"
                  >
                    View Evaluation Result
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate(`/student/assignments/${assignment.id}/submissions`)}
                  className="w-full py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  View Submission History
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
