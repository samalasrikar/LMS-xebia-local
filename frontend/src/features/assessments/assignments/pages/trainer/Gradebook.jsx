import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "@/app/layouts/AppLayout";
import assignmentService from "../../services/assignmentService";
import quizService from "../../../quizzes/services/quizService";
import ViewResultsModal from "../../../quizzes/components/trainer/ViewResultsModal";
import DeleteDialog from "@/shared/components/DeleteDialog";
import { Download } from "lucide-react";
// xlsx is dynamically imported at export time to avoid adding ~800 kB to the initial bundle

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import { Button } from "@/shared/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";

import PageHeader from "../../components/shared/PageHeader";
import StatsCard from "../../components/shared/StatsCard";
import SearchToolbar from "../../components/shared/SearchToolbar";
import GradebookTable from "../../components/trainer/GradebookTable";

function getGradeLetter(percentage) {
  if (percentage === null || percentage === undefined) return "-";
  if (percentage >= 90) return "A";
  if (percentage >= 80) return "B";
  if (percentage >= 70) return "C";
  if (percentage >= 60) return "D";
  return "F";
}

function resolveBatchLabel(student, fallbackBatch) {
  if (Array.isArray(student?.batches) && student.batches.length > 0) {
    return student.batches[0].name || student.batches[0].id || fallbackBatch || "—";
  }
  if (student?.batch && student.batch.trim() && student.batch !== "Unassigned") {
    return student.batch.trim();
  }
  return fallbackBatch || "—";
}

function resolveTargetStudents(item, batches, students) {
  const scope = (item?.scope || "").trim();
  if (!students.length) return [];

  if (scope === "Individual Students") {
    const tokens = String(item?.batch || "")
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (!tokens.length) return [];
    const tokenSet = new Set(tokens);
    return students.filter(
      (s) =>
        (s.id && tokenSet.has(s.id.toLowerCase())) ||
        (s.name && tokenSet.has(s.name.trim().toLowerCase()))
    );
  }

  if (scope === "Specific Batches") {
    const batchTokens = new Set(
      [
        item?.batchId,
        ...String(item?.batch || "")
          .split(",")
          .map((t) => t.trim()),
      ]
        .filter(Boolean)
        .map((t) => t.toLowerCase())
    );
    if (!batchTokens.size) return [];

    const matchedStudentIds = new Set();
    batches.forEach((b) => {
      const idMatch = b.id && batchTokens.has(b.id.toLowerCase());
      const nameMatch = b.name && batchTokens.has(b.name.trim().toLowerCase());
      const titleMatch = b.title && batchTokens.has(b.title.trim().toLowerCase());
      if (idMatch || nameMatch || titleMatch) {
        (b.studentIds || []).forEach((sid) => matchedStudentIds.add(sid));
      }
    });

    return students.filter((s) => {
      if (s.id && matchedStudentIds.has(s.id)) return true;
      if (s.batch && batchTokens.has(s.batch.trim().toLowerCase())) return true;
      return (s.batches || []).some(
        (sb) =>
          (sb.id && batchTokens.has(sb.id.toLowerCase())) ||
          (sb.name && batchTokens.has(sb.name.trim().toLowerCase()))
      );
    });
  }

  // Entire Course or default scope
  const targetCourseId = item?.courseId !== null && item?.courseId !== undefined ? String(item.courseId) : "";
  const targetCourseTitle = (item?.course || "").trim().toLowerCase();
  return students.filter((s) => {
    const enrolled = s.assignedCourses || [];
    if (targetCourseId && enrolled.some((c) => String(c.id) === targetCourseId)) {
      return true;
    }
    if (targetCourseTitle) {
      if (enrolled.some((c) => (c.title || "").trim().toLowerCase() === targetCourseTitle)) {
        return true;
      }
      return (s.courses || []).some((title) => title.trim().toLowerCase() === targetCourseTitle);
    }
    return false;
  });
}

function normalizeGradebookStatus(status) {
  if (!status) return "Other";
  if (status === "Submitted" || status === "Pending" || status === "Late Submitted") {
    return "Needs Grading";
  }
  return status;
}

export default function Gradebook() {
  const navigate = useNavigate();

  const [submissions, setSubmissions] = useState([]);
  const [quizAttempts, setQuizAttempts] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [batches, setBatches] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState("all");
  const [selectedType, setSelectedType] = useState("All Types");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBatch, setSelectedBatch] = useState("All Batches");
  const [selectedStatus, setSelectedStatus] = useState("All Statuses");
  const [selectedAssignment, setSelectedAssignment] = useState("All Assessments");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [activeQuizResultsId, setActiveQuizResultsId] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      assignmentService.getSubmissions().catch(() => []),
      quizService.getAllQuizResults().catch(() => []),
      assignmentService.getAssignments().catch(() => []),
      quizService.getQuizzes().catch(() => []),
      assignmentService.getBatches().catch(() => []),
      assignmentService.getStudents().catch(() => []),
    ])
      .then(([subsData, quizResultsData, assignsData, quizzesData, batchesData, studentsData]) => {
        if (!active) return;
        setSubmissions(Array.isArray(subsData) ? subsData : []);
        setQuizAttempts(Array.isArray(quizResultsData) ? quizResultsData : []);
        setAssignments(Array.isArray(assignsData) ? assignsData : []);
        setQuizzes(Array.isArray(quizzesData) ? quizzesData : []);
        setBatches(Array.isArray(batchesData) ? batchesData : []);
        setStudents(Array.isArray(studentsData) ? studentsData : []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const studentsById = useMemo(() => {
    const map = new Map();
    students.forEach((s) => {
      if (s?.id) map.set(s.id, s);
    });
    return map;
  }, [students]);

  const assignmentsById = useMemo(() => {
    const map = new Map();
    assignments.forEach((a) => {
      if (a?.id) map.set(a.id, a);
    });
    return map;
  }, [assignments]);

  const allRecords = useMemo(() => {
    const records = [];
    const seenAssignmentKeys = new Set();
    const seenQuizKeys = new Set();

    // 1. Assignment submissions
    submissions.forEach((s) => {
      const assign = s.assignmentId ? assignmentsById.get(s.assignmentId) : null;
      const student = s.studentId ? studentsById.get(s.studentId) : null;
      const maxScore = assign?.maxMarks && Number(assign.maxMarks) > 0 ? Number(assign.maxMarks) : 100;
      const score = s.score !== null && s.score !== undefined ? Number(s.score) : null;
      const percentage = score !== null ? Math.round((score / maxScore) * 100) : null;

      if (s.assignmentId && s.studentId) {
        seenAssignmentKeys.add(`${s.assignmentId}::${s.studentId}`);
      }

      records.push({
        id: s.id,
        recordType: "assignment",
        isPendingRow: false,
        assignmentId: s.assignmentId,
        assignmentTitle: s.assignmentTitle || assign?.title || "Untitled Assignment",
        course: assign?.course || "",
        studentId: s.studentId,
        studentName: s.studentName || student?.name || s.studentId || "Learner",
        batch: s.batch && s.batch !== s.studentId ? s.batch : resolveBatchLabel(student, s.batch),
        score,
        maxScore,
        percentage,
        submittedAt: s.submittedAt || "Submitted",
        dueDate: assign?.dueDate || "",
        status: s.status || "Submitted",
      });
    });

    // 2. Completed quiz attempts
    quizAttempts.forEach((att) => {
      const student = att.studentId ? studentsById.get(att.studentId) : null;
      const maxScore = att.maxScore && Number(att.maxScore) > 0 ? Number(att.maxScore) : 100;
      const score = att.score !== null && att.score !== undefined ? Number(att.score) : null;
      const percentage =
        att.percentage !== null && att.percentage !== undefined
          ? Number(att.percentage)
          : score !== null
          ? Math.round((score / maxScore) * 100)
          : null;

      if (att.quizId && att.studentId) {
        seenQuizKeys.add(`${att.quizId}::${att.studentId}`);
      }

      records.push({
        id: `quiz_att_${att.id}`,
        rawAttemptId: att.id,
        recordType: "quiz",
        isPendingRow: false,
        quizId: att.quizId,
        assignmentTitle: att.quizName || "Untitled Quiz",
        course: att.course || "",
        studentId: att.studentId,
        studentName: att.studentName || student?.name || att.studentId || "Learner",
        batch:
          att.batch && att.batch !== att.studentId
            ? att.batch
            : resolveBatchLabel(student, ""),
        score,
        maxScore,
        percentage,
        submittedAt: att.attemptDate || "Completed",
        dueDate: "",
        status: att.status || "Pass",
      });
    });

    // 3. Assigned active assignments not yet submitted
    assignments
      .filter((a) => a && !["Draft"].includes(a.status))
      .forEach((assign) => {
        const targets = resolveTargetStudents(assign, batches, students);
        targets.forEach((student) => {
          const key = `${assign.id}::${student.id}`;
          if (seenAssignmentKeys.has(key)) return;
          seenAssignmentKeys.add(key);

          records.push({
            id: `pending_assign_${assign.id}_${student.id}`,
            recordType: "assignment",
            isPendingRow: true,
            assignmentId: assign.id,
            assignmentTitle: assign.title || "Untitled Assignment",
            course: assign.course || "",
            studentId: student.id,
            studentName: student.name || student.id,
            batch: resolveBatchLabel(student, assign.batchId),
            score: null,
            maxScore: assign.maxMarks && Number(assign.maxMarks) > 0 ? Number(assign.maxMarks) : 100,
            percentage: null,
            submittedAt: "",
            dueDate: assign.dueDate || "",
            status: "Not Submitted",
          });
        });
      });

    // 4. Published quizzes not yet attempted by assigned learners
    quizzes
      .filter((q) => q && q.status === "Published")
      .forEach((quiz) => {
        const targets = resolveTargetStudents(quiz, batches, students);
        const maxScore =
          quiz.questionsCount && Number(quiz.questionsCount) > 0
            ? Number(quiz.questionsCount)
            : Array.isArray(quiz.questions) && quiz.questions.length > 0
            ? quiz.questions.length
            : 100;

        targets.forEach((student) => {
          const key = `${quiz.id}::${student.id}`;
          if (seenQuizKeys.has(key)) return;
          seenQuizKeys.add(key);

          records.push({
            id: `pending_quiz_${quiz.id}_${student.id}`,
            recordType: "quiz",
            isPendingRow: true,
            quizId: quiz.id,
            assignmentTitle: quiz.name || "Untitled Quiz",
            course: quiz.course || "",
            studentId: student.id,
            studentName: student.name || student.id,
            batch: resolveBatchLabel(student, ""),
            score: null,
            maxScore,
            percentage: null,
            submittedAt: "",
            dueDate: "",
            status: "Not Submitted",
          });
        });
      });

    return records;
  }, [submissions, quizAttempts, assignments, quizzes, batches, students, assignmentsById, studentsById]);

  const summaryStats = useMemo(() => {
    const recorded = allRecords.filter((r) => !r.isPendingRow);
    const awaiting = allRecords.filter((r) => r.isPendingRow);
    const needsGrading = allRecords.filter(
      (r) => !r.isPendingRow && r.recordType === "assignment" && ["Submitted", "Pending", "Late Submitted"].includes(r.status)
    );
    const scored = recorded.filter(
      (r) =>
        r.percentage !== null &&
        r.percentage !== undefined &&
        (r.recordType === "quiz" || r.status === "Graded")
    );
    const avgPercent =
      scored.length > 0
        ? `${Math.round(scored.reduce((sum, r) => sum + r.percentage, 0) / scored.length)}%`
        : "N/A";

    return {
      totalRecorded: recorded.length,
      awaitingCount: awaiting.length,
      needsGrading: needsGrading.length,
      scoredCount: scored.length,
      average: avgPercent,
    };
  }, [allRecords]);

  const recordsByView = useMemo(() => {
    if (viewMode === "completed") {
      return allRecords.filter((r) => !r.isPendingRow);
    }
    if (viewMode === "needsGrading") {
      return allRecords.filter(
        (r) => !r.isPendingRow && r.recordType === "assignment" && ["Submitted", "Pending", "Late Submitted"].includes(r.status)
      );
    }
    if (viewMode === "pending") {
      return allRecords.filter((r) => r.isPendingRow);
    }
    return allRecords;
  }, [allRecords, viewMode]);

  const filteredRecords = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return recordsByView.filter((r) => {
      const matchesSearch =
        !qLower ||
        (r.studentName || "").toLowerCase().includes(qLower) ||
        (r.assignmentTitle || "").toLowerCase().includes(qLower) ||
        (r.course || "").toLowerCase().includes(qLower);

      const matchesType =
        selectedType === "All Types" ||
        (selectedType === "Assignments" && r.recordType === "assignment") ||
        (selectedType === "Quizzes" && r.recordType === "quiz");

      const selectedBatchObj = batches.find((b) => b.id === selectedBatch);
      const matchesBatch =
        selectedBatch === "All Batches" ||
        r.batch === selectedBatch ||
        (selectedBatchObj && (r.batch === selectedBatchObj.name || r.batch === selectedBatchObj.title));

      const matchesAssessment =
        selectedAssignment === "All Assessments" || r.assignmentTitle === selectedAssignment;

      const matchesStatus =
        selectedStatus === "All Statuses" ||
        r.status === selectedStatus ||
        normalizeGradebookStatus(r.status) === selectedStatus;

      return matchesSearch && matchesType && matchesBatch && matchesAssessment && matchesStatus;
    });
  }, [recordsByView, searchQuery, selectedType, selectedBatch, selectedAssignment, selectedStatus, batches]);

  const availableBatches = useMemo(() => {
    const activeBatchNames = new Set(recordsByView.map((r) => r.batch).filter(Boolean));
    return batches.filter((b) => {
      const isSelected = b.id === selectedBatch;
      const bName = b.name || b.title || b.id;
      return (
        isSelected ||
        activeBatchNames.has(bName) ||
        activeBatchNames.has(b.name) ||
        activeBatchNames.has(b.title) ||
        activeBatchNames.has(b.id)
      );
    });
  }, [recordsByView, batches, selectedBatch]);

  const availableAssessments = useMemo(() => {
    const titles = new Set();
    recordsByView.forEach((r) => {
      if (r.assignmentTitle) titles.add(r.assignmentTitle);
    });
    assignments.forEach((a) => {
      if (a?.title) titles.add(a.title);
    });
    quizzes.forEach((q) => {
      if (q?.name) titles.add(q.name);
    });
    return Array.from(titles);
  }, [recordsByView, assignments, quizzes]);

  const availableStatuses = useMemo(() => {
    const present = new Set();
    recordsByView.forEach((r) => {
      if (r.status) {
        present.add(normalizeGradebookStatus(r.status) === "Needs Grading" ? "Needs Grading" : r.status);
      }
    });
    return Array.from(present);
  }, [recordsByView]);

  const nextDeadline = useMemo(() => {
    const now = new Date();
    const upcomingAssignments = assignments
      .filter((a) => {
        if (!a.dueDate || a.status === "Draft") return false;
        const dueDate = new Date(a.dueDate);
        if (Number.isNaN(dueDate.getTime())) return false;
        dueDate.setHours(23, 59, 59, 999);
        return dueDate.getTime() >= now.getTime();
      })
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    return upcomingAssignments[0] || null;
  }, [assignments]);

  const handleExportCSV = useCallback(() => {
    const headers = ["Type", "Student", "Course", "Batch", "Assessment", "Marks", "Percentage", "Grade", "Date", "Status"];
    const rows = filteredRecords.map((r) => [
      r.recordType === "quiz" ? "Quiz" : "Assignment",
      `"${(r.studentName || "").replace(/"/g, '""')}"`,
      `"${(r.course || "").replace(/"/g, '""')}"`,
      `"${(r.batch || "").replace(/"/g, '""')}"`,
      `"${(r.assignmentTitle || "").replace(/"/g, '""')}"`,
      r.score !== null && r.score !== undefined ? `${r.score}/${r.maxScore}` : `--/${r.maxScore}`,
      r.percentage !== null && r.percentage !== undefined ? `${r.percentage}%` : "-",
      getGradeLetter(r.percentage),
      `"${(r.submittedAt || (r.dueDate ? `Due ${r.dueDate}` : "Not Submitted")).replace(/"/g, '""')}"`,
      r.status,
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `LMS_Gradebook_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [filteredRecords]);

  const handleExportExcel = useCallback(async () => {
    const worksheetData = filteredRecords.map((r) => ({
      Type: r.recordType === "quiz" ? "Quiz" : "Assignment",
      Student: r.studentName || "",
      Course: r.course || "",
      Batch: r.batch || "",
      Assessment: r.assignmentTitle || "",
      Marks: r.score !== null && r.score !== undefined ? `${r.score}/${r.maxScore}` : `--/${r.maxScore}`,
      Percentage: r.percentage !== null && r.percentage !== undefined ? `${r.percentage}%` : "-",
      Grade: getGradeLetter(r.percentage),
      Date: r.submittedAt || (r.dueDate ? `Due ${r.dueDate}` : "Not Submitted"),
      Status: r.status || "",
    }));

    const XLSX = await import("xlsx");
    const worksheet = XLSX.utils.json_to_sheet(worksheetData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Gradebook");
    XLSX.writeFile(workbook, `LMS_Gradebook_${new Date().toISOString().split("T")[0]}.xlsx`);
  }, [filteredRecords]);

  const handleConfirmDelete = useCallback(() => {
    if (deleteTarget) {
      setSubmissions((prev) => prev.filter((s) => s.id !== deleteTarget));
      setDeleteTarget(null);
    }
  }, [deleteTarget]);

  const openRecord = useCallback(
    (record) => {
      if (!record) return;
      if (record.recordType === "quiz") {
        if (!record.isPendingRow && record.quizId) {
          setActiveQuizResultsId(record.quizId);
        } else {
          navigate("/trainer/quizzes");
        }
        return;
      }
      if (!record.isPendingRow && record.id) {
        navigate(`/trainer/assignments/review/${record.id}`);
      } else {
        navigate("/trainer/assignments");
      }
    },
    [navigate]
  );

  return (
    <AppLayout>
      <div className="max-w-[1400px] mx-auto w-full space-y-6 animate-fadeIn pb-12">
        <PageHeader
          title="Gradebook"
          subtitle="Track assignment submissions, quiz scores, and learner assessment completion across your assigned cohorts."
        />

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatsCard
            label="Recorded Submissions & Quizzes"
            value={summaryStats.totalRecorded}
            subtitle={
              summaryStats.awaitingCount > 0
                ? `${summaryStats.awaitingCount} awaiting submission`
                : "All assigned assessments submitted"
            }
            className="bg-white"
          />

          <StatsCard
            label="Needs Grading"
            value={<span className="text-rose-600">{summaryStats.needsGrading}</span>}
            subtitle="Assignment reviews pending"
            className="bg-white"
          />

          <StatsCard
            label="Average Score"
            value={summaryStats.average}
            subtitle={
              <span className="text-slate-500 font-semibold">
                {summaryStats.scoredCount > 0
                  ? `Across ${summaryStats.scoredCount} graded / quiz record${summaryStats.scoredCount === 1 ? "" : "s"}`
                  : "No graded scores yet"}
              </span>
            }
            className="bg-white"
          />

          <StatsCard
            label="Next Deadline"
            value={nextDeadline?.title || "No Upcoming Assignments"}
            subtitle={
              (() => {
                if (!nextDeadline?.dueDate) return "—";
                const d = new Date(nextDeadline.dueDate);
                if (Number.isNaN(d.getTime())) return nextDeadline.dueDate;
                return d.toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                });
              })()
            }
            variant="accent"
            className="bg-[#6C1D5F]"
          />
        </div>

        {/* Table Container */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200/80 overflow-hidden">
          <div className="px-4 sm:px-5 pt-3.5 pb-2 border-b border-slate-100 flex flex-wrap items-center gap-2 bg-slate-50/40">
            {[
              { id: "all", label: "All Records", count: allRecords.length },
              { id: "completed", label: "Submitted & Quizzes", count: summaryStats.totalRecorded },
              { id: "needsGrading", label: "Needs Grading", count: summaryStats.needsGrading },
              { id: "pending", label: "Awaiting Submission", count: summaryStats.awaitingCount },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  viewMode === tab.id
                    ? "bg-[#6C1D5F] text-white shadow-xs"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                    viewMode === tab.id ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <SearchToolbar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search students, courses, quizzes or assignments..."
          >
            <Select value={selectedType} onValueChange={setSelectedType}>
              <SelectTrigger className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[12.5px] text-slate-600 h-8 font-semibold w-36">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All Types">All Types</SelectItem>
                <SelectItem value="Assignments">Assignments</SelectItem>
                <SelectItem value="Quizzes">Quizzes</SelectItem>
              </SelectContent>
            </Select>

            <Select value={selectedBatch} onValueChange={setSelectedBatch}>
              <SelectTrigger className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[12.5px] text-slate-600 h-8 font-semibold w-44">
                <SelectValue placeholder="All Batches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All Batches">All Batches</SelectItem>
                {availableBatches.map((b) => {
                  const bName = b.name || b.title || b.id;
                  return (
                    <SelectItem key={b.id} value={b.id}>
                      {bName}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>

            <Select value={selectedAssignment} onValueChange={setSelectedAssignment}>
              <SelectTrigger className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[12.5px] text-slate-600 h-8 font-semibold w-48">
                <SelectValue placeholder="All Assessments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All Assessments">All Assessments</SelectItem>
                {availableAssessments.map((title) => (
                  <SelectItem key={title} value={title}>
                    {title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[12.5px] text-slate-600 h-8 font-semibold w-40">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All Statuses">All Statuses</SelectItem>
                {availableStatuses.map((status) => (
                  <SelectItem key={status} value={status}>
                    {status}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 transition-colors shadow-sm h-8 font-semibold cursor-pointer"
                >
                  <Download size={14} /> Export
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="bg-white border border-slate-200 shadow-md rounded-lg p-1 min-w-[140px] z-50"
              >
                <DropdownMenuItem
                  onClick={handleExportCSV}
                  className="flex items-center gap-2 px-2.5 py-2 text-slate-700 hover:bg-slate-50 hover:text-slate-900 rounded-md cursor-pointer text-xs font-medium"
                >
                  Export as CSV
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={handleExportExcel}
                  className="flex items-center gap-2 px-2.5 py-2 text-slate-700 hover:bg-slate-50 hover:text-slate-900 rounded-md cursor-pointer text-xs font-medium"
                >
                  Export as Excel
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SearchToolbar>

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400 font-semibold">
              Loading gradebook records...
            </div>
          ) : (
            <GradebookTable
              submissions={filteredRecords}
              onRowClick={openRecord}
              onEdit={openRecord}
              onDelete={(id) => setDeleteTarget(id)}
            />
          )}
        </div>
      </div>

      <DeleteDialog
        show={!!deleteTarget}
        title="Delete Gradebook Record"
        message="Are you sure you want to remove this record from the current view?"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <ViewResultsModal
        isOpen={Boolean(activeQuizResultsId)}
        onClose={() => setActiveQuizResultsId(null)}
        quizId={activeQuizResultsId}
      />
    </AppLayout>
  );
}
