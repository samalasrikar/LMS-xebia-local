import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Plus, Trash2, HelpCircle, FileText, ListOrdered, Send, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import assignmentService from "@/features/assessments/assignments/services/assignmentService";
import quizService from "../../services/quizService";
import ScopeSelector from "@/features/assessments/assignments/components/trainer/ScopeSelector";
import SelectBatchesModal from "@/features/assessments/assignments/components/trainer/SelectBatchesModal";
import SelectStudentsModal from "@/features/assessments/assignments/components/trainer/SelectStudentsModal";
import UnsavedChangesDialog from "@/shared/components/form/UnsavedChangesDialog";
import { getApiErrorMessage } from "@/shared/utils/apiError";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Textarea } from "@/shared/components/ui/textarea";
import { Spinner } from "@/shared/components/ui/spinner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import { FormTabs, FormTabPanel, FieldError } from "@/shared/components/form/FormTabs";
import useTabStepNavigation from "@/shared/hooks/useTabStepNavigation";
import { cn } from "@/lib/utils";

const EMPTY_QUESTION = {
  question: "",
  optionA: "",
  optionB: "",
  optionC: "",
  optionD: "",
  correctAnswer: "A",
};

const QUIZ_TABS = [
  { id: "details", label: "Quiz Information", icon: FileText },
  { id: "questions", label: "Questionnaire", icon: ListOrdered },
];

function parseCommaTokens(raw) {
  if (!raw) return [];
  return String(raw)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeQuestion(q) {
  return {
    question: String(q?.question ?? ""),
    optionA: String(q?.optionA ?? ""),
    optionB: String(q?.optionB ?? ""),
    optionC: String(q?.optionC ?? ""),
    optionD: String(q?.optionD ?? ""),
    correctAnswer: String(q?.correctAnswer ?? "A") || "A",
  };
}

function buildQuizSnapshot({
  name,
  description,
  selectedCourse,
  quizStatus,
  scope,
  selectedBatches,
  selectedStudents,
  duration,
  passingMarks,
  questions,
}) {
  const canonicalScope = scope || "Entire Course";
  return JSON.stringify({
    name: String(name ?? ""),
    description: String(description ?? ""),
    selectedCourse: String(selectedCourse ?? ""),
    quizStatus: String(quizStatus || "Published"),
    scope: canonicalScope,
    selectedBatches:
      canonicalScope === "Specific Batches"
        ? [...(selectedBatches || [])].map(String).filter(Boolean).sort()
        : [],
    selectedStudents:
      canonicalScope === "Individual Students"
        ? [...(selectedStudents || [])].map(String).filter(Boolean).sort()
        : [],
    duration: Number(duration) || 0,
    passingMarks: Number(passingMarks) || 0,
    questions: (questions || []).map(normalizeQuestion),
  });
}

export default function CreateQuizModal({ isOpen, onClose, quizId, onSave }) {
  const isEdit = Boolean(quizId);
  const [activeTab, setActiveTab] = useState("details");

  // Basic info states
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedCourse, setSelectedCourse] = useState("");
  const [quizStatus, setQuizStatus] = useState("Published");

  // Scope states
  const [scope, setScope] = useState("Entire Course");
  const [selectedBatches, setSelectedBatches] = useState([]);
  const [selectedStudents, setSelectedStudents] = useState([]);

  // Child modals state
  const [isBatchesModalOpen, setIsBatchesModalOpen] = useState(false);
  const [isStudentsModalOpen, setIsStudentsModalOpen] = useState(false);

  const [duration, setDuration] = useState(20);
  const [passingMarks, setPassingMarks] = useState(7);
  const [courses, setCourses] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loadingModal, setLoadingModal] = useState(false);
  const [questions, setQuestions] = useState([{ ...EMPTY_QUESTION }]);

  const [fieldErrors, setFieldErrors] = useState({});
  const [validationError, setValidationError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const submittingRef = useRef(false);
  const childClosedAtRef = useRef(0);
  const [initialSnapshot, setInitialSnapshot] = useState("");

  const markChildOverlayClosed = useCallback(() => {
    childClosedAtRef.current = Date.now();
  }, []);

  const currentSnapshot = useMemo(
    () =>
      buildQuizSnapshot({
        name,
        description,
        selectedCourse,
        quizStatus,
        scope,
        selectedBatches,
        selectedStudents,
        duration,
        passingMarks,
        questions,
      }),
    [
      name,
      description,
      selectedCourse,
      quizStatus,
      scope,
      selectedBatches,
      selectedStudents,
      duration,
      passingMarks,
      questions,
    ]
  );

  useEffect(() => {
    if (!isOpen) {
      setShowUnsavedConfirm(false);
      setIsBatchesModalOpen(false);
      setIsStudentsModalOpen(false);
      setInitialSnapshot("");
      setFieldErrors({});
      setValidationError("");
      setLoadingModal(false);
      return;
    }

    let active = true;
    setActiveTab("details");
    setFieldErrors({});
    setValidationError("");
    setShowUnsavedConfirm(false);
    setInitialSnapshot("");
    setLoadingModal(true);

    const loadForm = async () => {
      try {
        const [courseList, batchList, quizObj] = await Promise.all([
          assignmentService.getCourses().catch(() => []),
          assignmentService.getBatches().catch(() => []),
          isEdit && quizId
            ? quizService.getQuizById(quizId).catch(async () => {
                const all = await quizService.getQuizzes().catch(() => []);
                return Array.isArray(all) ? all.find((q) => q.id === quizId) : null;
              })
            : Promise.resolve(null),
        ]);

        if (!active) return;

        const normalizedCourses = Array.isArray(courseList) ? courseList : [];
        const normalizedBatches = Array.isArray(batchList) ? batchList : [];
        setCourses(normalizedCourses);
        setBatches(normalizedBatches);

        if (isEdit && quizObj) {
          const loadedQuestions =
            Array.isArray(quizObj.questions) && quizObj.questions.length > 0
              ? quizObj.questions.map(normalizeQuestion)
              : [{ ...EMPTY_QUESTION }];
          const sc = quizObj.scope || "Entire Course";
          const tokens = parseCommaTokens(quizObj.batch);
          const loadedBatches = sc === "Specific Batches" ? tokens : [];
          const loadedStudents = sc === "Individual Students" ? tokens : [];
          const loadedCourseId = quizObj.courseId ? String(quizObj.courseId) : "";
          const loadedStatus = quizObj.status || "Published";
          const loadedDuration = quizObj.duration ?? 20;
          const loadedPassing = quizObj.passingMarks ?? 7;
          const loadedName = quizObj.name || "";
          const loadedDescription = quizObj.description || "";

          setName(loadedName);
          setDescription(loadedDescription);
          setSelectedCourse(loadedCourseId);
          setQuizStatus(loadedStatus);
          setDuration(loadedDuration);
          setPassingMarks(loadedPassing);
          setQuestions(loadedQuestions);
          setScope(sc);
          setSelectedBatches(loadedBatches);
          setSelectedStudents(loadedStudents);

          setInitialSnapshot(
            buildQuizSnapshot({
              name: loadedName,
              description: loadedDescription,
              selectedCourse: loadedCourseId,
              quizStatus: loadedStatus,
              scope: sc,
              selectedBatches: loadedBatches,
              selectedStudents: loadedStudents,
              duration: loadedDuration,
              passingMarks: loadedPassing,
              questions: loadedQuestions,
            })
          );
        } else {
          const defaultCourseId = normalizedCourses.length > 0 ? String(normalizedCourses[0].id) : "";
          const freshQuestions = [{ ...EMPTY_QUESTION }];
          setName("");
          setDescription("");
          setSelectedCourse(defaultCourseId);
          setQuizStatus("Published");
          setDuration(20);
          setPassingMarks(7);
          setQuestions(freshQuestions);
          setScope("Entire Course");
          setSelectedBatches([]);
          setSelectedStudents([]);

          setInitialSnapshot(
            buildQuizSnapshot({
              name: "",
              description: "",
              selectedCourse: defaultCourseId,
              quizStatus: "Published",
              scope: "Entire Course",
              selectedBatches: [],
              selectedStudents: [],
              duration: 20,
              passingMarks: 7,
              questions: freshQuestions,
            })
          );
        }
      } finally {
        if (active) setLoadingModal(false);
      }
    };

    loadForm();
    return () => {
      active = false;
    };
  }, [isOpen, quizId, isEdit]);

  const isDirty = Boolean(
    isOpen && !loadingModal && initialSnapshot && currentSnapshot !== initialSnapshot
  );

  const handleRequestClose = () => {
    if (submitting || hasChildOverlay) return;
    if (Date.now() - childClosedAtRef.current < 200) return;
    if (isDirty) {
      setShowUnsavedConfirm(true);
    } else {
      onClose();
    }
  };

  const handleScopeChange = useCallback((nextScope) => {
    setScope(nextScope);
    setValidationError("");
    setFieldErrors((prev) => {
      if (!prev.scope) return prev;
      const next = { ...prev };
      delete next.scope;
      return next;
    });
    if (nextScope === "Entire Course") {
      setSelectedBatches([]);
      setSelectedStudents([]);
    } else if (nextScope === "Specific Batches") {
      setSelectedStudents([]);
    } else if (nextScope === "Individual Students") {
      setSelectedBatches([]);
    }
  }, []);

  const handleAddQuestion = () => {
    setQuestions((prev) => [...prev, { ...EMPTY_QUESTION }]);
  };

  const handleRemoveQuestion = (index) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleQuestionChange = (index, field, value) => {
    setQuestions((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
    setFieldErrors((prev) => {
      const key = `q-${index}-${field}`;
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setValidationError("");
  };

  const validateQuiz = useCallback(
    (targetStatus) => {
      const errors = {};
      if (!name.trim()) {
        errors.name = "Quiz Name is required.";
      }
      if (!selectedCourse) {
        errors.course = "Please select an assigned course.";
      }
      if (!duration || Number(duration) < 1) {
        errors.duration = "Duration must be at least 1 minute.";
      }
      if (scope === "Specific Batches" && selectedBatches.length === 0) {
        errors.scope = "Please select at least one batch for Specific Batches scope.";
      }
      if (scope === "Individual Students" && selectedStudents.length === 0) {
        errors.scope = "Please select at least one learner for Individual Students scope.";
      }

      if (targetStatus === "Published") {
        questions.forEach((q, idx) => {
          if (!q.question?.trim()) errors[`q-${idx}-question`] = "Question prompt is required.";
          if (!q.optionA?.trim()) errors[`q-${idx}-optionA`] = "Option A is required.";
          if (!q.optionB?.trim()) errors[`q-${idx}-optionB`] = "Option B is required.";
          if (!q.optionC?.trim()) errors[`q-${idx}-optionC`] = "Option C is required.";
          if (!q.optionD?.trim()) errors[`q-${idx}-optionD`] = "Option D is required.";
        });
      }

      return errors;
    },
    [name, selectedCourse, duration, scope, selectedBatches, selectedStudents, questions]
  );

  const tabErrors = useMemo(() => {
    let detailsCount = 0;
    let questionsCount = 0;
    Object.keys(fieldErrors).forEach((k) => {
      if (k.startsWith("q-")) questionsCount += 1;
      else detailsCount += 1;
    });
    return { details: detailsCount, questions: questionsCount };
  }, [fieldErrors]);

  const { isFirstStep, isLastStep, goPrevious, goNext } = useTabStepNavigation({
    tabs: QUIZ_TABS,
    activeTab,
    setActiveTab,
    validateAll: () => validateQuiz(quizStatus),
    getTabForField: (field) => (field.startsWith("q-") ? "questions" : "details"),
    setFieldErrors,
    onInvalidSection: (msg) => {
      setValidationError(msg);
      toast.error(msg);
    },
    submitting,
  });

  const handleSubmit = async (statusOverride) => {
    if (submittingRef.current) return;

    const effectiveStatus = statusOverride || quizStatus || "Published";
    const errors = validateQuiz(effectiveStatus);
    setFieldErrors(errors);
    setValidationError("");

    const errorKeys = Object.keys(errors);
    if (errorKeys.length > 0) {
      const hasDetailsErr = errorKeys.some((k) => !k.startsWith("q-"));
      const firstTab = hasDetailsErr ? "details" : "questions";
      setActiveTab(firstTab);
      const firstKey = errorKeys.find((k) => (firstTab === "details" ? !k.startsWith("q-") : k.startsWith("q-")));
      setValidationError(errors[firstKey]);
      return;
    }

    const courseObj = courses.find((c) => String(c.id) === String(selectedCourse));
    const courseTitle = courseObj ? courseObj.title : "";

    let batchVal = "";
    if (scope === "Specific Batches") {
      batchVal = selectedBatches.length > 0 ? selectedBatches.join(", ") : "";
    } else if (scope === "Individual Students") {
      batchVal = selectedStudents.length > 0 ? selectedStudents.join(", ") : "";
    }

    const quizData = {
      name: name.trim(),
      description: description.trim(),
      courseId: selectedCourse,
      course: courseTitle,
      module: "",
      submodule: "",
      batch: batchVal,
      scope,
      duration: Number(duration),
      passingMarks: Number(passingMarks),
      questions,
      status: effectiveStatus,
    };

    submittingRef.current = true;
    setSubmitting(true);
    try {
      if (isEdit) {
        await quizService.updateQuiz(quizId, quizData);
        toast.success("Quiz updated successfully.");
      } else {
        await quizService.createQuiz(quizData);
        toast.success(
          effectiveStatus === "Draft" ? "Quiz draft saved." : "Quiz created successfully."
        );
      }
      setInitialSnapshot(currentSnapshot);
      onSave();
      onClose();
    } catch (e) {
      const msg = getApiErrorMessage(e, "An error occurred while saving. Please try again.");
      setValidationError(msg);
      toast.error(msg);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const tabs = QUIZ_TABS.map((t) => ({
    ...t,
    badge: t.id === "questions" ? questions.length : undefined,
    errorCount: tabErrors[t.id] || 0,
    hasError: (tabErrors[t.id] || 0) > 0,
  }));

  const hasChildOverlay =
    showUnsavedConfirm || isBatchesModalOpen || isStudentsModalOpen;

  return (
    <>
      <Dialog
        open={isOpen}
        modal={!hasChildOverlay}
        onOpenChange={(open) => {
          if (!open) {
            handleRequestClose();
          }
        }}
      >
        <DialogContent
          size="2xl"
          showCloseButton={!submitting}
          preventOutsideClose={submitting || hasChildOverlay}
          onFocusOutside={(e) => {
            if (hasChildOverlay || Date.now() - childClosedAtRef.current < 200) {
              e.preventDefault();
            }
          }}
          onEscapeKeyDown={(e) => {
            if (submitting || hasChildOverlay || Date.now() - childClosedAtRef.current < 200) {
              e.preventDefault();
            }
          }}
          className="p-0 gap-0 overflow-hidden bg-white"
        >
          {/* Fixed Header + Compact Tabs */}
          <DialogHeader className="px-6 pt-5 pb-0 pr-12 border-b border-slate-100 bg-slate-50/50 space-y-3">
            <div>
              <DialogTitle className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <HelpCircle size={18} className="text-[#6C1D5F] shrink-0" />
                {isEdit ? "Edit Assessment Quiz" : "Create New Assessment Quiz"}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-0.5">
                Configure quiz parameters and manage questions cleanly across tabs.
              </DialogDescription>
            </div>

            <FormTabs
              tabs={tabs}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              variant="underline"
              idPrefix="quiz"
              ariaLabel="Quiz modal sections"
            />
          </DialogHeader>

          {/* Single Scrollable Body */}
          <DialogBody className="px-6 py-5 space-y-4 bg-white">
            {validationError && (
              <div
                role="alert"
                className="p-3 bg-rose-50 text-rose-700 text-xs font-semibold rounded-lg border border-rose-200"
              >
                {validationError}
              </div>
            )}

            {/* Tab 1: Quiz Information */}
            <FormTabPanel id="details" activeTab={activeTab} idPrefix="quiz">
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600">
                      Quiz Name <span className="text-rose-500">*</span>
                    </label>
                    <Input
                      type="text"
                      placeholder="e.g. Docker Containerization Basics"
                      aria-invalid={Boolean(fieldErrors.name)}
                      className={cn(
                        "w-full px-3.5 bg-slate-50 border border-slate-200 focus:bg-white rounded-lg text-xs h-9 text-slate-800",
                        fieldErrors.name && "border-rose-400"
                      )}
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setFieldErrors((prev) => {
                          const next = { ...prev };
                          delete next.name;
                          return next;
                        });
                        setValidationError("");
                      }}
                    />
                    <FieldError message={fieldErrors.name} />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600">
                      Course <span className="text-rose-500">*</span>
                    </label>
                    <Select
                      value={selectedCourse}
                      onValueChange={(nextCourseId) => {
                        setSelectedCourse(nextCourseId);
                        const allowedBatchIds = new Set(
                          batches
                            .filter(
                              (b) =>
                                (b.courseIds || []).some((cid) => String(cid) === String(nextCourseId)) ||
                                (b.courses || []).some((c) => String(c.id) === String(nextCourseId))
                            )
                            .map((b) => b.id)
                        );
                        setSelectedBatches((prev) => prev.filter((id) => allowedBatchIds.has(id)));
                        setSelectedStudents([]);
                        setFieldErrors((prev) => {
                          const next = { ...prev };
                          delete next.course;
                          return next;
                        });
                      }}
                      disabled={courses.length === 0}
                    >
                      <SelectTrigger className="w-full px-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 h-9 font-semibold">
                        <SelectValue placeholder={courses.length === 0 ? "No assigned courses" : "Select Course"} />
                      </SelectTrigger>
                      <SelectContent>
                        {courses.map((c) => (
                          <SelectItem key={c.id} value={String(c.id)}>
                            {c.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError message={fieldErrors.course} />
                  </div>

                  <div className="md:col-span-2">
                    <ScopeSelector
                      scope={scope}
                      onChange={(field, value) => {
                        if (field === "scope") handleScopeChange(value);
                      }}
                      selectedBatches={selectedBatches}
                      selectedStudents={selectedStudents}
                      batches={batches}
                      onOpenBatchesModal={() => setIsBatchesModalOpen(true)}
                      onOpenStudentsModal={() => setIsStudentsModalOpen(true)}
                    />
                    <FieldError message={fieldErrors.scope} />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600">Duration (mins)</label>
                    <Input
                      type="number"
                      min="1"
                      className={cn(
                        "w-full px-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 h-9",
                        fieldErrors.duration && "border-rose-400"
                      )}
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                    />
                    <FieldError message={fieldErrors.duration} />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600">Passing Marks</label>
                    <Input
                      type="number"
                      min="1"
                      className="w-full px-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 h-9"
                      value={passingMarks}
                      onChange={(e) => setPassingMarks(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600">Description</label>
                  <Textarea
                    placeholder="Briefly state the goal of this assessment..."
                    rows={3}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 focus:bg-white rounded-lg text-xs text-slate-800 resize-none"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
              </div>
            </FormTabPanel>

            {/* Tab 2: Questionnaire Builder */}
            <FormTabPanel id="questions" activeTab={activeTab} idPrefix="quiz">
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold text-slate-600">
                    {questions.length} question{questions.length === 1 ? "" : "s"} in quiz
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAddQuestion}
                    className="px-3.5 border-[#6C1D5F] hover:bg-[#6C1D5F]/5 text-[#6C1D5F] text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer h-8"
                  >
                    <Plus size={14} /> Add Question
                  </Button>
                </div>

                <div className="space-y-4">
                  {questions.map((q, idx) => (
                    <div
                      key={idx}
                      className="p-4 border border-slate-200 rounded-xl bg-slate-50/40 space-y-3"
                    >
                      <div className="flex justify-between items-center">
                        <span className="text-[11px] font-bold text-slate-700">
                          Question #{idx + 1}
                        </span>
                        {questions.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => handleRemoveQuestion(idx)}
                            className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 cursor-pointer h-7"
                            aria-label={`Remove question ${idx + 1}`}
                          >
                            <Trash2 size={14} />
                          </Button>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-500">
                          Question Prompt
                        </label>
                        <Input
                          type="text"
                          placeholder="Enter the question statement..."
                          className={cn(
                            "w-full px-3.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 h-9",
                            fieldErrors[`q-${idx}-question`] && "border-rose-400"
                          )}
                          value={q.question}
                          onChange={(e) => handleQuestionChange(idx, "question", e.target.value)}
                        />
                        <FieldError message={fieldErrors[`q-${idx}-question`]} />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {["A", "B", "C", "D"].map((opt) => (
                          <div key={opt} className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-500">
                              Option {opt}
                            </label>
                            <Input
                              type="text"
                              placeholder={`Option ${opt}`}
                              className={cn(
                                "w-full px-3.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 h-9",
                                fieldErrors[`q-${idx}-option${opt}`] && "border-rose-400"
                              )}
                              value={q[`option${opt}`]}
                              onChange={(e) =>
                                handleQuestionChange(idx, `option${opt}`, e.target.value)
                              }
                            />
                            <FieldError message={fieldErrors[`q-${idx}-option${opt}`]} />
                          </div>
                        ))}
                      </div>

                      <div className="sm:w-1/3 space-y-1">
                        <label className="text-[11px] font-semibold text-slate-500">
                          Correct Answer
                        </label>
                        <Select
                          value={q.correctAnswer}
                          onValueChange={(val) => handleQuestionChange(idx, "correctAnswer", val)}
                        >
                          <SelectTrigger className="w-full px-3 bg-white border border-slate-200 rounded-lg text-xs h-8 font-semibold">
                            <SelectValue placeholder="Option A" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="A">Option A</SelectItem>
                            <SelectItem value="B">Option B</SelectItem>
                            <SelectItem value="C">Option C</SelectItem>
                            <SelectItem value="D">Option D</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </FormTabPanel>
          </DialogBody>

          {/* Pinned Footer Actions */}
          <DialogFooter className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 flex-wrap sm:justify-between">
            <span className="text-[11.5px] font-medium text-slate-500 flex items-center gap-2">
              <span
                className={cn(
                  "w-2 h-2 rounded-full",
                  isDirty ? "bg-amber-500" : "bg-emerald-500"
                )}
              />
              {isDirty ? "Unsaved edits" : isEdit ? "Editing quiz" : "New quiz"}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={handleRequestClose}
                variant="outline"
                disabled={submitting}
                className="px-4 border border-slate-200 text-slate-600 bg-white hover:bg-slate-50 text-xs font-semibold h-9 cursor-pointer"
              >
                Cancel
              </Button>
              {!isFirstStep && (
                <Button
                  type="button"
                  onClick={goPrevious}
                  variant="outline"
                  disabled={submitting}
                  className="px-4 border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 text-xs font-semibold h-9 cursor-pointer"
                >
                  <ChevronLeft size={14} className="mr-1 -ml-0.5" />
                  Previous
                </Button>
              )}
              {isLastStep ? (
                <>
                  <Button
                    type="button"
                    onClick={() => handleSubmit("Draft")}
                    variant="outline"
                    disabled={submitting}
                    className="px-4 border-[#6C1D5F]/35 text-[#6C1D5F] hover:bg-[#6C1D5F]/5 text-xs font-semibold h-9 cursor-pointer"
                  >
                    Save Draft
                  </Button>
                  {isEdit && quizStatus !== "Published" && (
                    <Button
                      type="button"
                      onClick={() => handleSubmit("Published")}
                      disabled={submitting}
                      className="px-4 bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold h-9 cursor-pointer"
                    >
                      <Send size={12} className="mr-1.5" />
                      Publish Quiz
                    </Button>
                  )}
                  <Button
                    type="button"
                    onClick={() => handleSubmit(isEdit ? null : "Published")}
                    disabled={submitting}
                    className="px-5 bg-[#6C1D5F] text-white hover:bg-[#4A1E47] text-xs font-bold shadow-sm h-9 cursor-pointer"
                  >
                    {submitting && <Spinner className="w-3.5 h-3.5 text-white mr-1.5" />}
                    {!submitting && <Send size={12} className="mr-1.5" />}
                    {submitting ? "Saving..." : isEdit ? "Save Changes" : "Publish Quiz"}
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  onClick={goNext}
                  disabled={submitting}
                  className="px-5 bg-[#6C1D5F] text-white hover:bg-[#4A1E47] text-xs font-bold shadow-sm h-9 cursor-pointer"
                >
                  Next
                  <ChevronRight size={14} className="ml-1 -mr-0.5" />
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UnsavedChangesDialog
        open={showUnsavedConfirm}
        onKeepEditing={() => {
          markChildOverlayClosed();
          setShowUnsavedConfirm(false);
        }}
        onDiscard={() => {
          markChildOverlayClosed();
          setShowUnsavedConfirm(false);
          onClose();
        }}
        description="You have unsaved changes on this quiz. If you close now, your edits will be lost."
      />

      {isBatchesModalOpen && (
        <SelectBatchesModal
          isOpen={isBatchesModalOpen}
          onClose={() => {
            markChildOverlayClosed();
            setIsBatchesModalOpen(false);
          }}
          selectedBatches={selectedBatches}
          courseId={selectedCourse}
          courseTitle={courses.find((c) => String(c.id) === String(selectedCourse))?.title}
          onApply={(nextBatches) => {
            setSelectedBatches(nextBatches);
            setFieldErrors((prev) => {
              if (!prev.scope) return prev;
              const next = { ...prev };
              delete next.scope;
              return next;
            });
          }}
        />
      )}
      {isStudentsModalOpen && (
        <SelectStudentsModal
          isOpen={isStudentsModalOpen}
          onClose={() => {
            markChildOverlayClosed();
            setIsStudentsModalOpen(false);
          }}
          selectedStudents={selectedStudents}
          courseId={selectedCourse}
          courseTitle={courses.find((c) => String(c.id) === String(selectedCourse))?.title}
          onApply={(students) => {
            setSelectedStudents(students);
            setFieldErrors((prev) => {
              if (!prev.scope) return prev;
              const next = { ...prev };
              delete next.scope;
              return next;
            });
          }}
        />
      )}
    </>
  );
}
