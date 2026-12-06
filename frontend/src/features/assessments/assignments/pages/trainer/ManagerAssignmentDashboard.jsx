import React, { useState, useMemo, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import AppLayout from "@/app/layouts/AppLayout";
import assignmentService from "../../services/assignmentService";
import DeleteDialog from "@/shared/components/DeleteDialog";
import { Plus, Calendar as CalendarIcon } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import { Calendar } from "@/shared/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/components/ui/popover";
import { format, parseISO } from "date-fns";
import { cn } from "@/lib/utils";
import { Button } from "@/shared/components/ui/button";

import PageHeader from "../../components/shared/PageHeader";
import StatsCard from "../../components/shared/StatsCard";
import AssignmentTable from "../../components/shared/AssignmentTable";
import { publishDataSync } from "@/shared/utils/dataSync";
import { queryClient, queryKeys } from "@/shared/lib/queryClient";
import {
  useAuthScope,
  useAssignmentsQuery,
  useCoursesQuery,
  useBatchesQuery,
  useStudentsAllQuery,
} from "@/shared/hooks/usePortalQueries";
import {
  StatsRowSkeleton,
  TableSkeleton,
  QueryErrorState,
  RefreshingPill,
} from "@/shared/components/ui/data-states";

export default function ManagerAssignmentDashboard() {
  const scope = useAuthScope();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [deleteTarget, setDeleteTarget] = useState(null);

  const selectedCourse = searchParams.get("course") || "All Courses";
  const selectedBatch = searchParams.get("batchId") || "All Batches";
  const selectedStatus = searchParams.get("status") || "All Statuses";
  const selectedDate = searchParams.get("dueDate") || "";

  const updateFilterParam = useCallback(
    (key, value, defaultValue) => {
      const next = new URLSearchParams(searchParams);
      if (!value || value === defaultValue) {
        next.delete(key);
      } else {
        next.set(key, value);
      }
      setSearchParams(next);
    },
    [searchParams, setSearchParams]
  );

  const setSelectedCourse = useCallback(
    (value) => updateFilterParam("course", value, "All Courses"),
    [updateFilterParam]
  );
  const setSelectedBatch = useCallback(
    (value) => updateFilterParam("batchId", value, "All Batches"),
    [updateFilterParam]
  );
  const setSelectedStatus = useCallback(
    (value) => updateFilterParam("status", value, "All Statuses"),
    [updateFilterParam]
  );
  const setSelectedDate = useCallback(
    (value) => updateFilterParam("dueDate", value, ""),
    [updateFilterParam]
  );

  const assignmentsQuery = useAssignmentsQuery();
  const submissionsQuery = useQuery({
    queryKey: queryKeys.submissions(scope, { source: "assignment-dashboard" }),
    queryFn: ({ signal }) => assignmentService.getSubmissions({}, { signal }),
  });
  const coursesQuery = useCoursesQuery();
  const batchesQuery = useBatchesQuery();

  const assignments = useMemo(
    () => (Array.isArray(assignmentsQuery.data) ? assignmentsQuery.data : []),
    [assignmentsQuery.data]
  );
  const submissions = useMemo(
    () => (Array.isArray(submissionsQuery.data) ? submissionsQuery.data : []),
    [submissionsQuery.data]
  );
  const courses = useMemo(
    () => (Array.isArray(coursesQuery.data) ? coursesQuery.data : []),
    [coursesQuery.data]
  );
  const batches = useMemo(
    () => (Array.isArray(batchesQuery.data) ? batchesQuery.data : []),
    [batchesQuery.data]
  );

  // Only load the full student list when an assignment explicitly targets Individual Students
  const hasIndividualScope = useMemo(
    () => assignments.some((a) => String(a.scope || "").trim() === "Individual Students"),
    [assignments]
  );
  const studentsQuery = useStudentsAllQuery({ enabled: hasIndividualScope });
  const students = useMemo(
    () => (Array.isArray(studentsQuery.data) ? studentsQuery.data : []),
    [studentsQuery.data]
  );

  const isInitialLoading =
    (assignmentsQuery.isPending && assignmentsQuery.data === undefined) ||
    (submissionsQuery.isPending && submissionsQuery.data === undefined);
  const isError =
    (assignmentsQuery.isError && assignmentsQuery.data === undefined) ||
    (submissionsQuery.isError && submissionsQuery.data === undefined);
  const isRefreshing =
    (assignmentsQuery.isFetching ||
      submissionsQuery.isFetching ||
      coursesQuery.isFetching ||
      batchesQuery.isFetching) &&
    !isInitialLoading;

  const handleConfirmDelete = useCallback(async () => {
    if (deleteTarget) {
      await assignmentService.deleteAssignment(deleteTarget);
      queryClient.setQueryData(queryKeys.trainerAssignments(scope), (prev) =>
        Array.isArray(prev) ? prev.filter((a) => a.id !== deleteTarget) : prev
      );
      setDeleteTarget(null);
      publishDataSync(["assignments", "submissions", "dashboard"]);
    }
  }, [deleteTarget, scope]);

  const handleResetFilters = useCallback(() => {
    setSearchParams(new URLSearchParams());
  }, [setSearchParams]);

  // Compute Stats
 // Compute Stats
const stats = useMemo(() => {

  // TOTAL ASSIGNMENTS
  const total = assignments.length;

  // ACTIVE ASSIGNMENTS
  // Draft should not come here
  // Completed should not come here
  const active = assignments.filter(a => {

    if (a.status === "Draft") return false;

    if (!a.dueDate) return false;

    const dueDate =
      new Date(a.dueDate).setHours(23, 59, 59, 999);

    return dueDate >= new Date();

  }).length;

  // PENDING REVIEW
  // Comes ONLY from submissions
  const pendingReview = submissions.filter(
    s =>
      s.status === "Submitted" ||
      s.status === "Pending" ||
      s.status === "Resubmitted" ||
      s.status === "Under Review" ||
      s.status === "Late Submitted"
  ).length;

  // REVIEWED
  // Comes ONLY from submissions
  const reviewed = submissions.filter(
    s => s.status === "Graded"
  ).length;

  // OVERDUE
  // Assignment deadline passed
  const overdue = assignments.filter(a => {

    if (a.status === "Draft") return false;

    if (!a.dueDate) return false;

    const dueDate =
      new Date(a.dueDate).setHours(23, 59, 59, 999);

    return dueDate < new Date();

  }).length;

  return {
    total,
    active,
    pendingReview,
    reviewed,
    overdue
  };

}, [assignments, submissions]);

  const enrichedAssignments = useMemo(() => {
    const batchByKey = new Map();
    batches.forEach((b) => {
      if (b?.id) batchByKey.set(String(b.id).trim().toLowerCase(), b);
      if (b?.name) batchByKey.set(String(b.name).trim().toLowerCase(), b);
      if (b?.title) batchByKey.set(String(b.title).trim().toLowerCase(), b);
    });
    const studentByToken = new Map();
    students.forEach((s) => {
      if (s?.id) studentByToken.set(String(s.id).trim().toLowerCase(), s);
      if (s?.name) studentByToken.set(String(s.name).trim().toLowerCase(), s);
    });

    return assignments.map((a) => {
      let computedStatus = a.status;
      if (a.status !== "Draft" && a.dueDate) {
        const dueDate = new Date(a.dueDate).setHours(23, 59, 59, 999);
        computedStatus = dueDate < new Date() ? "Completed" : "Active";
      }

      const resolvedBatchIds = [];
      const resolvedBatchNames = [];
      const addBatch = (b) => {
        if (!b) return;
        if (b.id && !resolvedBatchIds.includes(b.id)) resolvedBatchIds.push(b.id);
        const name = b.name || b.title || b.id;
        if (name && !resolvedBatchNames.includes(name)) resolvedBatchNames.push(name);
      };

      const scope = (a.scope || "").trim();
      let targetStudentsHint = "";
      if (scope === "Individual Students") {
        const tokens = String(a.batch || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);
        const names = [];
        tokens.forEach((tok) => {
          const st = studentByToken.get(tok.toLowerCase());
          if (st) {
            if (st.name) names.push(st.name);
            (st.batches || []).forEach((sb) => addBatch(batchByKey.get(String(sb.id || sb.name || "").toLowerCase()) || sb));
            if (st.batch && st.batch !== "Unassigned") {
              const matched = batchByKey.get(st.batch.trim().toLowerCase());
              if (matched) addBatch(matched);
              else if (!resolvedBatchNames.includes(st.batch.trim())) resolvedBatchNames.push(st.batch.trim());
            }
          }
        });
        targetStudentsHint = names.join(", ");
      } else if (scope === "Specific Batches") {
        const tokens = [a.batchId, ...String(a.batch || "").split(",").map((t) => t.trim())].filter(Boolean);
        tokens.forEach((tok) => addBatch(batchByKey.get(tok.toLowerCase())));
      } else {
        // Entire Course
        const cid = a.courseId != null ? String(a.courseId) : "";
        batches.forEach((b) => {
          const teachesCourse =
            (cid && (b.courseIds || []).some((idVal) => String(idVal) === cid)) ||
            (cid && (b.courses || []).some((c) => String(c.id) === cid));
          if (teachesCourse) addBatch(b);
        });
      }

      const backendBatchDisplay = a.batchDisplay && !String(a.batchDisplay).toUpperCase().startsWith("STU-")
        ? a.batchDisplay
        : "";
      const batchDisplay =
        backendBatchDisplay ||
        (resolvedBatchNames.length > 0 ? resolvedBatchNames.join(", ") : scope === "Entire Course" ? "All Batches" : "Unassigned");

      return {
        ...a,
        status: computedStatus,
        resolvedBatchIds,
        batchDisplay,
        targetStudentsHint,
      };
    });
  }, [assignments, batches, students]);

  // Filtered list
  const filteredAssignments = useMemo(() => {
    return enrichedAssignments.filter((a) => {
      const courseParamObj = courses.find((c) => String(c.id) === String(selectedCourse));
      const matchesCourse =
        selectedCourse === "All Courses" ||
        a.course === selectedCourse ||
        String(a.courseId) === String(selectedCourse) ||
        (courseParamObj && a.course === courseParamObj.title);

      const selectedBatchObj = batches.find((b) => b.id === selectedBatch);
      const selectedBatchKeys = new Set(
        [selectedBatch, selectedBatchObj?.name, selectedBatchObj?.title]
          .filter(Boolean)
          .map((v) => String(v).trim().toLowerCase())
      );
      const batchDisplayTokens = String(a.batchDisplay || "")
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      const matchesBatch =
        selectedBatch === "All Batches" ||
        a.resolvedBatchIds.includes(selectedBatch) ||
        (a.batch && selectedBatchKeys.has(String(a.batch).trim().toLowerCase())) ||
        batchDisplayTokens.some((tok) => selectedBatchKeys.has(tok));

      const matchesStatus =
        selectedStatus === "All Statuses" ||
        a.status === selectedStatus;

      const matchesDate =
        !selectedDate ||
        (a.dueDate && new Date(a.dueDate).toLocaleDateString("en-CA") === selectedDate);

      return matchesCourse && matchesBatch && matchesStatus && matchesDate;
    });
  }, [enrichedAssignments, courses, batches, selectedCourse, selectedBatch, selectedStatus, selectedDate]);

  return (
    <AppLayout>
      <div className="max-w-[1400px] mx-auto w-full space-y-6 animate-fadeIn pb-12">
        {/* Page Header */}
        <PageHeader
          title="Assignment Dashboard"
          subtitle="Manage curricula coursework, assignments, and review learner submissions."
        >
          <div className="flex items-center gap-2.5">
            <RefreshingPill refreshing={isRefreshing} />
            <button
              onClick={() => navigate("/trainer/assignments/create")}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-md text-[13px] font-medium text-white bg-[#6C1D5F] hover:bg-[#4A1E47] transition-colors shadow-sm cursor-pointer"
            >
              <Plus size={14} /> Create Assignment
            </button>
          </div>
        </PageHeader>

        {/* Stats */}
        {isInitialLoading ? (
          <StatsRowSkeleton count={5} className="grid-cols-2 lg:grid-cols-5" />
        ) : !isError ? (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <StatsCard
              label="Total Assignments"
              value={stats.total}
              accentColor="#6C1D5F"
              onClick={() => setSelectedStatus("All Statuses")}
            />
            <StatsCard
              label="Active Assignments"
              value={stats.active}
              accentColor="#01AC9F"
              onClick={() => setSelectedStatus(selectedStatus === "Active" ? "All Statuses" : "Active")}
            />
            <StatsCard
              label="Pending Review Submissions"
              value={stats.pendingReview}
              accentColor="#f59e0b"
              onClick={() => {
                const params = new URLSearchParams({ type: "Assignments", view: "needsGrading" });
                const matchedCourse = courses.find(
                  (c) => c.title === selectedCourse || String(c.id) === String(selectedCourse)
                );
                if (matchedCourse?.id) params.set("courseId", String(matchedCourse.id));
                if (selectedBatch !== "All Batches") params.set("batchId", selectedBatch);
                navigate(`/trainer/gradebook?${params.toString()}`);
              }}
            />
            <StatsCard
              label="Reviewed Submissions"
              value={stats.reviewed}
              accentColor="#6366f1"
              onClick={() => {
                const params = new URLSearchParams({ type: "Assignments", view: "completed", status: "Graded" });
                const matchedCourse = courses.find(
                  (c) => c.title === selectedCourse || String(c.id) === String(selectedCourse)
                );
                if (matchedCourse?.id) params.set("courseId", String(matchedCourse.id));
                if (selectedBatch !== "All Batches") params.set("batchId", selectedBatch);
                navigate(`/trainer/gradebook?${params.toString()}`);
              }}
            />
            <StatsCard
              label="Overdue"
              value={<span className="text-rose-600">{stats.overdue}</span>}
              accentColor="#e11d48"
              className="bg-rose-50/50 border-rose-100"
              onClick={() => setSelectedStatus(selectedStatus === "Completed" ? "All Statuses" : "Completed")}
            />
          </div>
        ) : null}

        {/* Filters */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-sm">
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1.5">Course</label>
              <Select value={selectedCourse} onValueChange={setSelectedCourse}>
                <SelectTrigger className="w-full rounded-lg border border-slate-200 bg-white text-[13px] px-3 py-2 outline-none focus:border-[#6C1D5F] text-slate-700 h-9 font-semibold">
                  <SelectValue placeholder="All Courses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All Courses">All Courses</SelectItem>
                  {courses.map(c => <SelectItem key={c.id} value={c.title}>{c.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex-1 min-w-[150px]">
              <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1.5">Batch</label>
              <Select value={selectedBatch} onValueChange={setSelectedBatch}>
                <SelectTrigger className="w-full rounded-lg border border-slate-200 bg-white text-[13px] px-3 py-2 outline-none focus:border-[#6C1D5F] text-slate-700 h-9 font-semibold">
                  <SelectValue placeholder="All Batches" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All Batches">All Batches</SelectItem>
                  {batches.map(b => {
                    const bName = b.name || b.title || b.id;
                    return <SelectItem key={b.id} value={b.id}>{bName}</SelectItem>;
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="flex-1 min-w-[180px]">
              <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1.5">Status</label>
              <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                <SelectTrigger className="w-full rounded-lg border border-slate-200 bg-white text-[13px] px-3 py-2 outline-none focus:border-[#6C1D5F] text-slate-700 h-9 font-semibold">
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All Statuses">All Statuses</SelectItem>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Draft">Draft</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex-1 min-w-[150px] flex flex-col justify-end">
              <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1.5">Due Date</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    type="button"
                    className={cn(
                      "w-full justify-start text-left font-normal border border-slate-200 bg-white hover:bg-slate-50/50 rounded-lg text-slate-700 text-xs h-9 px-3",
                      !selectedDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4 text-slate-400" />
                    {selectedDate ? format(parseISO(selectedDate), "PPP") : <span>Pick due date</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 bg-white border border-slate-200 shadow-md" align="start">
                  <Calendar
                    mode="single"
                    selected={selectedDate ? parseISO(selectedDate) : undefined}
                    onSelect={(date) => setSelectedDate(date ? format(date, "yyyy-MM-dd") : "")}
                    initialFocus
                    className="[--primary:#6C1D5F] [--primary-foreground:#ffffff] [--accent:rgba(108,29,95,0.1)] [--accent-foreground:#6C1D5F]"
                  />
                </PopoverContent>
              </Popover>
            </div>
            <button
              onClick={handleResetFilters}
              className="bg-slate-100 hover:bg-slate-200 text-slate-600 px-5 py-2 rounded-lg text-[12px] font-bold border border-slate-200/80 transition-colors whitespace-nowrap cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        </div>

        {/* Table */}
        {isInitialLoading ? (
          <TableSkeleton rows={6} columns={7} />
        ) : isError ? (
          <QueryErrorState
            title="Unable to load assignments"
            message="We couldn't retrieve your assignments and submissions right now. Please try again."
            onRetry={() => {
              assignmentsQuery.refetch();
              submissionsQuery.refetch();
              coursesQuery.refetch();
              batchesQuery.refetch();
            }}
          />
        ) : (
          <AssignmentTable
            assignments={filteredAssignments}
            activeBatchFilter={selectedBatch}
            onDelete={(id) => setDeleteTarget(id)}
          />
        )}
      </div>

      <DeleteDialog
        show={!!deleteTarget}
        title="Delete Assignment"
        message="Are you sure you want to delete this assignment? This action cannot be undone."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </AppLayout>
  );
}
