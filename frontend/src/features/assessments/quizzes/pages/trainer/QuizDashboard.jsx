import React, { useState, useMemo, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Search, Plus, FileSpreadsheet, Eye, Edit2, Trash2,
  HelpCircle, Award, BookOpen, Layers, CheckCircle2
} from "lucide-react";
import AppLayout from "@/app/layouts/AppLayout";
import DeleteDialog from "@/shared/components/DeleteDialog";
import ActionMenu from "@/shared/components/ui/action-menu";
import { Skeleton } from "@/shared/components/ui/skeleton";
import {
  StatsRowSkeleton,
  TableSkeleton,
  QueryErrorState,
  RefreshingPill,
} from "@/shared/components/ui/data-states";
import {
  useQuizzesQuery,
  useQuizStatsQuery,
  useCoursesQuery,
  useBatchesQuery,
  useStudentsAllQuery,
} from "@/shared/hooks/usePortalQueries";
import { publishDataSync } from "@/shared/utils/dataSync";
import quizService from "../../services/quizService";

import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Badge } from "@/shared/components/ui/badge";
import { Card, CardContent } from "@/shared/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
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

// Modals
import CreateQuizModal from "../../components/trainer/CreateQuizModal";
import ViewResultsModal from "../../components/trainer/ViewResultsModal";

export default function QuizDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // URL-synced search & filter state
  const searchTerm = searchParams.get("q") || "";
  const selectedCourse = searchParams.get("courseId") || "All Courses";
  const selectedBatch = searchParams.get("batchId") || "All Batches";
  const rawTab = searchParams.get("tab") || "All Quizzes";
  const activeTab = ["All Quizzes", "Published", "Draft", "Archived"].includes(rawTab)
    ? rawTab
    : "All Quizzes";
  const resultsQuizId = searchParams.get("quizId") || null;

  const quizzesQuery = useQuizzesQuery();
  const quizStatsQuery = useQuizStatsQuery();
  const coursesQuery = useCoursesQuery();
  const batchesQuery = useBatchesQuery();
  const studentsQuery = useStudentsAllQuery({ enabled: selectedBatch !== "All Batches" });

  const quizzes = useMemo(() => quizzesQuery.data ?? [], [quizzesQuery.data]);
  const courses = useMemo(() => coursesQuery.data ?? [], [coursesQuery.data]);
  const batches = useMemo(() => batchesQuery.data ?? [], [batchesQuery.data]);
  const students = useMemo(() => studentsQuery.data ?? [], [studentsQuery.data]);

  const isInitialLoading = quizzesQuery.isPending && quizzesQuery.data === undefined;
  const isStatsLoading = quizStatsQuery.isPending && quizStatsQuery.data === undefined;
  const isRefreshing = (quizzesQuery.isFetching || quizStatsQuery.isFetching) && !isInitialLoading;
  const hasFatalError = quizzesQuery.isError && quizzesQuery.data === undefined;

  const updateFilters = useCallback(
    (updates, options = { replace: false }) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          Object.entries(updates).forEach(([key, value]) => {
            if (
              value == null ||
              value === "" ||
              value === "All Courses" ||
              value === "All Batches" ||
              (key === "tab" && value === "All Quizzes")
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

  // Create / Edit modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingQuizId, setEditingQuizId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchDashboardData = useCallback(() => {
    publishDataSync(["quizzes"]);
  }, []);

  const handleConfirmDelete = async () => {
    if (deleteTarget) {
      await quizService.deleteQuiz(deleteTarget.id);
      if (resultsQuizId && String(deleteTarget.id) === String(resultsQuizId)) {
        updateFilters({ quizId: null }, { replace: true });
      }
      setDeleteTarget(null);
      fetchDashboardData();
    }
  };

  const batchLookup = useMemo(() => {
    const map = new Map();
    batches.forEach((b) => {
      if (b?.id) map.set(String(b.id).toLowerCase(), b);
      if (b?.name) map.set(String(b.name).trim().toLowerCase(), b);
    });
    return map;
  }, [batches]);

  const studentBatchByKey = useMemo(() => {
    const map = new Map();
    students.forEach((s) => {
      const bId = s?.batchId ? String(s.batchId) : "";
      const bName = s?.batch ? String(s.batch) : "";
      const resolved = bId || bName;
      if (!resolved) return;
      if (s?.id) map.set(String(s.id).trim().toLowerCase(), resolved);
      if (s?.name) map.set(String(s.name).trim().toLowerCase(), resolved);
    });
    return map;
  }, [students]);

  // Filter logic
  const filteredQuizzes = useMemo(() => {
    return quizzes.filter(q => {
      const matchesSearch =
        !searchTerm ||
        q.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        q.description?.toLowerCase().includes(searchTerm.toLowerCase());

      const courseObj = courses.find(c => String(c.id) === String(q.courseId));
      const courseTitle = courseObj ? courseObj.title : q.course;

      const matchesCourse = selectedCourse === "All Courses" ||
        String(q.courseId) === String(selectedCourse) ||
        courseTitle === selectedCourse;

      let matchesBatch = true;
      if (selectedBatch !== "All Batches") {
        const targetBatchObj = batchLookup.get(String(selectedBatch).trim().toLowerCase());
        const targetBatchId = targetBatchObj?.id ? String(targetBatchObj.id) : String(selectedBatch);
        const targetBatchName = targetBatchObj?.name ? String(targetBatchObj.name).toLowerCase() : "";
        if (q.scope === "Entire Course") {
          const courseIdStr = q.courseId != null ? String(q.courseId) : "";
          const batchCourseIds = Array.isArray(targetBatchObj?.courseIds)
            ? targetBatchObj.courseIds.map(String)
            : [];
          const batchCourseObjs = Array.isArray(targetBatchObj?.courses)
            ? targetBatchObj.courses.map((c) => String(c.id))
            : [];
          matchesBatch = batchCourseIds.includes(courseIdStr) || batchCourseObjs.includes(courseIdStr);
        } else {
          const tokens = String(q.batch || "")
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);
          matchesBatch = tokens.some((token) => {
            const lower = token.toLowerCase();
            if (lower === targetBatchId.toLowerCase() || (targetBatchName && lower === targetBatchName)) {
              return true;
            }
            const stuBatch = studentBatchByKey.get(lower);
            return stuBatch ? stuBatch.toLowerCase() === targetBatchId.toLowerCase() : false;
          });
        }
      }

      let matchesTab = true;
      if (activeTab === "Published") matchesTab = q.status === "Published";
      else if (activeTab === "Draft") matchesTab = q.status === "Draft";
      else if (activeTab === "Archived") matchesTab = q.status === "Archived";

      return matchesSearch && matchesCourse && matchesBatch && matchesTab;
    });
  }, [quizzes, searchTerm, selectedCourse, selectedBatch, activeTab, courses, batchLookup, studentBatchByKey]);

  // Stats loaded from backend
  const stats = quizStatsQuery.data || { total: 0, published: 0, drafts: 0, imported: 0 };
  const avgScorePercent = quizStatsQuery.data?.avgScorePercent || "0%";

  return (
    <AppLayout>
      <div className="space-y-6" style={{ fontFamily: "'Geist', sans-serif" }}>

        {/* ═══ Page Header ═══ */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-3xl font-black text-slate-800 tracking-tight leading-none">Quiz Dashboard</h1>
              <RefreshingPill refreshing={isRefreshing} />
            </div>
            <p className="text-slate-400 text-xs mt-2">Manage and monitor assessment performance across your courses.</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button
              onClick={() => navigate("/trainer/quizzes/import")}
              variant="outline"
              className="text-slate-600 hover:bg-slate-50 transition-all text-xs font-bold rounded-lg bg-white flex items-center gap-1.5 shadow-sm h-9"
            >
              <FileSpreadsheet size={15} />
              <span>Import from Excel</span>
            </Button>
            <Button
              onClick={() => {
                setEditingQuizId(null);
                setIsCreateOpen(true);
              }}
              className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white transition-all text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-sm h-9"
            >
              <Plus size={15} />
              <span>Create Quiz</span>
            </Button>
          </div>
        </div>

        {/* ═══ Initial Loading / API Error / Empty / Data Differentiation ═══ */}
        {isInitialLoading ? (
          <div className="space-y-6">
            <StatsRowSkeleton count={5} className="grid grid-cols-2 md:grid-cols-5 gap-4" />
            <TableSkeleton rows={5} columns={6} />
          </div>
        ) : hasFatalError ? (
          <QueryErrorState
            title="Unable to load quizzes"
            message="We couldn't fetch quizzes or dashboard statistics from the server. Please retry."
            retrying={quizzesQuery.isFetching || quizStatsQuery.isFetching}
            onRetry={() => {
              quizzesQuery.refetch();
              quizStatsQuery.refetch();
            }}
          />
        ) : quizzes.length === 0 ? (
          <div className="space-y-8 max-w-4xl mx-auto pt-6">
            {/* Bento empty state card */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-100 flex flex-col md:flex-row items-center p-8 md:p-10 gap-10">
              {/* Left Illustration block */}
              <div className="w-full md:w-5/12 flex justify-center">
                <div className="relative group">
                  <div className="w-28 h-28 rounded-3xl bg-[#6C1D5F]/5 border border-[#6C1D5F]/15 flex items-center justify-center">
                    <HelpCircle size={56} className="text-[#6C1D5F]/40" />
                  </div>
                </div>
              </div>

              {/* Right content block */}
              <div className="w-full md:w-7/12 flex flex-col text-center md:text-left">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 mb-4 self-center md:self-start">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                  <span className="text-[10px] font-bold text-amber-800 uppercase tracking-widest">Setup Pending</span>
                </div>
                <h2 className="text-xl font-black text-slate-800 leading-tight mb-2">No Quizzes Found</h2>
                <p className="text-xs text-slate-500 mb-6 leading-relaxed max-w-md">
                  Your quiz dashboard is currently empty. Start building your assessment library by creating a new quiz or importing questions from an Excel spreadsheet.
                </p>

                <div className="flex flex-col sm:flex-row items-center gap-3 w-full">
                  <Button
                    onClick={() => {
                      setEditingQuizId(null);
                      setIsCreateOpen(true);
                    }}
                    className="w-full sm:w-auto bg-[#6C1D5F] hover:bg-[#4A1E47] text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 shadow-sm h-10 cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Create New Quiz</span>
                  </Button>
                  <Button
                    onClick={() => navigate("/trainer/quizzes/import")}
                    variant="outline"
                    className="w-full sm:w-auto text-slate-600 hover:bg-slate-100 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 h-10 cursor-pointer"
                  >
                    <FileSpreadsheet size={14} />
                    <span>Import from Excel</span>
                  </Button>
                </div>
              </div>
            </div>

            {/* Quick tips row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-100 p-5 rounded-xl flex gap-3.5 shadow-sm">
                <div className="w-10 h-10 rounded-lg bg-[#6C1D5F]/10 flex items-center justify-center text-[#6C1D5F] shrink-0">
                  <Layers size={18} />
                </div>
                <div>
                  <h4 className="font-bold text-slate-800 text-xs mb-0.5">Bulk Upload</h4>
                  <p className="text-[11px] text-slate-500 leading-normal">Import structured multiple-choice question banks using our Excel template.</p>
                </div>
              </div>
              <div className="bg-white border border-slate-100 p-5 rounded-xl flex gap-3.5 shadow-sm">
                <div className="w-10 h-10 rounded-lg bg-[#6C1D5F]/10 flex items-center justify-center text-[#6C1D5F] shrink-0">
                  <HelpCircle size={18} />
                </div>
                <div>
                  <h4 className="font-bold text-slate-800 text-xs mb-0.5">Targeted Delivery</h4>
                  <p className="text-[11px] text-slate-500 leading-normal">Assign quizzes directly to your authorized courses and training cohorts.</p>
                </div>
              </div>
              <div className="bg-white border border-slate-100 p-5 rounded-xl flex gap-3.5 shadow-sm">
                <div className="w-10 h-10 rounded-lg bg-[#6C1D5F]/10 flex items-center justify-center text-[#6C1D5F] shrink-0">
                  <Award size={18} />
                </div>
                <div>
                  <h4 className="font-bold text-slate-800 text-xs mb-0.5">Proctoring &amp; Grading</h4>
                  <p className="text-[11px] text-slate-500 leading-normal">Configure passing thresholds, attempt limits, and automated scoring rules.</p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* ═══ Standard Dashboard content ═══ */
          <>
            {/* Statistics Cards */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <Card
                onClick={() => updateFilters({ tab: "All Quizzes" })}
                className="bg-white border border-slate-100 shadow-sm hover:shadow-md transition-shadow cursor-pointer"
              >
                <CardContent className="p-5 flex flex-col gap-1.5 w-full">
                  <div className="flex items-center gap-1.5 text-[#6C1D5F]">
                    <HelpCircle size={14} />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Quizzes</p>
                  </div>
                  <p className="text-slate-800 text-2xl font-black leading-none">
                    {isStatsLoading ? <Skeleton className="h-6 w-10" /> : stats.total}
                  </p>
                </CardContent>
              </Card>

              <Card
                onClick={() => updateFilters({ tab: "Published" })}
                className="bg-white border border-slate-100 shadow-sm hover:shadow-md transition-shadow cursor-pointer"
              >
                <CardContent className="p-5 flex flex-col gap-1.5 w-full">
                  <div className="flex items-center gap-1.5 text-emerald-600">
                    <CheckCircle2 size={14} />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Published</p>
                  </div>
                  <p className="text-slate-800 text-2xl font-black leading-none">
                    {isStatsLoading ? <Skeleton className="h-6 w-10" /> : stats.published}
                  </p>
                </CardContent>
              </Card>

              <Card
                onClick={() => updateFilters({ tab: "Draft" })}
                className="bg-white border border-slate-100 shadow-sm hover:shadow-md transition-shadow cursor-pointer"
              >
                <CardContent className="p-5 flex flex-col gap-1.5 w-full">
                  <div className="flex items-center gap-1.5 text-amber-500">
                    <BookOpen size={14} />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Drafts</p>
                  </div>
                  <p className="text-slate-800 text-2xl font-black leading-none">
                    {isStatsLoading ? <Skeleton className="h-6 w-10" /> : stats.drafts}
                  </p>
                </CardContent>
              </Card>

              <Card className="bg-white border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
                <CardContent className="p-5 flex flex-col gap-1.5 w-full">
                  <div className="flex items-center gap-1.5 text-purple-600">
                    <Layers size={14} />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Imported</p>
                  </div>
                  <p className="text-slate-800 text-2xl font-black leading-none">
                    {isStatsLoading ? <Skeleton className="h-6 w-10" /> : stats.imported}
                  </p>
                </CardContent>
              </Card>

              <Card className="bg-[#6C1D5F] text-white shadow-sm hover:shadow-md transition-shadow border-transparent">
                <CardContent className="p-5 flex flex-col gap-1.5 w-full">
                  <div className="flex items-center gap-1.5">
                    <Award size={14} />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-white/70">Avg. Score</p>
                  </div>
                  <p className="text-2xl font-black leading-none">
                    {isStatsLoading ? <Skeleton className="h-6 w-12 bg-white/25" /> : avgScorePercent}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Filter Bar and Tabs Row */}
            <div className="space-y-4 pt-2">
              <Tabs value={activeTab} onValueChange={(tab) => updateFilters({ tab })} className="w-full">
                <TabsList variant="line" className="w-full justify-start border-b border-slate-200 rounded-none bg-transparent gap-6 h-10 p-0 overflow-x-auto scrollbar-hide">
                  {["All Quizzes", "Published", "Draft", "Archived"].map(tab => {
                    let count = quizzes.length;
                    if (tab === "Published") count = quizzes.filter(q => q.status === "Published").length;
                    else if (tab === "Draft") count = quizzes.filter(q => q.status === "Draft").length;
                    else if (tab === "Archived") count = quizzes.filter(q => q.status === "Archived").length;

                    return (
                      <TabsTrigger
                        key={tab}
                        value={tab}
                        className="data-active:text-[#6C1D5F] data-active:border-[#6C1D5F] after:bg-[#6C1D5F] pb-2.5 px-1 font-bold text-xs whitespace-nowrap border-none shadow-none bg-transparent flex items-center gap-1.5"
                      >
                        <span>{tab}</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold transition-colors ${
                          activeTab === tab ? "bg-[#6C1D5F]/10 text-[#6C1D5F]" : "bg-slate-100 text-slate-500"
                        }`}>{count}</span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>
              </Tabs>

              {/* Filters Panel */}
              <div className="p-4 border border-slate-100 bg-white rounded-xl shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
                <div className="relative group lg:col-span-3">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#6C1D5F] transition-colors z-10" />
                  <Input
                    type="text"
                    placeholder="Search by quiz name or description..."
                    className="w-full pl-9 pr-4 bg-slate-50 border-transparent rounded-lg text-xs focus:border-slate-200 focus:bg-white transition-all text-slate-700 font-semibold h-8"
                    value={searchTerm}
                    onChange={(e) => updateFilters({ q: e.target.value }, { replace: true })}
                  />
                </div>
                <div>
                  <Select value={selectedCourse} onValueChange={(val) => updateFilters({ courseId: val })}>
                    <SelectTrigger className="w-full px-3 bg-slate-50 border-transparent rounded-lg text-xs h-8 text-slate-600 font-bold">
                      <SelectValue placeholder="All Courses" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All Courses">All Courses</SelectItem>
                      {courses.map(c => (
                        <SelectItem key={c.id} value={String(c.id)}>{c.title}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Select value={selectedBatch} onValueChange={(val) => updateFilters({ batchId: val })}>
                    <SelectTrigger className="w-full px-3 bg-slate-50 border-transparent rounded-lg text-xs h-8 text-slate-600 font-bold">
                      <SelectValue placeholder="All Batches" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All Batches">All Batches</SelectItem>
                      {batches.map(b => (
                        <SelectItem key={b.id} value={String(b.id)}>{b.name ? `${b.name} (${b.id})` : b.id}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Quizzes Table Card */}
              <div className="bg-white border border-slate-100 rounded-xl shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50/50 hover:bg-slate-50/50 border-b border-slate-100">
                        <TableHead className="px-6 py-4 text-[10px] text-slate-400 font-bold uppercase tracking-wider h-10">Quiz Name</TableHead>
                        <TableHead className="px-6 py-4 text-[10px] text-slate-400 font-bold uppercase tracking-wider h-10">Course</TableHead>
                        <TableHead className="px-6 py-4 text-center text-[10px] text-slate-400 font-bold uppercase tracking-wider h-10">Questions</TableHead>
                        <TableHead className="px-6 py-4 text-[10px] text-slate-400 font-bold uppercase tracking-wider h-10">Status</TableHead>
                        <TableHead className="px-6 py-4 text-[10px] text-slate-400 font-bold uppercase tracking-wider h-10">Date</TableHead>
                        <TableHead className="px-6 py-4 text-right text-[10px] text-slate-400 font-bold uppercase tracking-wider h-10">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredQuizzes.map((quiz) => (
                        <TableRow key={quiz.id} className="hover:bg-slate-50/20 transition-colors border-b border-slate-100">
                          <TableCell className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded bg-[#6C1D5F]/10 flex items-center justify-center text-[#6C1D5F] flex-shrink-0">
                                <FileSpreadsheet size={15} />
                              </div>
                              <div>
                                <div className="font-bold text-slate-700 text-xs">{quiz.name}</div>
                                {quiz.description && <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">{quiz.description}</div>}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="px-6 py-4 text-slate-500 font-semibold text-xs">{quiz.course}</TableCell>
                          <TableCell className="px-6 py-4 text-center font-bold text-slate-600 text-xs">{quiz.questionsCount || 0}</TableCell>
                          <TableCell className="px-6 py-4">
                            <Badge variant={quiz.status === "Published" ? "default" : "outline"} className={`px-2.5 py-0.5 rounded-full font-black uppercase tracking-wider text-[8.5px] border ${quiz.status === "Published"
                              ? "bg-green-50 text-green-700 border-green-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                              }`}>
                              {quiz.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="px-6 py-4 text-slate-400 font-semibold text-[11px]">{quiz.createdDate}</TableCell>
                          <TableCell className="px-6 py-4 text-right">
                            <ActionMenu
                              label={`Actions for ${quiz.name}`}
                              items={[
                                {
                                  label: "View Results",
                                  icon: Eye,
                                  onSelect: () => updateFilters({ quizId: quiz.id }),
                                },
                                {
                                  label: "Edit Quiz",
                                  icon: Edit2,
                                  onSelect: () => {
                                    setEditingQuizId(quiz.id);
                                    setIsCreateOpen(true);
                                  },
                                },
                                {
                                  label: "Delete Quiz",
                                  icon: Trash2,
                                  destructive: true,
                                  onSelect: () => setDeleteTarget(quiz),
                                },
                              ]}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                      {filteredQuizzes.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-16 space-y-2">
                            <p className="text-slate-500 font-bold text-xs">
                              No quizzes found matching the current filters.
                            </p>
                            {(searchTerm || selectedCourse !== "All Courses" || selectedBatch !== "All Batches" || activeTab !== "All Quizzes") && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateFilters({
                                    q: null,
                                    courseId: null,
                                    batchId: null,
                                    tab: null,
                                  })
                                }
                                className="text-[11px] font-bold text-[#6C1D5F] hover:underline cursor-pointer"
                              >
                                Clear All Filters
                              </button>
                            )}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          </>
        )}

      </div>

      {/* Dialog Modals */}
      <CreateQuizModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        quizId={editingQuizId}
        onSave={fetchDashboardData}
      />

      <ViewResultsModal
        isOpen={Boolean(resultsQuizId)}
        onClose={() => updateFilters({ quizId: null })}
        quizId={resultsQuizId}
      />

      {/* Delete Dialog */}
      <DeleteDialog
        show={!!deleteTarget}
        title="Delete Quiz"
        itemName={deleteTarget?.name}
        message="Are you sure you want to permanently delete this quiz assessment? This action cannot be undone."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </AppLayout>
  );
}
