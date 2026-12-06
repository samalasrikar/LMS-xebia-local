import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import AppLayout from "@/app/layouts/AppLayout";
import assignmentService from "../../services/assignmentService";
import quizService from "../../../quizzes/services/quizService";
import ViewResultsModal from "../../../quizzes/components/trainer/ViewResultsModal";
import DeleteDialog from "@/shared/components/DeleteDialog";
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Filter, ShieldAlert, X } from "lucide-react";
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
import { subscribeDataSync } from "@/shared/utils/dataSync";
import {
  useAuthScope,
  useAssignmentsQuery,
  useQuizzesQuery,
  useBatchesQuery,
  useCoursesQuery,
  useStudentsAllQuery,
} from "@/shared/hooks/usePortalQueries";
import {
  StatsRowSkeleton,
  TableSkeleton,
  QueryErrorState,
  RefreshingPill,
} from "@/shared/components/ui/data-states";

const PAGE_SIZE = 10;

function getGradeLetter(percentage) {
  if (percentage === null || percentage === undefined) return "-";
  if (percentage >= 90) return "A";
  if (percentage >= 80) return "B";
  if (percentage >= 70) return "C";
  if (percentage >= 60) return "D";
  return "F";
}

function resolveBatchLabel(student, fallbackBatch, batchesByKey) {
  if (Array.isArray(student?.batches) && student.batches.length > 0) {
    return student.batches[0].name || student.batches[0].id || "—";
  }
  if (student?.batch && student.batch.trim() && student.batch !== "Unassigned") {
    const matched = batchesByKey?.get(student.batch.trim().toLowerCase());
    return matched?.name || matched?.title || student.batch.trim();
  }
  if (fallbackBatch && String(fallbackBatch).trim()) {
    const token = String(fallbackBatch).trim();
    if (!token.toUpperCase().startsWith("STU-")) {
      const matched = batchesByKey?.get(token.toLowerCase());
      if (matched) return matched.name || matched.title || token;
      if (!token.toUpperCase().startsWith("BT-")) return token;
    }
  }
  return "—";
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
  if (
    status === "Submitted" ||
    status === "Pending" ||
    status === "Late Submitted" ||
    status === "Resubmitted" ||
    status === "Under Review"
  ) {
    return "Needs Grading";
  }
  return status;
}

export default function Gradebook() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  // URL-synced filters
  const selectedAssignmentId = searchParams.get("assignmentId") || "";
  const selectedQuizId = searchParams.get("quizId") || "";
  const selectedCourseId = searchParams.get("courseId") || "All Courses";
  const selectedBatch = searchParams.get("batchId") || "All Batches";
  const selectedType = searchParams.get("type") || "All Types";
  const viewMode = searchParams.get("view") || "all";
  const selectedStatus = searchParams.get("status") || "All Statuses";
  const searchQuery = searchParams.get("q") || "";
  const rawPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const currentPage = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;

  const scope = useAuthScope();
  const [submissions, setSubmissions] = useState([]);
  const [submissionStats, setSubmissionStats] = useState(null);
  const [baseSubmittedKeys, setBaseSubmittedKeys] = useState([]);
  const [serverPageMeta, setServerPageMeta] = useState(null);
  const submittedKeysScopeRef = useRef("");
  const [subsLoading, setSubsLoading] = useState(true);
  const [subsError, setSubsError] = useState("");
  const [authError, setAuthError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [activeQuizResults, setActiveQuizResults] = useState(null);

  const updateParams = useCallback(
    (mutator, resetPage = true) => {
      const next = new URLSearchParams(searchParams);
      mutator(next);
      if (resetPage) {
        next.delete("page");
      }
      setSearchParams(next);
    },
    [searchParams, setSearchParams]
  );

  const setViewMode = useCallback(
    (mode) => updateParams((next) => (mode === "all" ? next.delete("view") : next.set("view", mode))),
    [updateParams]
  );

  const setSelectedType = useCallback(
    (type) =>
      updateParams((next) => {
        if (type === "All Types") {
          next.delete("type");
        } else {
          next.set("type", type);
          if (type === "Assignments") next.delete("quizId");
          if (type === "Quizzes") next.delete("assignmentId");
        }
      }),
    [updateParams]
  );

  const setSelectedCourseId = useCallback(
    (courseId) =>
      updateParams((next) => {
        if (!courseId || courseId === "All Courses") {
          next.delete("courseId");
        } else {
          next.set("courseId", courseId);
        }
      }),
    [updateParams]
  );

  const setSelectedBatch = useCallback(
    (batchId) =>
      updateParams((next) => {
        if (!batchId || batchId === "All Batches") {
          next.delete("batchId");
        } else {
          next.set("batchId", batchId);
        }
      }),
    [updateParams]
  );

  const setSelectedStatus = useCallback(
    (status) =>
      updateParams((next) => {
        if (!status || status === "All Statuses") {
          next.delete("status");
        } else {
          next.set("status", status);
        }
      }),
    [updateParams]
  );

  const setSearchQuery = useCallback(
    (q) =>
      updateParams((next) => {
        if (!q || !q.trim()) {
          next.delete("q");
        } else {
          next.set("q", q);
        }
      }),
    [updateParams]
  );

  const setSelectedAssessmentValue = useCallback(
    (value) =>
      updateParams((next) => {
        next.delete("assignmentId");
        next.delete("quizId");
        if (value && value.startsWith("assign:")) {
          next.set("assignmentId", value.slice(7));
          next.set("type", "Assignments");
        } else if (value && value.startsWith("quiz:")) {
          next.set("quizId", value.slice(5));
          next.set("type", "Quizzes");
        }
      }),
    [updateParams]
  );

  const handlePageChange = useCallback(
    (nextPage) => {
      updateParams((next) => {
        if (nextPage <= 1) {
          next.delete("page");
        } else {
          next.set("page", String(nextPage));
        }
      }, false);
    },
    [updateParams]
  );

  const handleClearFilters = useCallback(() => {
    setSearchParams(new URLSearchParams());
  }, [setSearchParams]);

  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    return subscribeDataSync(["assignments", "submissions", "quizzes"], () => {
      setRefreshTick((t) => t + 1);
    });
  }, []);

  const assignmentsQuery = useAssignmentsQuery();
  const quizzesQuery = useQuizzesQuery();
  const batchesQuery = useBatchesQuery();
  const coursesQuery = useCoursesQuery();
  const studentsQuery = useStudentsAllQuery();
  const quizResultsQuery = useQuery({
    queryKey: ["lms", scope, "quizzes", "results"],
    queryFn: ({ signal }) => quizService.getAllQuizResults({ signal }),
  });

  const assignments = useMemo(
    () => (Array.isArray(assignmentsQuery.data) ? assignmentsQuery.data : []),
    [assignmentsQuery.data]
  );
  const quizzes = useMemo(
    () => (Array.isArray(quizzesQuery.data) ? quizzesQuery.data : []),
    [quizzesQuery.data]
  );
  const batches = useMemo(
    () => (Array.isArray(batchesQuery.data) ? batchesQuery.data : []),
    [batchesQuery.data]
  );
  const courses = useMemo(
    () => (Array.isArray(coursesQuery.data) ? coursesQuery.data : []),
    [coursesQuery.data]
  );
  const students = useMemo(
    () => (Array.isArray(studentsQuery.data) ? studentsQuery.data : []),
    [studentsQuery.data]
  );
  const quizAttempts = useMemo(
    () => (Array.isArray(quizResultsQuery.data) ? quizResultsQuery.data : []),
    [quizResultsQuery.data]
  );

  const metaLoading =
    (assignmentsQuery.isPending && assignmentsQuery.data === undefined) ||
    (quizzesQuery.isPending && quizzesQuery.data === undefined) ||
    (batchesQuery.isPending && batchesQuery.data === undefined) ||
    (coursesQuery.isPending && coursesQuery.data === undefined) ||
    (studentsQuery.isPending && studentsQuery.data === undefined) ||
    (quizResultsQuery.isPending && quizResultsQuery.data === undefined);

  const metaError =
    assignmentsQuery.isError &&
    assignmentsQuery.data === undefined &&
    quizzesQuery.isError &&
    quizzesQuery.data === undefined
      ? "Unable to load gradebook metadata right now."
      : "";

  const isServerPaginatedSubmissions =
    (selectedType === "Assignments" || Boolean(selectedAssignmentId)) &&
    !selectedQuizId &&
    (viewMode === "completed" || viewMode === "needsGrading");

  const baseScopeKey = `${selectedAssignmentId}|${selectedCourseId}|${selectedBatch}|${selectedType}|${selectedQuizId}`;

  // Fetch scoped submissions + stats directly from backend whenever backend filter params change
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    if (selectedType === "Quizzes" || selectedQuizId) {
      setSubmissions([]);
      setSubmissionStats({ total: 0, pending: 0, graded: 0, needsRevision: 0, rejected: 0, average: "N/A" });
      setBaseSubmittedKeys([]);
      submittedKeysScopeRef.current = "";
      setServerPageMeta(null);
      setAuthError("");
      setSubsError("");
      setSubsLoading(false);
      return () => {
        active = false;
        controller.abort();
      };
    }

    setSubsLoading(true);
    setAuthError("");
    setSubsError("");

    const baseParams = {};
    if (selectedAssignmentId) baseParams.assignmentId = selectedAssignmentId;
    if (selectedCourseId !== "All Courses") baseParams.courseId = selectedCourseId;
    if (selectedBatch !== "All Batches") baseParams.batchId = selectedBatch;

    const listParams = { ...baseParams };
    const statsParams = { ...baseParams };
    if (isServerPaginatedSubmissions) {
      listParams.page = Math.max(0, currentPage - 1);
      listParams.size = PAGE_SIZE;
      if (searchQuery.trim()) {
        listParams.q = searchQuery.trim();
        statsParams.q = searchQuery.trim();
      }
      if (viewMode === "needsGrading") {
        listParams.status = "Needs Grading";
      } else if (selectedStatus !== "All Statuses") {
        listParams.status = selectedStatus;
      }
      if (selectedStatus !== "All Statuses") {
        statsParams.status = selectedStatus;
      }
      if (submittedKeysScopeRef.current !== baseScopeKey) {
        statsParams.includeSubmittedKeys = true;
      }
    }

    Promise.all([
      assignmentService.getSubmissions(listParams, { signal: controller.signal }),
      assignmentService.getGradebookStats(statsParams, { signal: controller.signal }),
    ])
      .then(([subsRes, statsRes]) => {
        if (!active) return;
        if (subsRes && Array.isArray(subsRes.content)) {
          setSubmissions(subsRes.content);
          setServerPageMeta({
            totalElements: subsRes.totalElements ?? subsRes.content.length,
            totalPages: Math.max(1, subsRes.totalPages ?? 1),
          });
        } else {
          const allSubs = Array.isArray(subsRes) ? subsRes : [];
          setSubmissions(allSubs);
          setBaseSubmittedKeys(
            allSubs
              .filter((s) => s?.assignmentId && s?.studentId)
              .map((s) => `${s.assignmentId}::${s.studentId}`)
          );
          submittedKeysScopeRef.current = baseScopeKey;
          setServerPageMeta(null);
        }
        if (statsRes && Array.isArray(statsRes.submittedKeys)) {
          setBaseSubmittedKeys(statsRes.submittedKeys);
          submittedKeysScopeRef.current = baseScopeKey;
        }
        setSubmissionStats(statsRes || null);
      })
      .catch((err) => {
        if (!active || err?.name === "CanceledError" || err?.code === "ERR_CANCELED") return;
        const status = err?.response?.status;
        if (status === 403) {
          setAuthError(
            err?.response?.data?.message ||
              "You do not have permission to view submissions for this assignment or batch-course scope."
          );
          setSubsError("");
        } else {
          setAuthError("");
          setSubsError("We couldn't fetch submissions from the server. Please try again.");
        }
        setSubmissions([]);
        setBaseSubmittedKeys([]);
        submittedKeysScopeRef.current = "";
        setSubmissionStats(null);
        setServerPageMeta(null);
      })
      .finally(() => {
        if (active) setSubsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    selectedAssignmentId,
    selectedQuizId,
    selectedCourseId,
    selectedBatch,
    selectedType,
    viewMode,
    selectedStatus,
    searchQuery,
    currentPage,
    isServerPaginatedSubmissions,
    baseScopeKey,
    refreshTick,
  ]);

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

  const quizzesById = useMemo(() => {
    const map = new Map();
    quizzes.forEach((q) => {
      if (q?.id) map.set(q.id, q);
    });
    return map;
  }, [quizzes]);

  const coursesById = useMemo(() => {
    const map = new Map();
    courses.forEach((c) => {
      if (c?.id != null) map.set(String(c.id), c);
    });
    return map;
  }, [courses]);

  const batchesByKey = useMemo(() => {
    const map = new Map();
    batches.forEach((b) => {
      if (b?.id) map.set(String(b.id).trim().toLowerCase(), b);
      if (b?.name) map.set(String(b.name).trim().toLowerCase(), b);
      if (b?.title) map.set(String(b.title).trim().toLowerCase(), b);
    });
    return map;
  }, [batches]);

  const selectedAssignmentObj = selectedAssignmentId
    ? assignmentsById.get(selectedAssignmentId) || null
    : null;
  const selectedQuizObj = selectedQuizId
    ? quizzesById.get(selectedQuizId) || null
    : null;

  const matchesCourseAndBatch = useCallback(
    (itemCourseId, itemCourseTitle, itemBatchLabel, studentObj) => {
      if (selectedCourseId !== "All Courses") {
        const selectedCourseObj = coursesById.get(String(selectedCourseId));
        const cidMatch =
          itemCourseId != null && String(itemCourseId) === String(selectedCourseId);
        const titleMatch =
          selectedCourseObj?.title &&
          itemCourseTitle &&
          itemCourseTitle.trim().toLowerCase() === selectedCourseObj.title.trim().toLowerCase();
        if (!cidMatch && !titleMatch) return false;
      }

      if (selectedBatch !== "All Batches") {
        const selectedBatchObj = batches.find((b) => b.id === selectedBatch);
        const batchKeys = new Set(
          [selectedBatch, selectedBatchObj?.name, selectedBatchObj?.title]
            .filter(Boolean)
            .map((v) => String(v).trim().toLowerCase())
        );
        const studentInBatch =
          (selectedBatchObj?.studentIds || []).includes(studentObj?.id) ||
          (studentObj?.batches || []).some((sb) => batchKeys.has(String(sb.id || sb.name || "").trim().toLowerCase())) ||
          (studentObj?.batch && batchKeys.has(studentObj.batch.trim().toLowerCase()));
        const labelMatch = itemBatchLabel && batchKeys.has(itemBatchLabel.trim().toLowerCase());
        if (!studentInBatch && !labelMatch) return false;
      }
      return true;
    },
    [selectedCourseId, selectedBatch, coursesById, batches]
  );

  const mapSubmissionToRecord = useCallback(
    (s) => {
      const assign = s.assignmentId ? assignmentsById.get(s.assignmentId) : null;
      const student = s.studentId ? studentsById.get(s.studentId) : null;
      const maxScore = assign?.maxMarks && Number(assign.maxMarks) > 0 ? Number(assign.maxMarks) : 100;
      const score = s.score !== null && s.score !== undefined ? Number(s.score) : null;
      const percentage = score !== null ? Math.round((score / maxScore) * 100) : null;

      return {
        id: s.id,
        recordType: "assignment",
        isPendingRow: false,
        assignmentId: s.assignmentId,
        assignmentTitle: s.assignmentTitle || assign?.title || selectedAssignmentObj?.title || "Untitled Assignment",
        courseId: assign?.courseId || "",
        course: assign?.course || "",
        studentId: s.studentId,
        studentName: s.studentName || student?.name || s.studentId || "Learner",
        batch: resolveBatchLabel(student, s.batch, batchesByKey),
        score,
        maxScore,
        percentage,
        submittedAt: s.submittedAt || "Submitted",
        dueDate: assign?.dueDate || "",
        status: s.status || "Submitted",
        attempt: s.attempt || 1,
      };
    },
    [assignmentsById, studentsById, selectedAssignmentObj, batchesByKey]
  );

  // Build unified records (scoped cleanly to active assessment/course/batch filters)
  const allScopedRecords = useMemo(() => {
    const records = [];
    const seenAssignmentKeys = new Set(isServerPaginatedSubmissions ? baseSubmittedKeys : []);
    const seenQuizKeys = new Set();

    // 1. Submitted assignment rows from backend (already filtered by backend params)
    submissions.forEach((s) => {
      if (s.assignmentId && s.studentId) {
        seenAssignmentKeys.add(`${s.assignmentId}::${s.studentId}`);
      }
      records.push(mapSubmissionToRecord(s));
    });

    // 2. Quiz attempts (skip when filtering to a specific assignment or Assignments only)
    if (!selectedAssignmentId && selectedType !== "Assignments") {
      quizAttempts.forEach((att) => {
        if (selectedQuizId && String(att.quizId) !== String(selectedQuizId)) return;
        const student = att.studentId ? studentsById.get(att.studentId) : null;
        const quiz = att.quizId ? quizzesById.get(att.quizId) : null;
        const batchLabel =
          att.batch && att.batch !== att.studentId
            ? resolveBatchLabel(student, att.batch, batchesByKey)
            : resolveBatchLabel(student, "", batchesByKey);
        if (!matchesCourseAndBatch(att.courseId || quiz?.courseId, att.course || quiz?.course, batchLabel, student)) {
          return;
        }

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
          assignmentTitle: att.quizName || quiz?.name || "Untitled Quiz",
          courseId: att.courseId || quiz?.courseId || "",
          course: att.course || quiz?.course || "",
          studentId: att.studentId,
          studentName: att.studentName || student?.name || att.studentId || "Learner",
          batch: batchLabel,
          score,
          maxScore,
          percentage,
          submittedAt: att.attemptDate || "Completed",
          dueDate: "",
          status: att.status || "Pass",
        });
      });
    }

    // 3. Assigned active assignments not yet submitted (never computed if unauthorized)
    if (!authError && !selectedQuizId && selectedType !== "Quizzes") {
      assignments
        .filter((a) => a && !["Draft"].includes(a.status))
        .filter((a) => !selectedAssignmentId || String(a.id) === String(selectedAssignmentId))
        .forEach((assign) => {
          const targets = resolveTargetStudents(assign, batches, students);
          targets.forEach((student) => {
            const key = `${assign.id}::${student.id}`;
            if (seenAssignmentKeys.has(key)) return;
            const batchLabel = resolveBatchLabel(student, assign.batchDisplay || assign.batchId, batchesByKey);
            if (!matchesCourseAndBatch(assign.courseId, assign.course, batchLabel, student)) {
              return;
            }
            seenAssignmentKeys.add(key);

            records.push({
              id: `pending_assign_${assign.id}_${student.id}`,
              recordType: "assignment",
              isPendingRow: true,
              assignmentId: assign.id,
              assignmentTitle: assign.title || "Untitled Assignment",
              courseId: assign.courseId || "",
              course: assign.course || "",
              studentId: student.id,
              studentName: student.name || student.id,
              batch: batchLabel,
              score: null,
              maxScore: assign.maxMarks && Number(assign.maxMarks) > 0 ? Number(assign.maxMarks) : 100,
              percentage: null,
              submittedAt: "",
              dueDate: assign.dueDate || "",
              status: "Not Submitted",
            });
          });
        });
    }

    // 4. Published quizzes not yet attempted (skip when filtering to an assignment or Assignments only)
    if (!authError && !selectedAssignmentId && selectedType !== "Assignments") {
      quizzes
        .filter((q) => q && q.status === "Published")
        .filter((q) => !selectedQuizId || String(q.id) === String(selectedQuizId))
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
            const batchLabel = resolveBatchLabel(student, "", batchesByKey);
            if (!matchesCourseAndBatch(quiz.courseId, quiz.course, batchLabel, student)) {
              return;
            }
            seenQuizKeys.add(key);

            records.push({
              id: `pending_quiz_${quiz.id}_${student.id}`,
              recordType: "quiz",
              isPendingRow: true,
              quizId: quiz.id,
              assignmentTitle: quiz.name || "Untitled Quiz",
              courseId: quiz.courseId || "",
              course: quiz.course || "",
              studentId: student.id,
              studentName: student.name || student.id,
              batch: batchLabel,
              score: null,
              maxScore,
              percentage: null,
              submittedAt: "",
              dueDate: "",
              status: "Not Submitted",
            });
          });
        });
    }

    return records;
  }, [
    submissions,
    baseSubmittedKeys,
    isServerPaginatedSubmissions,
    mapSubmissionToRecord,
    quizAttempts,
    assignments,
    quizzes,
    batches,
    students,
    quizzesById,
    studentsById,
    batchesByKey,
    selectedAssignmentId,
    selectedQuizId,
    selectedType,
    authError,
    matchesCourseAndBatch,
  ]);

  // Apply search + status filter before computing tab counts & summary stats so counts respect active filters
  const recordsMatchingSearchAndStatus = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return allScopedRecords.filter((r) => {
      const matchesSearch =
        !qLower ||
        (r.studentName || "").toLowerCase().includes(qLower) ||
        (r.studentId || "").toLowerCase().includes(qLower) ||
        (r.assignmentTitle || "").toLowerCase().includes(qLower) ||
        (r.course || "").toLowerCase().includes(qLower);

      const matchesStatus =
        selectedStatus === "All Statuses" ||
        r.status === selectedStatus ||
        normalizeGradebookStatus(r.status) === selectedStatus;

      return matchesSearch && matchesStatus;
    });
  }, [allScopedRecords, searchQuery, selectedStatus]);

  const summaryStats = useMemo(() => {
    const useBackendSubmissionCounts =
      !selectedQuizId &&
      (selectedType === "Assignments" || Boolean(selectedAssignmentId)) &&
      Boolean(submissionStats);

    const recorded = recordsMatchingSearchAndStatus.filter((r) => !r.isPendingRow);
    const awaiting = recordsMatchingSearchAndStatus.filter((r) => r.isPendingRow);
    const needsGrading = recordsMatchingSearchAndStatus.filter(
      (r) =>
        !r.isPendingRow &&
        r.recordType === "assignment" &&
        ["Submitted", "Pending", "Late Submitted", "Resubmitted", "Under Review"].includes(r.status)
    );
    const scored = recorded.filter(
      (r) =>
        r.percentage !== null &&
        r.percentage !== undefined &&
        (r.recordType === "quiz" || r.status === "Graded")
    );
    const avgPercent = useBackendSubmissionCounts
      ? submissionStats.average || "N/A"
      : scored.length > 0
      ? `${Math.round(scored.reduce((sum, r) => sum + r.percentage, 0) / scored.length)}%`
      : "N/A";

    return {
      totalRecorded: useBackendSubmissionCounts ? Number(submissionStats.total || 0) : recorded.length,
      awaitingCount: awaiting.length,
      needsGrading: useBackendSubmissionCounts ? Number(submissionStats.pending || 0) : needsGrading.length,
      scoredCount: useBackendSubmissionCounts ? Number(submissionStats.graded || 0) : scored.length,
      average: avgPercent,
    };
  }, [recordsMatchingSearchAndStatus, selectedQuizId, selectedType, selectedAssignmentId, submissionStats]);

  const tabCounts = useMemo(() => {
    const recordedCount = summaryStats.totalRecorded;
    const awaitingCount = summaryStats.awaitingCount;
    return {
      all: recordedCount + awaitingCount,
      completed: recordedCount,
      needsGrading: summaryStats.needsGrading,
      pending: awaitingCount,
    };
  }, [summaryStats]);

  const filteredRecords = useMemo(() => {
    if (isServerPaginatedSubmissions) {
      // Backend already filtered + paginated actual submissions for this tab
      return recordsMatchingSearchAndStatus.filter((r) => !r.isPendingRow && r.recordType === "assignment");
    }
    if (viewMode === "completed") {
      return recordsMatchingSearchAndStatus.filter((r) => !r.isPendingRow);
    }
    if (viewMode === "needsGrading") {
      return recordsMatchingSearchAndStatus.filter(
        (r) =>
          !r.isPendingRow &&
          r.recordType === "assignment" &&
          ["Submitted", "Pending", "Late Submitted", "Resubmitted", "Under Review"].includes(r.status)
      );
    }
    if (viewMode === "pending") {
      return recordsMatchingSearchAndStatus.filter((r) => r.isPendingRow);
    }
    return recordsMatchingSearchAndStatus;
  }, [isServerPaginatedSubmissions, recordsMatchingSearchAndStatus, viewMode]);

  const totalElements = isServerPaginatedSubmissions && serverPageMeta
    ? serverPageMeta.totalElements
    : filteredRecords.length;
  const totalPages = isServerPaginatedSubmissions && serverPageMeta
    ? serverPageMeta.totalPages
    : Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRecords = useMemo(() => {
    if (isServerPaginatedSubmissions && serverPageMeta) {
      return filteredRecords;
    }
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRecords.slice(start, start + PAGE_SIZE);
  }, [isServerPaginatedSubmissions, serverPageMeta, filteredRecords, safePage]);

  const assessmentDropdownValue = selectedAssignmentId
    ? `assign:${selectedAssignmentId}`
    : selectedQuizId
    ? `quiz:${selectedQuizId}`
    : "All Assessments";

  const assessmentOptions = useMemo(() => {
    const opts = [];
    if (selectedType !== "Quizzes") {
      assignments
        .filter((a) => {
          if (!a?.id) return false;
          if (selectedCourseId === "All Courses") return true;
          const selectedCourseObj = coursesById.get(String(selectedCourseId));
          return (
            String(a.courseId) === String(selectedCourseId) ||
            (selectedCourseObj?.title && a.course?.trim().toLowerCase() === selectedCourseObj.title.trim().toLowerCase())
          );
        })
        .forEach((a) => {
          opts.push({ value: `assign:${a.id}`, label: `${a.title} (Assignment)` });
        });
    }
    if (selectedType !== "Assignments") {
      quizzes
        .filter((q) => {
          if (!q?.id) return false;
          if (selectedCourseId === "All Courses") return true;
          const selectedCourseObj = coursesById.get(String(selectedCourseId));
          return (
            String(q.courseId) === String(selectedCourseId) ||
            (selectedCourseObj?.title && q.course?.trim().toLowerCase() === selectedCourseObj.title.trim().toLowerCase())
          );
        })
        .forEach((q) => {
          opts.push({ value: `quiz:${q.id}`, label: `${q.name} (Quiz)` });
        });
    }
    if (selectedAssignmentId && !opts.some((o) => o.value === `assign:${selectedAssignmentId}`)) {
      opts.unshift({
        value: `assign:${selectedAssignmentId}`,
        label: selectedAssignmentObj?.title || `Assignment ${selectedAssignmentId}`,
      });
    }
    if (selectedQuizId && !opts.some((o) => o.value === `quiz:${selectedQuizId}`)) {
      opts.unshift({
        value: `quiz:${selectedQuizId}`,
        label: selectedQuizObj?.name || `Quiz ${selectedQuizId}`,
      });
    }
    return opts;
  }, [
    assignments,
    quizzes,
    selectedType,
    selectedCourseId,
    coursesById,
    selectedAssignmentId,
    selectedQuizId,
    selectedAssignmentObj,
    selectedQuizObj,
  ]);

  const availableStatuses = useMemo(() => {
    const defaults = [
      "Submitted",
      "Resubmitted",
      "Under Review",
      "Needs Grading",
      "Graded",
      "Rejected",
      "Late Submitted",
      "Not Submitted",
      "Pass",
      "Fail",
    ];
    const present = new Set(defaults);
    allScopedRecords.forEach((r) => {
      if (r.status) present.add(r.status);
    });
    return Array.from(present);
  }, [allScopedRecords]);

  const nextDeadlineCard = useMemo(() => {
    if (selectedAssignmentObj) {
      return {
        label: "Selected Assignment Due",
        title: selectedAssignmentObj.title || "Selected Assignment",
        dueDate: selectedAssignmentObj.dueDate || "No deadline",
      };
    }
    const now = new Date();
    const upcomingAssignments = assignments
      .filter((a) => {
        if (!a.dueDate || a.status === "Draft") return false;
        if (selectedCourseId !== "All Courses" && String(a.courseId) !== String(selectedCourseId)) {
          return false;
        }
        const dueDate = new Date(a.dueDate);
        if (Number.isNaN(dueDate.getTime())) return false;
        dueDate.setHours(23, 59, 59, 999);
        return dueDate.getTime() >= now.getTime();
      })
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    const next = upcomingAssignments[0];
    return {
      label: "Next Deadline",
      title: next?.title || "No Upcoming Assignments",
      dueDate: next?.dueDate || "",
    };
  }, [selectedAssignmentObj, assignments, selectedCourseId]);

  const hasActiveFilters = Boolean(
    selectedAssignmentId ||
      selectedQuizId ||
      selectedCourseId !== "All Courses" ||
      selectedBatch !== "All Batches" ||
      selectedType !== "All Types" ||
      selectedStatus !== "All Statuses" ||
      searchQuery.trim() ||
      viewMode !== "all"
  );

  const resolveExportRecords = useCallback(async () => {
    if (!isServerPaginatedSubmissions || !serverPageMeta || serverPageMeta.totalElements <= submissions.length) {
      return filteredRecords;
    }
    const exportParams = {};
    if (selectedAssignmentId) exportParams.assignmentId = selectedAssignmentId;
    if (selectedCourseId !== "All Courses") exportParams.courseId = selectedCourseId;
    if (selectedBatch !== "All Batches") exportParams.batchId = selectedBatch;
    if (searchQuery.trim()) exportParams.q = searchQuery.trim();
    if (viewMode === "needsGrading") {
      exportParams.status = "Needs Grading";
    } else if (selectedStatus !== "All Statuses") {
      exportParams.status = selectedStatus;
    }
    try {
      const fullList = await assignmentService.getSubmissions(exportParams);
      if (Array.isArray(fullList)) {
        return fullList.map(mapSubmissionToRecord);
      }
    } catch {
      // Fallback to visible records if full export fetch fails
    }
    return filteredRecords;
  }, [
    isServerPaginatedSubmissions,
    serverPageMeta,
    submissions.length,
    filteredRecords,
    selectedAssignmentId,
    selectedCourseId,
    selectedBatch,
    searchQuery,
    viewMode,
    selectedStatus,
    mapSubmissionToRecord,
  ]);

  const handleExportCSV = useCallback(async () => {
    const recordsToExport = await resolveExportRecords();
    const headers = ["Type", "Student", "Course", "Batch", "Assessment", "Marks", "Percentage", "Grade", "Date", "Status"];
    const rows = recordsToExport.map((r) => [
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

    const csvText = [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `LMS_Gradebook_${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [resolveExportRecords]);

  const handleExportExcel = useCallback(async () => {
    const recordsToExport = await resolveExportRecords();
    const worksheetData = recordsToExport.map((r) => ({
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
  }, [resolveExportRecords]);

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
          setActiveQuizResults({
            quizId: record.quizId,
            studentName: record.studentName,
            batch: record.batch,
          });
        } else {
          navigate(record.quizId ? `/trainer/quizzes?quizId=${encodeURIComponent(record.quizId)}` : "/trainer/quizzes");
        }
        return;
      }
      if (!record.isPendingRow && record.id) {
        const reviewParams = new URLSearchParams();
        if (record.assignmentId) {
          reviewParams.set("assignmentId", String(record.assignmentId));
        }
        const qs = reviewParams.toString();
        navigate(`/trainer/assignments/review/${record.id}${qs ? `?${qs}` : ""}`, {
          state: { returnSearch: location.search },
        });
      } else if (record.assignmentId) {
        navigate(`/trainer/assignments/edit/${record.assignmentId}`);
      } else {
        navigate("/trainer/assignments");
      }
    },
    [navigate, location.search]
  );

  const activeCourseLabel =
    selectedCourseId !== "All Courses"
      ? coursesById.get(String(selectedCourseId))?.title || selectedAssignmentObj?.course || `Course #${selectedCourseId}`
      : selectedAssignmentObj?.course || selectedQuizObj?.course || "";

  const activeBatchLabel =
    selectedBatch !== "All Batches"
      ? batches.find((b) => b.id === selectedBatch)?.name || selectedBatch
      : selectedAssignmentObj?.batchDisplay || "";

  const emptyStateCopy = useMemo(() => {
    if (authError) {
      return {
        title: "Access Restricted",
        description: authError,
      };
    }
    if (selectedAssignmentObj) {
      const title = selectedAssignmentObj.title || "this assignment";
      if (viewMode === "needsGrading") {
        return {
          title: `No submissions pending review for "${title}"`,
          description: "All received submissions for this assignment have been reviewed, or learners have not submitted yet.",
        };
      }
      if (viewMode === "pending") {
        return {
          title: `All assigned learners have submitted "${title}"`,
          description: "There are no pending unsubmitted learners under the active filters.",
        };
      }
      return {
        title: `No submissions yet for "${title}"`,
        description:
          tabCounts.pending > 0
            ? `${tabCounts.pending} learner${tabCounts.pending === 1 ? "" : "s"} assigned to this task ${tabCounts.pending === 1 ? "has" : "have"} not submitted yet. Switch to "Awaiting Submission" to view assigned learners.`
            : "No learner submissions match the current filter criteria for this assignment.",
      };
    }
    if (selectedAssignmentId) {
      return {
        title: "No submissions found for the selected assignment",
        description: "This assignment has no matching submissions or is unavailable in your scope.",
      };
    }
    return {
      title: "No matching gradebook records found",
      description: hasActiveFilters
        ? "Try clearing or adjusting your active filters to view other records."
        : "Submissions and quiz results will appear here once learners submit coursework.",
    };
  }, [authError, selectedAssignmentObj, selectedAssignmentId, viewMode, tabCounts.pending, hasActiveFilters]);

  const hasError = Boolean(metaError || (subsError && !authError));
  const loading = metaLoading || (subsLoading && submissions.length === 0 && !hasError && !authError);
  const isRefreshing =
    (assignmentsQuery.isFetching ||
      quizzesQuery.isFetching ||
      quizResultsQuery.isFetching ||
      subsLoading) &&
    !loading;

  return (
    <AppLayout>
      <div className="max-w-[1400px] mx-auto w-full space-y-6 animate-fadeIn pb-12">
        <PageHeader
          title={selectedAssignmentObj ? `Submissions: ${selectedAssignmentObj.title}` : "Gradebook"}
          subtitle={
            selectedAssignmentObj
              ? "Reviewing learner submissions and evaluation progress for the selected assignment."
              : "Track assignment submissions, quiz scores, and learner assessment completion across your assigned cohorts."
          }
        >
          <div className="flex items-center gap-2.5">
            <RefreshingPill refreshing={isRefreshing} />
            {selectedAssignmentId && (
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/trainer/assignments")}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer h-9"
              >
                <ArrowLeft size={14} /> Back to Assignments
              </Button>
            )}
          </div>
        </PageHeader>

        {/* Active Filter Context Banner */}
        {(selectedAssignmentId || selectedQuizId || selectedCourseId !== "All Courses" || selectedBatch !== "All Batches") && (
          <div className="bg-white border border-[#6C1D5F]/20 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#6C1D5F]">
                <Filter size={13} /> Active Scope:
              </span>
              {selectedAssignmentId && (
                <span className="px-2.5 py-1 rounded-full bg-[#6C1D5F]/10 text-[#6C1D5F] font-bold [overflow-wrap:anywhere]">
                  Assignment: {selectedAssignmentObj?.title || selectedAssignmentId}
                </span>
              )}
              {selectedQuizId && (
                <span className="px-2.5 py-1 rounded-full bg-[#6C1D5F]/10 text-[#6C1D5F] font-bold [overflow-wrap:anywhere]">
                  Quiz: {selectedQuizObj?.name || selectedQuizId}
                </span>
              )}
              {activeCourseLabel && (
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold [overflow-wrap:anywhere]">
                  Course: {activeCourseLabel}
                </span>
              )}
              {activeBatchLabel && (
                <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-semibold [overflow-wrap:anywhere]">
                  Batch: {activeBatchLabel}
                </span>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClearFilters}
              className="text-xs font-bold text-slate-600 hover:text-[#6C1D5F] h-7 px-2.5 cursor-pointer shrink-0"
            >
              <X size={13} className="mr-1" /> Clear Filters
            </Button>
          </div>
        )}

        {authError && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-800"
          >
            <div className="flex items-center gap-2 font-semibold">
              <ShieldAlert size={16} className="text-rose-600 shrink-0" />
              <span>{authError}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClearFilters}
              className="h-7 text-xs font-bold border-rose-200 text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
            >
              Reset Scope
            </Button>
          </div>
        )}

        {/* Stats */}
        {loading ? (
          <StatsRowSkeleton count={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" />
        ) : !hasError ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatsCard
              label={selectedType === "Assignments" || selectedAssignmentId ? "Submissions Received" : "Recorded Submissions & Quizzes"}
              value={summaryStats.totalRecorded}
              subtitle={
                summaryStats.awaitingCount > 0
                  ? `${summaryStats.awaitingCount} awaiting submission`
                  : "No pending learners in current scope"
              }
              className="bg-white"
            />

            <StatsCard
              label="Needs Grading"
              value={<span className="text-rose-600">{summaryStats.needsGrading}</span>}
              subtitle="Assignment reviews pending"
              className="bg-white"
              onClick={() => setViewMode("needsGrading")}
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
              label={nextDeadlineCard.label}
              value={nextDeadlineCard.title}
              subtitle={(() => {
                if (!nextDeadlineCard.dueDate) return "—";
                const d = new Date(nextDeadlineCard.dueDate);
                if (Number.isNaN(d.getTime())) return nextDeadlineCard.dueDate;
                return d.toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                });
              })()}
              variant="accent"
              className="bg-[#6C1D5F]"
            />
          </div>
        ) : null}

        {/* Table Container */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200/80 overflow-hidden">
          <div className="px-4 sm:px-5 pt-3.5 pb-2 border-b border-slate-100 flex flex-wrap items-center gap-2 bg-slate-50/40">
            {[
              { id: "all", label: "All Records", count: tabCounts.all },
              {
                id: "completed",
                label: selectedType === "Assignments" || selectedAssignmentId ? "Submitted" : "Submitted & Quizzes",
                count: tabCounts.completed,
              },
              { id: "needsGrading", label: "Needs Grading", count: tabCounts.needsGrading },
              { id: "pending", label: "Awaiting Submission", count: tabCounts.pending },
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
                  {loading ? "…" : tab.count}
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
              <SelectTrigger className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[12.5px] text-slate-600 h-9 font-semibold w-full sm:w-36">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All Types">All Types</SelectItem>
                <SelectItem value="Assignments">Assignments</SelectItem>
                <SelectItem value="Quizzes">Quizzes</SelectItem>
              </SelectContent>
            </Select>

            <Select value={selectedCourseId} onValueChange={setSelectedCourseId}>
              <SelectTrigger className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[12.5px] text-slate-600 h-9 font-semibold w-full sm:w-44">
                <SelectValue placeholder="All Courses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All Courses">All Courses</SelectItem>
                {courses.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedBatch} onValueChange={setSelectedBatch}>
              <SelectTrigger className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[12.5px] text-slate-600 h-9 font-semibold w-full sm:w-40">
                <SelectValue placeholder="All Batches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All Batches">All Batches</SelectItem>
                {batches.map((b) => {
                  const bName = b.name || b.title || b.id;
                  return (
                    <SelectItem key={b.id} value={b.id}>
                      {bName}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>

            <Select value={assessmentDropdownValue} onValueChange={setSelectedAssessmentValue}>
              <SelectTrigger className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[12.5px] text-slate-600 h-9 font-semibold w-full sm:w-52">
                <SelectValue placeholder="All Assessments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All Assessments">All Assessments</SelectItem>
                {assessmentOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[12.5px] text-slate-600 h-9 font-semibold w-full sm:w-36">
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

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                onClick={handleClearFilters}
                className="h-8 px-2.5 text-[12px] font-bold text-slate-500 hover:text-[#6C1D5F] cursor-pointer"
              >
                Clear
              </Button>
            )}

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
            <div className="p-4">
              <TableSkeleton rows={8} columns={7} />
            </div>
          ) : hasError ? (
            <div className="p-6">
              <QueryErrorState
                title="Unable to load gradebook records"
                message={metaError || subsError}
                onRetry={() => {
                  assignmentsQuery.refetch();
                  quizzesQuery.refetch();
                  batchesQuery.refetch();
                  coursesQuery.refetch();
                  studentsQuery.refetch();
                  quizResultsQuery.refetch();
                  setRefreshTick((t) => t + 1);
                }}
              />
            </div>
          ) : (
            <>
              <GradebookTable
                submissions={paginatedRecords}
                onRowClick={openRecord}
                onEdit={openRecord}
                onDelete={(id) => setDeleteTarget(id)}
                emptyTitle={emptyStateCopy.title}
                emptyDescription={emptyStateCopy.description}
                onClearFilters={hasActiveFilters ? handleClearFilters : undefined}
              />

              {totalElements > 0 && (
                <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/30">
                  <p className="text-[11.5px] text-slate-500 font-medium">
                    Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, totalElements)} of {totalElements}{" "}
                    record{totalElements === 1 ? "" : "s"}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={safePage <= 1}
                      onClick={() => handlePageChange(safePage - 1)}
                      className="h-8 w-8 cursor-pointer"
                      aria-label="Previous page"
                    >
                      <ChevronLeft size={14} />
                    </Button>
                    <span className="text-xs font-bold text-slate-600 px-2">
                      Page {safePage} of {totalPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={safePage >= totalPages}
                      onClick={() => handlePageChange(safePage + 1)}
                      className="h-8 w-8 cursor-pointer"
                      aria-label="Next page"
                    >
                      <ChevronRight size={14} />
                    </Button>
                  </div>
                </div>
              )}
            </>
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
        isOpen={Boolean(activeQuizResults)}
        onClose={() => setActiveQuizResults(null)}
        quizId={activeQuizResults?.quizId || null}
        initialStudentName={activeQuizResults?.studentName || null}
        initialBatch={activeQuizResults?.batch || null}
      />
    </AppLayout>
  );
}
