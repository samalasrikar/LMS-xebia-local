import React, { useState, useMemo, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Search, Plus, Layers, Users, Calendar, AlertTriangle,
  Edit2, Trash2, Download, ChevronLeft, ChevronRight, SlidersHorizontal, X, GraduationCap, BookOpen
} from "lucide-react";
import AppLayout from "@/app/layouts/AppLayout";
import DeleteDialog from "@/shared/components/DeleteDialog";
import ManageBatchTrainersModal from "@/features/batches/components/ManageBatchTrainersModal";
import EmptyState from "@/shared/components/EmptyState";
import ActionMenu from "@/shared/components/ui/action-menu";
import batchService from "../services/batchService";
import { useAuth } from "@/features/auth/context/AuthContext";
import { publishDataSync } from "@/shared/utils/dataSync";
import { useBatchesQuery, useAssignmentConflictsQuery } from "@/shared/hooks/usePortalQueries";
import {
  StatsRowSkeleton,
  TableSkeleton,
  QueryErrorState,
  RefreshingPill,
} from "@/shared/components/ui/data-states";

import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Badge } from "@/shared/components/ui/badge";
import { Card, CardContent } from "@/shared/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";

export default function BatchDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [manageTrainersBatch, setManageTrainersBatch] = useState(null);

  const searchTerm = searchParams.get("q") || "";
  const statusFilter = searchParams.get("status") || "All";
  const courseFilter = searchParams.get("course") || "All";
  const parsedPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const currentPage = Number.isNaN(parsedPage) || parsedPage < 1 ? 1 : parsedPage;

  const updateFilters = useCallback(
    (updates, options = { replace: false }) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          Object.entries(updates).forEach(([key, value]) => {
            if (
              value == null ||
              value === "" ||
              value === "All" ||
              (key === "page" && Number(value) <= 1)
            ) {
              next.delete(key);
            } else {
              next.set(key, String(value));
            }
          });
          return next;
        },
        options
      );
    },
    [setSearchParams]
  );

  // More Filters state
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [instructorFilter, setInstructorFilter] = useState("");
  const [startDateFrom, setStartDateFrom] = useState("");
  const [endDateBefore, setEndDateBefore] = useState("");

  // Export state
  const [isExporting, setIsExporting] = useState(false);

  const ROWS_PER_PAGE = 8;

  const batchesQuery = useBatchesQuery();
  const conflictsQuery = useAssignmentConflictsQuery(isAdmin);

  const batches = useMemo(
    () => (Array.isArray(batchesQuery.data) ? batchesQuery.data : []),
    [batchesQuery.data]
  );
  const assignmentConflicts = conflictsQuery.data ?? null;

  const isInitialLoading = batchesQuery.isPending && batchesQuery.data === undefined;
  const isError = batchesQuery.isError && batchesQuery.data === undefined;
  const isRefreshing =
    (batchesQuery.isFetching || conflictsQuery.isFetching) && !isInitialLoading;

  const fetchBatches = useCallback(() => {
    batchesQuery.refetch();
    if (isAdmin) conflictsQuery.refetch();
  }, [batchesQuery, conflictsQuery, isAdmin]);

  const uniqueCourses = useMemo(() => {
    const set = new Set();
    batches.forEach((b) => {
      if (Array.isArray(b.courses) && b.courses.length > 0) {
        b.courses.forEach((c) => c?.title && set.add(c.title));
      } else if (b.course) {
        b.course
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((t) => set.add(t));
      }
    });
    return Array.from(set);
  }, [batches]);

  const filteredBatches = useMemo(() => {
    return batches.filter(b => {
      const courseTitles = Array.isArray(b.courses) && b.courses.length > 0
        ? b.courses.map((c) => c.title).filter(Boolean)
        : (b.course || "").split(",").map((s) => s.trim()).filter(Boolean);
      const courseSearchText = courseTitles.join(" ").toLowerCase();

      const matchSearch = b.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        courseSearchText.includes(searchTerm.toLowerCase()) ||
        b.instructor?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        b.id?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchStatus = statusFilter === "All" || b.status === statusFilter;
      const matchCourse = courseFilter === "All" || courseTitles.includes(courseFilter);
      const matchInstructor = !instructorFilter.trim() ||
        b.instructor?.toLowerCase().includes(instructorFilter.toLowerCase());
      const matchStartFrom = !startDateFrom || (b.startDate && b.startDate >= startDateFrom);
      const matchEndBefore = !endDateBefore || (b.endDate && b.endDate <= endDateBefore);
      return matchSearch && matchStatus && matchCourse && matchInstructor && matchStartFrom && matchEndBefore;
    });
  }, [batches, searchTerm, statusFilter, courseFilter, instructorFilter, startDateFrom, endDateBefore]);

  const totalPages = Math.max(1, Math.ceil(filteredBatches.length / ROWS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedBatches = filteredBatches.slice(
    (safePage - 1) * ROWS_PER_PAGE,
    safePage * ROWS_PER_PAGE
  );

  const handleConfirmDelete = async () => {
    if (deleteTarget) {
      await batchService.deleteBatch(deleteTarget.id);
      setDeleteTarget(null);
      publishDataSync(["batches", "learners", "trainers", "courses", "dashboard"]);
    }
  };

  const hasMoreFiltersActive = (isAdmin && instructorFilter.trim()) || startDateFrom || endDateBefore;

  const clearMoreFilters = () => {
    setInstructorFilter("");
    setStartDateFrom("");
    setEndDateBefore("");
    updateFilters({ page: 1 });
  };

  const handleExport = () => {
    setIsExporting(true);
    try {
      const headers = ["ID", "Name", "Course", "Instructor", "Start Date", "End Date", "Enrolled", "Capacity", "Status"];
      const rows = filteredBatches.map(b => [
        b.id || "",
        b.name || "",
        b.course || "",
        b.instructor || "",
        b.startDate || "",
        b.endDate || "",
        b.enrolled ?? "",
        b.capacity ?? "",
        b.status || "",
      ]);

      const csvContent = [headers, ...rows]
        .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
        .join("\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `batches_export_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  };

  // Stats
  const stats = useMemo(() => ({
    active: batches.filter(b => b.status === "Active").length,
    totalStudents: batches.reduce((s, b) => s + (b.enrolled || 0), 0),
    upcoming: batches.filter(b => b.status === "Upcoming").length,
  }), [batches]);

  const statusColor = (status) => {
    if (status === "Active") return "bg-green-100 text-green-700";
    if (status === "Upcoming") return "bg-orange-100 text-orange-700";
    if (status === "Completed") return "bg-slate-100 text-slate-500";
    return "bg-slate-100 text-slate-500";
  };

  return (
    <AppLayout>
      <div className="space-y-6" style={{ fontFamily: "'Geist', sans-serif" }}>

        {/* ── Page Header ── */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black text-slate-800 tracking-tight leading-none">
              {isAdmin ? "Batch Management" : "My Assigned Batches"}
            </h1>
            <p className="text-slate-400 text-xs mt-2">
              {isAdmin
                ? "Configure cohorts, assign trainers, link courses, and enroll corporate learners."
                : "Read-only overview of cohorts assigned to you by the Administrator."}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <RefreshingPill refreshing={isRefreshing} />
            {isAdmin && (
              <Button
                onClick={() => navigate("/admin/batches/create")}
                className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-sm cursor-pointer transition-all h-9"
              >
                <Plus size={15} />
                <span>Create Batch</span>
              </Button>
            )}
          </div>
        </div>

        {/* ── Stats Cards ── */}
        {isInitialLoading ? (
          <StatsRowSkeleton count={3} className="grid-cols-1 sm:grid-cols-3" />
        ) : !isError ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card
              onClick={() => updateFilters({ status: statusFilter === "Active" ? "All" : "Active", page: 1 })}
              className="bg-white border-slate-100 shadow-sm hover:shadow-md hover:border-[#6C1D5F]/30 transition-all cursor-pointer"
            >
              <CardContent className="p-5 flex justify-between items-start w-full">
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Active Batches</p>
                  <h3 className="text-3xl font-black text-slate-800">{stats.active}</h3>
                  <div className="mt-2 flex items-center gap-1 text-[10px] text-emerald-700 font-semibold">
                    <span>{stats.active > 0 ? "Currently running cohorts" : "No active cohorts"}</span>
                  </div>
                </div>
                <div className="w-10 h-10 bg-[#6C1D5F]/10 rounded-lg flex items-center justify-center text-[#6C1D5F] shrink-0">
                  <Layers size={18} />
                </div>
              </CardContent>
            </Card>

            <Card
              onClick={() => navigate(isAdmin ? "/learners" : "/trainer/learners")}
              className="bg-white border-slate-100 shadow-sm hover:shadow-md hover:border-purple-300 transition-all cursor-pointer"
            >
              <CardContent className="p-5 flex justify-between items-start w-full">
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Total Students</p>
                  <h3 className="text-3xl font-black text-slate-800">{stats.totalStudents.toLocaleString()}</h3>
                  <div className="mt-2 flex items-center gap-1 text-[10px] text-slate-500 font-semibold">
                    <span>{stats.totalStudents > 0 ? "Enrolled across visible batches" : "No learners enrolled yet"}</span>
                  </div>
                </div>
                <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center text-purple-600 shrink-0">
                  <Users size={18} />
                </div>
              </CardContent>
            </Card>

            <Card
              onClick={() => updateFilters({ status: statusFilter === "Upcoming" ? "All" : "Upcoming", page: 1 })}
              className="bg-white border-slate-100 shadow-sm hover:shadow-md hover:border-orange-300 transition-all cursor-pointer"
            >
              <CardContent className="p-5 flex justify-between items-start w-full">
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Upcoming Cohorts</p>
                  <h3 className="text-3xl font-black text-slate-800">{stats.upcoming}</h3>
                  <div className={`mt-2 flex items-center gap-1 text-[10px] font-bold ${stats.upcoming > 0 ? "text-orange-600" : "text-slate-500"}`}>
                    <Calendar size={11} />
                    <span>{stats.upcoming > 0 ? "Scheduled upcoming cohorts" : "No upcoming cohorts"}</span>
                  </div>
                </div>
                <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center text-orange-500 shrink-0">
                  <Calendar size={18} />
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}

        {isAdmin && assignmentConflicts && assignmentConflicts.totalConflictCount > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-4 space-y-2 shadow-xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={17} className="text-amber-700 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-bold text-amber-900">
                  Trainer Assignment Conflicts Detected ({assignmentConflicts.totalConflictCount})
                </p>
                <p className="text-[11px] text-amber-800">
                  Only one active trainer per student-course is allowed. Resolve conflicted batch-course assignments below; no legacy records were deleted automatically.
                </p>
                <div className="space-y-1.5 pt-1">
                  {(assignmentConflicts.conflicts || []).map((conflict, idx) => {
                    const matchedBatch = batches.find((b) => b.id === conflict.batchId);
                    return (
                      <div
                        key={`${conflict.conflictType}-${conflict.batchId || conflict.studentId}-${conflict.courseId}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/85 border border-amber-200 px-3 py-2 text-[11px]"
                      >
                        <span className="text-slate-800 font-semibold [overflow-wrap:anywhere]">
                          {conflict.message}
                        </span>
                        {conflict.batchId && (
                          <Button
                            type="button"
                            size="xs"
                            onClick={() =>
                              setManageTrainersBatch(
                                matchedBatch || { id: conflict.batchId, name: conflict.batchName || conflict.batchId }
                              )
                            }
                            className="h-7 px-2.5 bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold cursor-pointer shrink-0"
                          >
                            Resolve Trainers
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Table Card ── */}
        <div className="bg-white border border-slate-100 rounded-xl shadow-sm overflow-hidden">

          {/* Filters toolbar */}
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-[260px]">
              <div className="relative flex-1 max-w-sm group">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#6C1D5F] transition-colors z-10" />
                <Input
                  type="text"
                  placeholder="Search batch name or course..."
                  className="w-full pl-9 pr-4 bg-slate-50 border-transparent rounded-lg text-xs outline-none focus:bg-white focus:border-slate-200 transition-all text-slate-700 font-semibold h-8"
                  value={searchTerm}
                  onChange={e => updateFilters({ q: e.target.value, page: 1 }, { replace: true })}
                />
              </div>

              <Select value={statusFilter} onValueChange={val => updateFilters({ status: val, page: 1 })}>
                <SelectTrigger className="bg-slate-50 border-none text-xs font-bold rounded-lg h-8 text-slate-600 w-[120px]">
                  <SelectValue placeholder="Status: All" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">Status: All</SelectItem>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                  <SelectItem value="Upcoming">Upcoming</SelectItem>
                </SelectContent>
              </Select>

              <Select value={courseFilter} onValueChange={val => updateFilters({ course: val, page: 1 })}>
                <SelectTrigger className="bg-slate-50 border-none text-xs font-bold rounded-lg h-8 text-slate-600 max-w-[200px]">
                  <SelectValue placeholder="Course: All" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">Course: All</SelectItem>
                  {uniqueCourses.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                className={`flex items-center gap-1.5 px-3 text-xs font-bold rounded-lg h-8 cursor-pointer transition-colors ${
                  showMoreFilters || hasMoreFiltersActive
                    ? "bg-[#6C1D5F]/10 border-[#6C1D5F]/30 text-[#6C1D5F]"
                    : "text-slate-500"
                }`}
                onClick={() => setShowMoreFilters(v => !v)}
              >
                <SlidersHorizontal size={13} />
                <span>More Filters</span>
                {hasMoreFiltersActive && (
                  <span className="ml-1 w-4 h-4 bg-[#6C1D5F] text-white rounded-full text-[9px] flex items-center justify-center font-black">
                    {[(isAdmin ? instructorFilter : ""), startDateFrom, endDateBefore].filter(Boolean).length}
                  </span>
                )}
              </Button>
              <Button
                variant="outline"
                className="flex items-center gap-1.5 px-3 text-xs font-bold text-slate-500 rounded-lg h-8 cursor-pointer"
                onClick={handleExport}
                disabled={isExporting}
              >
                <Download size={13} className={isExporting ? "animate-bounce" : ""} />
                <span>{isExporting ? "Exporting…" : "Export"}</span>
              </Button>
            </div>
          </div>

          {/* ── More Filters Panel ── */}
          {showMoreFilters && (
            <div className="px-4 py-3 bg-slate-50/60 border-b border-slate-100 flex flex-wrap items-end gap-4">
              {isAdmin && (
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Instructor</label>
                  <Input
                    type="text"
                    placeholder="Filter by instructor..."
                    className="h-8 text-xs font-semibold bg-white border-slate-200 rounded-lg w-48"
                    value={instructorFilter}
                    onChange={e => { setInstructorFilter(e.target.value); updateFilters({ page: 1 }, { replace: true }); }}
                  />
                </div>
              )}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Start Date From</label>
                <Input
                  type="date"
                  className="h-8 text-xs font-semibold bg-white border-slate-200 rounded-lg w-40 cursor-pointer"
                  value={startDateFrom}
                  onChange={e => { setStartDateFrom(e.target.value); updateFilters({ page: 1 }, { replace: true }); }}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">End Date Before</label>
                <Input
                  type="date"
                  className="h-8 text-xs font-semibold bg-white border-slate-200 rounded-lg w-40 cursor-pointer"
                  value={endDateBefore}
                  onChange={e => { setEndDateBefore(e.target.value); updateFilters({ page: 1 }, { replace: true }); }}
                />
              </div>
              {hasMoreFiltersActive && (
                <Button
                  variant="ghost"
                  className="h-8 text-xs font-bold text-rose-500 hover:text-rose-600 hover:bg-rose-50 px-3 rounded-lg flex items-center gap-1.5 cursor-pointer"
                  onClick={clearMoreFilters}
                >
                  <X size={12} />
                  Clear Filters
                </Button>
              )}
            </div>
          )}

          {/* Table */}
          {isInitialLoading ? (
            <div className="p-4">
              <TableSkeleton rows={6} columns={6} />
            </div>
          ) : isError ? (
            <div className="p-6">
              <QueryErrorState
                title="Unable to load batches"
                message="We couldn't fetch batch cohorts right now. Please try again."
                onRetry={() => batchesQuery.refetch()}
              />
            </div>
          ) : paginatedBatches.length === 0 ? (
            <div className="p-8 sm:p-10">
              <EmptyState
                icon={Layers}
                title={!isAdmin && batches.length === 0 ? "No batches assigned yet" : "No matching batches found"}
                description={
                  !isAdmin && batches.length === 0
                    ? "Once an LMS administrator assigns courses in a batch to your account, they will appear here."
                    : "Try adjusting your search query or filter criteria."
                }
              />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50/70 hover:bg-slate-50/70 border-b border-slate-100">
                      <TableHead className="px-6 py-3 text-[10px] text-slate-400 font-bold uppercase tracking-wider h-10">Batch Name</TableHead>
                      <TableHead className="px-6 py-3 text-[10px] text-slate-400 font-bold uppercase tracking-wider h-10">
                        {isAdmin ? "Courses & Trainers" : "Assigned Courses"}
                      </TableHead>
                      <TableHead className="px-6 py-3 text-[10px] text-slate-400 font-bold uppercase tracking-wider h-10">Enrollment</TableHead>
                      <TableHead className="px-6 py-3 text-[10px] text-slate-400 font-bold uppercase tracking-wider h-10">Date Range</TableHead>
                      <TableHead className="px-6 py-3 text-[10px] text-slate-400 font-bold uppercase tracking-wider h-10">Status</TableHead>
                      <TableHead className="px-6 py-3 text-[10px] text-slate-400 font-bold uppercase tracking-wider h-10 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedBatches.map(batch => {
                      const pct = batch.capacity ? Math.round((batch.enrolled / batch.capacity) * 100) : 0;
                      const courseSummaries = Array.isArray(batch.courseTrainerSummaries) && batch.courseTrainerSummaries.length > 0
                        ? batch.courseTrainerSummaries
                        : (Array.isArray(batch.courses) ? batch.courses.map((c) => ({ courseId: c.id, courseTitle: c.title, trainers: [] })) : []);
                      const unassignedCount = Number(batch.unassignedCourseCount || 0);
                      return (
                        <TableRow key={batch.id} className="hover:bg-slate-50/40 transition-colors group border-b border-slate-100">
                          <TableCell className="px-6 py-4 align-top">
                            <p className="text-sm font-bold text-slate-700 [overflow-wrap:anywhere]">{batch.name}</p>
                            <p className="text-[10px] text-slate-400 mt-0.5 font-mono">ID: {batch.id}</p>
                          </TableCell>
                          <TableCell className={`px-6 py-4 align-top ${isAdmin ? "min-w-[240px]" : "min-w-[180px]"}`}>
                            {courseSummaries.length === 0 ? (
                              <span className="text-xs text-slate-400 italic">No courses</span>
                            ) : (
                              <div className="space-y-1.5">
                                {courseSummaries.map((cs) => (
                                  <div key={cs.courseId || cs.courseTitle} className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                    {cs.courseId ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          navigate(
                                            isAdmin
                                              ? `/courses/${encodeURIComponent(cs.courseId)}`
                                              : `/trainer/courses?courseId=${encodeURIComponent(cs.courseId)}&batchId=${encodeURIComponent(batch.id)}`
                                          )
                                        }
                                        title="View Batch Course"
                                        className="px-2 py-0.5 rounded bg-[#6C1D5F]/10 hover:bg-[#6C1D5F]/20 text-[#6C1D5F] font-semibold [overflow-wrap:anywhere] cursor-pointer transition-colors"
                                      >
                                        {cs.courseTitle}
                                      </button>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded bg-[#6C1D5F]/10 text-[#6C1D5F] font-semibold [overflow-wrap:anywhere]">
                                        {cs.courseTitle}
                                      </span>
                                    )}
                                    {isAdmin && (
                                      <>
                                        <span className="text-slate-400">→</span>
                                        {Array.isArray(cs.trainers) && cs.trainers.length > 0 ? (
                                          <span className="inline-flex flex-wrap items-center gap-1.5">
                                            <span className="text-slate-600 font-medium [overflow-wrap:anywhere]">
                                              {cs.trainers.map((t) => t.name).join(", ")}
                                            </span>
                                            {cs.trainers.length > 1 && (
                                              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                                                Conflict
                                              </span>
                                            )}
                                          </span>
                                        ) : (
                                          <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">
                                            Unassigned
                                          </span>
                                        )}
                                      </>
                                    )}
                                  </div>
                                ))}
                                {isAdmin && unassignedCount > 0 && (
                                  <p className="text-[10px] font-semibold text-amber-700">
                                    {unassignedCount} course{unassignedCount === 1 ? "" : "s"} awaiting trainer assignment
                                  </p>
                                )}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="px-6 py-4 align-top">
                            <div className="flex items-center gap-3">
                              <div className="w-20 bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-[#6C1D5F] h-full rounded-full transition-all"
                                  style={{ width: `${Math.min(pct, 100)}%` }}
                                />
                              </div>
                              <span className="text-[11px] font-medium text-slate-400">
                                {batch.enrolled || 0}/{batch.capacity || 0}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="px-6 py-4 align-top text-xs text-slate-500">
                            {batch.startDate && batch.endDate
                              ? `${batch.startDate} - ${batch.endDate}`
                              : "—"}
                          </TableCell>
                          <TableCell className="px-6 py-4 align-top">
                            <Badge className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border-none pointer-events-none ${statusColor(batch.status)}`}>
                              {batch.status || "—"}
                            </Badge>
                          </TableCell>
                          <TableCell className="px-6 py-4 align-top text-right">
                            <ActionMenu
                              label={`Actions for ${batch.name}`}
                              items={[
                                {
                                  label: "View Learners",
                                  icon: GraduationCap,
                                  onSelect: () =>
                                    navigate(
                                      isAdmin
                                        ? `/learners?batch=${encodeURIComponent(batch.id)}`
                                        : `/trainer/learners?batch=${encodeURIComponent(batch.id)}`
                                    ),
                                },
                                {
                                  label: "View Batch Courses",
                                  icon: BookOpen,
                                  hidden: isAdmin,
                                  onSelect: () =>
                                    navigate(`/trainer/courses?batchId=${encodeURIComponent(batch.id)}`),
                                },
                                {
                                  label: "Manage Trainers",
                                  icon: Users,
                                  hidden: !isAdmin,
                                  onSelect: () => setManageTrainersBatch(batch),
                                },
                                {
                                  label: "Edit Batch",
                                  icon: Edit2,
                                  hidden: !isAdmin,
                                  onSelect: () => navigate(`/admin/batches/edit/${batch.id}`),
                                },
                                {
                                  label: "Delete",
                                  icon: Trash2,
                                  hidden: !isAdmin,
                                  destructive: true,
                                  onSelect: () => setDeleteTarget(batch),
                                },
                              ]}
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between">
                <p className="text-[11px] text-slate-400">
                  Showing {(safePage - 1) * ROWS_PER_PAGE + 1}–{Math.min(safePage * ROWS_PER_PAGE, filteredBatches.length)} of {filteredBatches.length} batches
                </p>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={safePage === 1}
                    onClick={() => updateFilters({ page: Math.max(1, safePage - 1) })}
                    className="text-slate-400 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <ChevronLeft size={15} />
                  </Button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                    <Button
                      key={page}
                      onClick={() => updateFilters({ page })}
                      className={`w-7 h-7 text-[11px] font-bold rounded transition-all ${
                        safePage === page
                          ? "bg-[#6C1D5F] text-white hover:bg-[#6C1D5F]/90"
                          : "text-slate-500 hover:bg-slate-100"
                      }`}
                      size="xs"
                    >
                      {page}
                    </Button>
                  ))}
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={safePage === totalPages}
                    onClick={() => updateFilters({ page: Math.min(totalPages, safePage + 1) })}
                    className="text-slate-400 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <ChevronRight size={15} />
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>

      </div>

      <DeleteDialog
        show={!!deleteTarget}
        title="Delete Batch"
        itemName={deleteTarget?.name}
        message="Are you sure you want to permanently delete this batch? This action cannot be undone."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <ManageBatchTrainersModal
        batch={manageTrainersBatch}
        open={Boolean(manageTrainersBatch)}
        onOpenChange={(open) => !open && setManageTrainersBatch(null)}
        onSaved={fetchBatches}
      />
    </AppLayout>
  );
}
