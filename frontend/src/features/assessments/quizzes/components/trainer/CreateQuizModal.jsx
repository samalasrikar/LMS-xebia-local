import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { X, Plus, Trash2, HelpCircle, FileText, ListOrdered, Send, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/shared/components/ui/dialog";
import assignmentService from "@/features/assessments/assignments/services/assignmentService";
import quizService from "../../services/quizService";
import ScopeSelector from "@/features/assessments/assignments/components/trainer/ScopeSelector";
import SelectBatchesModal from "@/features/assessments/assignments/components/trainer/SelectBatchesModal";
import SelectStudentsModal from "@/features/assessments/assignments/components/trainer/SelectStudentsModal";
import SelectCourseModal from "@/features/assessments/assignments/components/trainer/SelectCourseModal";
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
  const [autoAssign, setAutoAssign] = useState(false);

  // Modals state
  const [isBatchesModalOpen, setIsBatchesModalOpen] = useState(false);
  const [isStudentsModalOpen, setIsStudentsModalOpen] = useState(false);
  const [isCourseModalOpen, setIsCourseModalOpen] = useState(false);

  const [duration, setDuration] = useState(20);
  const [passingMarks, setPassingMarks] = useState(7);
  const [courses, setCourses] = useState([]);
  const [batches, setBatches] = useState([]);
  const [questions, setQuestions] = useState([{ ...EMPTY_QUESTION }]);

  const [fieldErrors, setFieldErrors] = useState({});
  const [validationError, setValidationError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const submittingRef = useRef(false);
  const [initialSnapshot, setInitialSnapshot] = useState("");

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        name,
        description,
        selectedCourse,
        quizStatus,
        scope,
        selectedBatches,
        selectedStudents,
        autoAssign,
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
      autoAssign,
      duration,
      passingMarks,
      questions,
    ]
  );

  useEffect(() => {
    Promise.all([
      assignmentService.getCourses().catch(() => []),
      assignmentService.getBatches().catch(() => []),
    ]).then(([courseList, batchList]) => {
      const list = Array.isArray(courseList) ? courseList : [];
      setCourses(list);
      setBatches(Array.isArray(batchList) ? batchList : []);
      if (list.length > 0) {
        setSelectedCourse((prev) => prev || String(list[0].id));
      }
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    setActiveTab("details");
    setFieldErrors({});
    setValidationError("");
    setShowUnsavedConfirm(false);

    if (isEdit) {
      quizService.getQuizzes().then((allQuizzes) => {
        const quiz = allQuizzes.find((q) => q.id === quizId);
        if (quiz) {
          const loadedQuestions =
            quiz.questions && quiz.questions.length > 0 ? quiz.questions : [{ ...EMPTY_QUESTION }];
          const sc = quiz.scope || "Entire Course";
          const batchVal = quiz.batch || "";
          const loadedBatches =
            sc === "Specific Batches" && batchVal ? batchVal.split(", ") : [];
          const loadedStudents =
            sc === "Individual Students" && batchVal ? batchVal.split(", ") : [];

          setName(quiz.name || "");
          setDescription(quiz.description || "");
          setSelectedCourse(quiz.courseId ? String(quiz.courseId) : "");
          setQuizStatus(quiz.status || "Published");
          setDuration(quiz.duration || 20);
          setPassingMarks(quiz.passingMarks || 7);
          setQuestions(loadedQuestions);
          setScope(sc);
          setSelectedBatches(loadedBatches);
          setSelectedStudents(loadedStudents);
          setAutoAssign(false);

          setInitialSnapshot(
            JSON.stringify({
              name: quiz.name || "",
              description: quiz.description || "",
              selectedCourse: quiz.courseId ? String(quiz.courseId) : "",
              quizStatus: quiz.status || "Published",
              scope: sc,
              selectedBatches: loadedBatches,
              selectedStudents: loadedStudents,
              autoAssign: false,
              duration: quiz.duration || 20,
              passingMarks: quiz.passingMarks || 7,
              questions: loadedQuestions,
            })
          );
        }
      });
    } else {
      const defaultCourseId = courses.length > 0 ? String(courses[0].id) : "";
      const freshQuestions = [{ ...EMPTY_QUESTION }];
      setName("");
      setDescription("");
      setQuizStatus("Published");
      setDuration(20);
      setPassingMarks(7);
      setQuestions(freshQuestions);
      setScope("Entire Course");
      setSelectedBatches([]);
      setSelectedStudents([]);
      setAutoAssign(false);
      if (defaultCourseId) setSelectedCourse(defaultCourseId);

      setInitialSnapshot(
        JSON.stringify({
          name: "",
          description: "",
          selectedCourse: defaultCourseId,
          quizStatus: "Published",
          scope: "Entire Course",
          selectedBatches: [],
          selectedStudents: [],
          autoAssign: false,
          duration: 20,
          passingMarks: 7,
          questions: freshQuestions,
        })
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, quizId, isEdit]);

  const isDirty = Boolean(
    isOpen && initialSnapshot && currentSnapshot !== initialSnapshot
  );

  const handleRequestClose = () => {
    if (submitting) return;
    if (isDirty) {
      setShowUnsavedConfirm(true);
    } else {
      onClose();
    }
  };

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
    [name, selectedCourse, duration, questions]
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
      onSave();
      onClose();
    } catch (e) {
      const msg = e.response?.data?.data || "An error occurred while saving. Please try again.";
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

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          if (showUnsavedConfirm) {
            setShowUnsavedConfirm(false);
            return;
          }
          handleRequestClose();
        }
      }}
    >
      <DialogContent className="relative w-[95vw] md:w-[860px] max-w-full max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-200 p-0">
          {/* Header + Compact Tabs */}
          <div className="px-6 pt-5 pb-0 border-b border-slate-100 bg-slate-50/40 shrink-0 space-y-3">
            <div className="flex justify-between items-center">
              <div>
                <h1 className="text-base font-bold text-slate-800 tracking-tight flex items-center gap-2">
                  <HelpCircle size={18} className="text-[#6C1D5F]" />
                  {isEdit ? "Edit Assessment Quiz" : "Create New Assessment Quiz"}
                </h1>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Configure quiz parameters and manage questions cleanly across tabs.
                </p>
              </div>
              <Button
                type="button"
                onClick={handleRequestClose}
                variant="ghost"
                size="icon-xs"
                className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Close modal"
              >
                <X size={18} />
              </Button>
            </div>

            <FormTabs
              tabs={tabs}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              variant="underline"
              idPrefix="quiz"
              ariaLabel="Quiz modal sections"
            />
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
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
                        if (field === "scope") setScope(value);
                      }}
                      selectedBatches={selectedBatches}
                      selectedStudents={selectedStudents}
                      autoAssign={autoAssign}
                      onOpenBatchesModal={() => setIsBatchesModalOpen(true)}
                      onOpenStudentsModal={() => setIsStudentsModalOpen(true)}
                      onOpenCourseModal={() => setIsCourseModalOpen(true)}
                    />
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
          </div>

          {/* Footer Actions */}
          <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <span className="text-[11.5px] font-medium text-slate-500 flex items-center gap-2">
              <span
                className={cn(
                  "w-2 h-2 rounded-full",
                  isDirty ? "bg-amber-500" : "bg-emerald-500"
                )}
              />
              {isDirty ? "Unsaved edits" : isEdit ? "Editing quiz" : "New quiz"}
            </span>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                onClick={handleRequestClose}
                variant="outline"
                disabled={submitting}
                className="px-4 border border-slate-200 text-slate-600 bg-white hover:bg-slate-50 text-xs font-semibold h-9 cursor-pointer"
              >
                Cancel
              </Button>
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
            </div>
          </div>

          {showUnsavedConfirm && (
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="quiz-unsaved-title"
              aria-describedby="quiz-unsaved-desc"
              className="absolute inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
            >
              <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-[400px] w-full p-5 space-y-4 text-left">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <AlertTriangle size={18} />
                  </div>
                  <div>
                    <h3 id="quiz-unsaved-title" className="text-[14.5px] font-bold text-slate-800">
                      Discard unsaved changes?
                    </h3>
                    <p id="quiz-unsaved-desc" className="text-xs text-slate-500 mt-1 leading-relaxed">
                      You have unsaved changes on this quiz. If you close now, your edits will be lost.
                    </p>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowUnsavedConfirm(false)}
                    className="text-xs font-semibold cursor-pointer h-8 px-3.5"
                  >
                    Keep Editing
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setShowUnsavedConfirm(false);
                      onClose();
                    }}
                    className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer h-8 px-4"
                  >
                    Discard & Leave
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>

        {isBatchesModalOpen && (
          <SelectBatchesModal
            isOpen={isBatchesModalOpen}
            onClose={() => setIsBatchesModalOpen(false)}
            selectedBatches={selectedBatches}
            courseId={selectedCourse}
            courseTitle={courses.find((c) => String(c.id) === String(selectedCourse))?.title}
            onApply={(nextBatches) => setSelectedBatches(nextBatches)}
          />
        )}
        {isStudentsModalOpen && (
          <SelectStudentsModal
            isOpen={isStudentsModalOpen}
            onClose={() => setIsStudentsModalOpen(false)}
            selectedStudents={selectedStudents}
            courseId={selectedCourse}
            courseTitle={courses.find((c) => String(c.id) === String(selectedCourse))?.title}
            onApply={(students) => setSelectedStudents(students)}
          />
        )}
        {isCourseModalOpen && (
          <SelectCourseModal
            isOpen={isCourseModalOpen}
            onClose={() => setIsCourseModalOpen(false)}
            autoAssign={autoAssign}
            onApply={(val) => setAutoAssign(val)}
          />
        )}
      </Dialog>
  );
}
