import React, { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import AppLayout from "@/app/layouts/AppLayout";
import { useAuth } from "@/features/auth/context/AuthContext";
import assignmentService from "../../services/assignmentService";
import {
  Download, FolderOpen, ChevronLeft, ChevronRight,
  ArrowLeft, FileText, History, AlertTriangle, Clock
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/shared/components/ui/dialog";
import { Button } from "@/shared/components/ui/button";
import { getApiErrorMessage } from "@/shared/utils/apiError";
import { publishDataSync } from "@/shared/utils/dataSync";

import Toast from "../../components/shared/Toast";
import StatusBadge from "../../components/shared/StatusBadge";
import StudentListPanel from "../../components/trainer/StudentListPanel";
import EvaluationForm from "../../components/trainer/EvaluationForm";

export default function SubmissionReview() {
  const { submissionId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const scopedAssignmentId = searchParams.get("assignmentId") || "";

  const [toast, setToast] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [selectedSub, setSelectedSub] = useState(null);
  const [selectedSubDetail, setSelectedSubDetail] = useState(null);
  const [assignmentMeta, setAssignmentMeta] = useState(null);
  const [showListMobile, setShowListMobile] = useState(!submissionId);
  const [submitting, setSubmitting] = useState(false);
  const [rejectConfirmOpen, setRejectConfirmOpen] = useState(false);

  // Grading form state
  const [score, setScore] = useState("");
  const [feedback, setFeedback] = useState("");
  const [privateNotes, setPrivateNotes] = useState("");

  useEffect(() => {
    let active = true;
    const params = scopedAssignmentId ? { assignmentId: scopedAssignmentId } : {};
    assignmentService
      .getSubmissions(params)
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : [];
        setSubmissions(list);
        const target = list.find((s) => s.id === submissionId) || list[0] || null;
        setSelectedSub(target);
        if (target) {
          setScore(target.score !== null && target.score !== undefined ? target.score : "");
          setFeedback(target.rejectionReason || target.feedback || "");
          setPrivateNotes(target.privateNotes || "");
        }
      })
      .catch(() => {
        if (!active) return;
        setSubmissions([]);
        setSelectedSub(null);
      });
    return () => {
      active = false;
    };
  }, [submissionId, scopedAssignmentId]);

  useEffect(() => {
    let active = true;
    if (!selectedSub?.id) {
      setSelectedSubDetail(null);
      setAssignmentMeta(null);
      return () => { active = false; };
    }
    Promise.all([
      assignmentService.getSubmissionById(selectedSub.id).catch(() => null),
      selectedSub.assignmentId
        ? assignmentService.getAssignmentById(selectedSub.assignmentId).catch(() => null)
        : Promise.resolve(null),
    ]).then(([detail, assignData]) => {
      if (!active) return;
      setSelectedSubDetail(detail);
      setAssignmentMeta(assignData);
    });
    return () => {
      active = false;
    };
  }, [selectedSub?.id, selectedSub?.assignmentId]);

  const backToGradebookUrl = location.state?.returnSearch
    ? `/trainer/gradebook${location.state.returnSearch}`
    : scopedAssignmentId
    ? `/trainer/gradebook?assignmentId=${encodeURIComponent(scopedAssignmentId)}&type=Assignments&view=completed`
    : selectedSub?.assignmentId
    ? `/trainer/gradebook?assignmentId=${encodeURIComponent(selectedSub.assignmentId)}&type=Assignments&view=completed`
    : "/trainer/gradebook";

  const handleSelectStudent = useCallback((sub) => {
    setSelectedSub(sub);
    setScore(sub.score !== null && sub.score !== undefined ? sub.score : "");
    setFeedback(sub.rejectionReason || sub.feedback || "");
    setPrivateNotes(sub.privateNotes || "");
    setShowListMobile(false);
    const reviewQs = scopedAssignmentId
      ? `?assignmentId=${encodeURIComponent(scopedAssignmentId)}`
      : sub.assignmentId
      ? `?assignmentId=${encodeURIComponent(sub.assignmentId)}`
      : "";
    navigate(`/trainer/assignments/review/${sub.id}${reviewQs}`, { state: location.state });
  }, [navigate, scopedAssignmentId, location.state]);

  const handleNextPrev = useCallback((direction) => {
    if (!selectedSub) return;
    const currentIndex = submissions.findIndex(s => s.id === selectedSub.id);
    let nextIndex = currentIndex + direction;
    if (nextIndex >= 0 && nextIndex < submissions.length) {
      handleSelectStudent(submissions[nextIndex]);
    }
  }, [submissions, selectedSub, handleSelectStudent]);

  const executeEvaluation = useCallback(async (actionStatus = "Graded") => {
    if (!selectedSub || submitting) return;
    const trimmedFeedback = String(feedback || "").trim();
    const numericScore = score === "" || score === null || score === undefined ? null : Number(score);
    const maxMarks = assignmentMeta?.maxMarks && Number(assignmentMeta.maxMarks) > 0 ? Number(assignmentMeta.maxMarks) : 100;

    if (actionStatus === "Reject") {
      if (trimmedFeedback.length < 5) {
        setToast("Please enter a meaningful rejection reason or feedback (at least 5 characters) before rejecting.");
        return;
      }
    } else if (actionStatus === "Revision Needed") {
      if (trimmedFeedback.length < 5) {
        setToast("Please enter revision feedback before requesting changes.");
        return;
      }
    } else if (actionStatus === "Graded") {
      if (numericScore === null || Number.isNaN(numericScore) || numericScore < 0 || numericScore > maxMarks) {
        setToast(`Please enter a valid marks score between 0 and ${maxMarks}.`);
        return;
      }
    }

    const gradeData = {
      status: actionStatus === "Reject" ? "Rejected" : actionStatus,
      score: actionStatus === "Graded" ? numericScore : null,
      feedback: trimmedFeedback,
      rejectionReason: actionStatus === "Reject" || actionStatus === "Revision Needed" ? trimmedFeedback : null,
      privateNotes: privateNotes,
      evaluator: user?.name || ""
    };

    try {
      setSubmitting(true);
      let updated;
      if (actionStatus === "Reject") {
        updated = await assignmentService.rejectSubmission(selectedSub.id, gradeData);
      } else {
        updated = await assignmentService.gradeSubmission(selectedSub.id, gradeData);
      }

      if (updated) {
        setSubmissions(prev => prev.map(s => s.id === selectedSub.id ? updated : s));
        setSelectedSub(updated);
        const detail = await assignmentService.getSubmissionById(updated.id).catch(() => updated);
        setSelectedSubDetail(detail);
        setRejectConfirmOpen(false);
        publishDataSync(["assignments", "submissions", "notifications", "dashboard"]);
        if (actionStatus === "Reject") {
          setToast("Submission rejected and learner notified.");
        } else if (actionStatus === "Revision Needed") {
          setToast("Revision requested and learner notified.");
        } else if (actionStatus === "Under Review") {
          setToast("Review progress saved as Under Review.");
        } else {
          setToast("Submission graded and learner notified.");
        }
      }
    } catch (err) {
      setToast(getApiErrorMessage(err, "Unable to save submission evaluation."));
    } finally {
      setSubmitting(false);
    }
  }, [selectedSub, submitting, score, feedback, privateNotes, user?.name, assignmentMeta?.maxMarks]);

  const handleRequestReject = useCallback(() => {
    const trimmedFeedback = String(feedback || "").trim();
    if (trimmedFeedback.length < 5) {
      setToast("Please enter a meaningful rejection reason or feedback (at least 5 characters) before rejecting.");
      return;
    }
    setRejectConfirmOpen(true);
  }, [feedback]);

  return (
    <AppLayout>
      <div className="max-w-[1400px] mx-auto w-full h-[calc(100vh-100px)] md:h-[calc(100vh-140px)] flex gap-6 overflow-hidden animate-fadeIn">
        {/* Left Sidebar */}
        <StudentListPanel
          submissions={submissions}
          selectedSub={selectedSub}
          onSelect={handleSelectStudent}
          onBack={() => navigate(backToGradebookUrl)}
          className={showListMobile ? "flex" : "hidden md:flex"}
        />

        {/* Right Panel */}
        <div className={`flex-1 bg-white border border-slate-200 rounded-2xl flex flex-col overflow-hidden shadow-sm ${!showListMobile ? "flex" : "hidden md:flex"}`}>
          {selectedSub ? (
            <>
              {/* Header */}
              <div className="p-6 border-b border-slate-100 flex justify-between items-center sticky top-0 bg-white z-10">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setShowListMobile(true)}
                    className="md:hidden p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 transition-colors"
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <StatusBadge status={selectedSub.status} />
                      <span className="text-[11px] font-bold text-[#6C1D5F] bg-[#6C1D5F]/10 px-2 py-0.5 rounded-full">
                        Attempt #{selectedSub.attempt || 1}
                      </span>
                      <span className="text-[11.5px] text-slate-400 font-semibold">{selectedSub.assignmentTitle}</span>
                    </div>
                    <h2 className="text-[18px] font-bold text-slate-900">
                      Student: <span className="text-slate-800">{selectedSub.studentName}</span>
                    </h2>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 mt-1">
                      <span className="flex items-center gap-1">
                        <Clock size={11} /> Submitted: {selectedSub.submittedAt || "—"}
                      </span>
                      {(selectedSub.evaluatedAt || selectedSub.evaluatedDate) && (
                        <span>
                          · Reviewed: {selectedSub.evaluatedAt || selectedSub.evaluatedDate}
                          {selectedSub.evaluator ? ` by ${selectedSub.evaluator}` : ""}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => handleNextPrev(-1)}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 transition-colors disabled:opacity-40"
                    disabled={submissions.findIndex(s => s.id === selectedSub.id) === 0}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    onClick={() => handleNextPrev(1)}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 transition-colors disabled:opacity-40"
                    disabled={submissions.findIndex(s => s.id === selectedSub.id) === submissions.length - 1}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              {/* Detail Content */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Submitted Files */}
                <div className="p-5 border border-slate-200 rounded-xl bg-slate-50/20">
                  <h3 className="text-[13.5px] font-bold text-slate-700 mb-3 flex items-center gap-1.5">
                    <FolderOpen size={16} className="text-[#6C1D5F]" />
                    Submitted Files
                  </h3>
                  {(selectedSub.files || []).length === 0 ? (
                    <p className="text-[12.5px] text-slate-400">No attachments provided.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(selectedSub.files || []).map((file, idx) => (
                        <div key={idx} className="flex items-center justify-between p-3 border border-slate-200/80 rounded-lg bg-white hover:border-[#6C1D5F]/35 transition-colors cursor-pointer group">
                          <div className="flex items-center gap-3 overflow-hidden">
                            <div className="w-9 h-9 rounded bg-[#6C1D5F]/5 text-[#6C1D5F] flex items-center justify-center shrink-0">
                              <FileText size={16} />
                            </div>
                            <div className="overflow-hidden">
                              <p className="text-[12.5px] font-bold text-slate-700 truncate group-hover:text-[#6C1D5F] transition-colors">{file.name}</p>
                              <p className="text-[11px] text-slate-400 mt-0.5">{file.size}</p>
                            </div>
                          </div>
                          <a
                            href="#"
                            onClick={(e) => { e.preventDefault(); alert(`Downloading ${file.name}...`); }}
                            className="text-slate-400 hover:text-[#6C1D5F] transition-colors p-1"
                          >
                            <Download size={14} />
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Student's Note */}
                {selectedSub.studentNote && (
                  <div>
                    <h3 className="text-[13.5px] font-bold text-slate-700 mb-2">Student's Note</h3>
                    <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-xl text-[13px] text-slate-600 leading-relaxed italic">
                      "{selectedSub.studentNote}"
                    </div>
                  </div>
                )}

                {/* Evaluation Form */}
                <EvaluationForm
                  score={score}
                  maxMarks={assignmentMeta?.maxMarks || 100}
                  feedback={feedback}
                  privateNotes={privateNotes}
                  submitting={submitting}
                  onScoreChange={setScore}
                  onFeedbackChange={setFeedback}
                  onPrivateNotesChange={setPrivateNotes}
                  onSaveDraft={() => executeEvaluation("Under Review")}
                  onReject={handleRequestReject}
                  onRequestRevision={() => executeEvaluation("Revision Needed")}
                  onApprove={() => executeEvaluation("Graded")}
                />

                {/* Previous Attempt History */}
                {Array.isArray(selectedSubDetail?.attemptHistory) && selectedSubDetail.attemptHistory.length > 1 && (
                  <div className="p-5 border border-slate-200 rounded-xl bg-slate-50/40 space-y-3">
                    <h3 className="text-[13.5px] font-bold text-slate-800 flex items-center gap-1.5">
                      <History size={15} className="text-[#6C1D5F]" />
                      Submission Attempt History ({selectedSubDetail.attemptHistory.length} attempts)
                    </h3>
                    <div className="space-y-2.5">
                      {selectedSubDetail.attemptHistory.map((hist) => (
                        <div
                          key={hist.id}
                          className={`p-3.5 rounded-lg border text-xs space-y-1.5 ${
                            hist.id === selectedSub.id
                              ? "bg-white border-[#6C1D5F]/30"
                              : "bg-white/80 border-slate-200"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-800">Attempt #{hist.attempt || 1}</span>
                              <StatusBadge status={hist.status} />
                            </div>
                            <span className="text-slate-400">Submitted: {hist.submittedAt || "—"}</span>
                          </div>
                          {(hist.rejectionReason || hist.feedback) && (
                            <p className="text-slate-600">
                              <span className="font-semibold text-slate-700">
                                {hist.status === "Rejected" ? "Rejection Reason: " : "Feedback: "}
                              </span>
                              {hist.rejectionReason || hist.feedback}
                            </p>
                          )}
                          {(hist.evaluatedAt || hist.evaluatedDate) && (
                            <p className="text-[11px] text-slate-400">
                              Reviewed {hist.evaluatedAt || hist.evaluatedDate}
                              {hist.evaluator ? ` by ${hist.evaluator}` : ""}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-400">
              Select a student to load details.
            </div>
          )}
        </div>
      </div>

      {/* Reject Confirmation Modal */}
      <Dialog open={rejectConfirmOpen} onOpenChange={setRejectConfirmOpen}>
        <DialogContent className="sm:max-w-[460px] bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-700">
              <AlertTriangle size={18} className="shrink-0" />
              Confirm Assignment Rejection
            </DialogTitle>
            <DialogDescription className="text-slate-600 pt-1">
              You are rejecting <span className="font-semibold text-slate-800">{selectedSub?.studentName}</span>&apos;s
              submission for <span className="font-semibold text-slate-800">{selectedSub?.assignmentTitle}</span>.
              The learner will be notified immediately and can review your feedback to resubmit if permitted.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-3 text-xs text-slate-700 space-y-1">
            <p className="font-bold text-rose-800 uppercase tracking-wider text-[10px]">
              Rejection Reason &amp; Feedback
            </p>
            <p className="whitespace-pre-line">{String(feedback || "").trim()}</p>
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRejectConfirmOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => executeEvaluation("Reject")}
              disabled={submitting}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              {submitting ? "Rejecting..." : "Confirm Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </AppLayout>
  );
}
