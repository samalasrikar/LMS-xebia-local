import React, { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Tabs, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui/select";
import {
  Award,
  Download,
  Share2,
  CheckCircle,
  FileText,
  Search,
  SlidersHorizontal,
  ChevronDown,
  Eye,
  ArrowUpDown,
  User,
  GraduationCap,
  Calendar,
  Percent,
} from "lucide-react";
import studentService from "@/features/student/services/studentService";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { useAuth } from "@/features/auth/context/AuthContext";
import { queryKeys } from "@/shared/lib/queryClient";
import { useAuthScope } from "@/shared/hooks/usePortalQueries";
import {
  StatsRowSkeleton,
  TableSkeleton,
  CardGridSkeleton,
  QueryErrorState,
  RefreshingPill,
} from "@/shared/components/ui/data-states";

export default function StudentGrades() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const scope = useAuthScope();
  const activeStudentId = user?.userId || user?.id || "";
  const rawTab = searchParams.get("tab") || "grades";
  const activeTab = rawTab === "certificates" ? "certificates" : "grades";

  // URL-synced Search & Filter state
  const searchQuery = searchParams.get("q") || "";
  const selectedSemester = searchParams.get("semester") || "all";
  const selectedYear = searchParams.get("year") || "all";
  const selectedCertType = searchParams.get("certType") || "all";
  const rawSortField = searchParams.get("sort") || "course";
  const sortField = ["course", "semester", "percentage"].includes(rawSortField) ? rawSortField : "course";
  const sortOrder = searchParams.get("dir") === "desc" ? "desc" : "asc";
  const parsedPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const currentPage = Number.isNaN(parsedPage) || parsedPage < 1 ? 1 : parsedPage;
  const itemsPerPage = 5;

  const updateFilters = useCallback(
    (updates, options = { replace: false }) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          Object.entries(updates).forEach(([key, value]) => {
            if (
              value == null ||
              value === "" ||
              value === "all" ||
              (key === "tab" && value === "grades") ||
              (key === "sort" && value === "course") ||
              (key === "dir" && value === "asc") ||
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

  const gradeStatsQuery = useQuery({
    queryKey: queryKeys.studentGradeStats(scope, activeStudentId),
    queryFn: ({ signal }) => studentService.getGradeStats({ studentId: activeStudentId }, { signal }),
    enabled: Boolean(activeStudentId),
  });

  const gradesQuery = useQuery({
    queryKey: queryKeys.studentGrades(scope, {
      studentId: activeStudentId,
      semester: selectedSemester,
      academicYear: selectedYear,
      q: searchQuery,
      page: currentPage - 1,
      size: itemsPerPage,
      sortBy: sortField,
      sortDir: sortOrder,
    }),
    queryFn: ({ signal }) =>
      studentService.getGradesPaginated(
        {
          studentId: activeStudentId,
          semester: selectedSemester,
          academicYear: selectedYear,
          q: searchQuery,
          page: currentPage - 1,
          size: itemsPerPage,
          sortBy: sortField,
          sortDir: sortOrder,
        },
        { signal }
      ),
    enabled: Boolean(activeStudentId) && activeTab === "grades",
    placeholderData: (prev) => prev,
  });

  const certsQuery = useQuery({
    queryKey: queryKeys.studentCertificates(scope, {
      studentId: activeStudentId,
      type: selectedCertType,
      q: searchQuery,
      page: currentPage - 1,
      size: itemsPerPage,
    }),
    queryFn: ({ signal }) =>
      studentService.getCertificatesPaginated(
        {
          studentId: activeStudentId,
          type: selectedCertType,
          q: searchQuery,
          page: currentPage - 1,
          size: itemsPerPage,
          sortBy: "title",
          sortDir: "asc",
        },
        { signal }
      ),
    enabled: Boolean(activeStudentId) && activeTab === "certificates",
    placeholderData: (prev) => prev,
  });

  const stats = gradeStatsQuery.data?.data ?? null;
  const activeQuery = activeTab === "grades" ? gradesQuery : certsQuery;
  const pageData = activeQuery.data?.data ?? null;

  const currentGrades = useMemo(
    () => (activeTab === "grades" && Array.isArray(pageData?.content) ? pageData.content : []),
    [activeTab, pageData]
  );
  const currentCerts = useMemo(
    () => (activeTab === "certificates" && Array.isArray(pageData?.content) ? pageData.content : []),
    [activeTab, pageData]
  );

  const totalPages = Math.max(1, pageData?.totalPages ?? 1);
  const totalElements = pageData?.totalElements ?? 0;

  const isStatsLoading = !activeStudentId || (gradeStatsQuery.isPending && stats === null);
  const isStatsError = Boolean(activeStudentId) && gradeStatsQuery.isError && stats === null;
  const loading = !activeStudentId || (activeQuery.isPending && pageData === null);
  const isListError = Boolean(activeStudentId) && activeQuery.isError && pageData === null;
  const isRefreshing =
    (gradeStatsQuery.isFetching || activeQuery.isFetching) && !loading && !isStatsLoading;

  const totalPagesGrades = totalPages;
  const totalPagesCerts = totalPages;
  const indexOfFirstItem = (currentPage - 1) * itemsPerPage;
  const indexOfLastItem = indexOfFirstItem + (activeTab === "grades" ? currentGrades.length : currentCerts.length);
  const filteredGrades = { length: totalElements };
  const filteredCertificates = { length: totalElements };

  const handleSort = (field) => {
    if (sortField === field) {
      updateFilters({ dir: sortOrder === "asc" ? "desc" : "asc", page: 1 });
    } else {
      updateFilters({ sort: field, dir: "asc", page: 1 });
    }
  };

  return (
    <div className="max-w-[1000px] w-full mx-auto px-6 md:px-8 py-8 space-y-8 animate-fadeIn">
      {/* ── Page Header ── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-slate-800 tracking-tight">Academic Record &amp; Grades</h2>
          <p className="text-[13px] text-slate-400 mt-1">
            Access your comprehensive academic transcript, official grades breakdown, and verify your program certifications.
          </p>
        </div>
        <RefreshingPill refreshing={isRefreshing} />
      </div>

      {/* ── Academic Metrics Stats Grid ── */}
      {isStatsLoading ? (
        <StatsRowSkeleton
          count={4}
          className="grid-cols-2 sm:grid-cols-2 lg:grid-cols-4"
          cardClassName="h-[110px] rounded-2xl"
        />
      ) : isStatsError ? null : stats ? (
        <section className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Metric 1: CGPA */}
          <div className="bg-white p-4.5 rounded-2xl border border-slate-200/70 shadow-sm flex flex-col justify-between h-[110px]">
            <div className="w-8 h-8 rounded-lg bg-[#6C1D5F]/5 text-[#6C1D5F] flex items-center justify-center border border-[#6C1D5F]/10">
              <GraduationCap size={15} />
            </div>
            <div>
              <p className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">Current CGPA</p>
              <p className="text-xl font-black text-slate-800">{stats.cgpa ?? "0.0"} <span className="text-[10px] text-slate-400 font-medium">/ 4.0</span></p>
            </div>
          </div>

          {/* Metric 2: Average Grade */}
          <div className="bg-white p-4.5 rounded-2xl border border-slate-200/70 shadow-sm flex flex-col justify-between h-[110px]">
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center border border-teal-100">
              <Percent size={15} />
            </div>
            <div>
              <p className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">Average Score</p>
              <p className="text-xl font-black text-slate-800">{stats.averagePercentage ?? "0.0"}%</p>
            </div>
          </div>

          {/* Metric 3: Courses Completed */}
          <div className="bg-white p-4.5 rounded-2xl border border-slate-200/70 shadow-sm flex flex-col justify-between h-[110px]">
            <div className="w-8 h-8 rounded-lg bg-[#6C1D5F]/5 text-[#6C1D5F] flex items-center justify-center border border-[#6C1D5F]/10">
              <CheckCircle size={15} />
            </div>
            <div>
              <p className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">Completed</p>
              <p className="text-xl font-black text-slate-800">{stats.completedCourses ?? 0} Courses</p>
            </div>
          </div>

          {/* Metric 4: Certificates Earned */}
          <div className="bg-white p-4.5 rounded-2xl border border-slate-200/70 shadow-sm flex flex-col justify-between h-[110px]">
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center border border-teal-100">
              <Award size={15} />
            </div>
            <div>
              <p className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">Certificates</p>
              <p className="text-xl font-black text-slate-800">{stats.certificatesCount ?? 0} Earned</p>
            </div>
          </div>
        </section>
      ) : null}

      {/* ── Subpage Navigation Tabs ── */}
      <Tabs value={activeTab} onValueChange={(val) => {
        updateFilters({ tab: val, q: null, page: 1 });
      }} className="w-full">
        <TabsList variant="line" className="w-full justify-start border-b border-slate-200/60 rounded-none bg-transparent gap-6 h-10 p-0">
          <TabsTrigger value="grades" className="data-active:text-[#6C1D5F] data-active:border-[#6C1D5F] after:bg-[#6C1D5F] pb-3 font-bold text-[13px] border-none shadow-none bg-transparent">
            Course Grades
          </TabsTrigger>
          <TabsTrigger value="certificates" className="data-active:text-[#6C1D5F] data-active:border-[#6C1D5F] after:bg-[#6C1D5F] pb-3 font-bold text-[13px] border-none shadow-none bg-transparent">
            My Certificates
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* ── Search & Filter Controls ── */}
      <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/50 flex flex-col md:flex-row gap-4 items-center justify-between">
        {/* Search */}
        <div className="relative w-full md:w-72">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              updateFilters({ q: e.target.value, page: 1 }, { replace: true });
            }}
            placeholder={activeTab === "grades" ? "Search course or instructor..." : "Search certificate..."}
            className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#6C1D5F]/15 text-[12.5px] text-slate-700 placeholder:text-slate-450 outline-none"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 w-full md:w-auto justify-end">
          {activeTab === "grades" ? (
            <>
              {/* Semester Filter */}
              <div className="flex items-center gap-1">
                <span className="text-[11px] text-slate-400 font-bold uppercase mr-1">Semester</span>
                <Select value={selectedSemester} onValueChange={(val) => {
                  updateFilters({ semester: val, page: 1 });
                }}>
                  <SelectTrigger className="h-[28px] bg-white border border-slate-200 text-slate-700 text-[11.5px] rounded-lg font-medium focus:ring-0 focus:ring-offset-0 focus-visible:ring-0">
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent className="bg-white border border-slate-250 shadow-md">
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="Semester 2">Semester 2</SelectItem>
                    <SelectItem value="Semester 3">Semester 3</SelectItem>
                    <SelectItem value="Semester 4">Semester 4</SelectItem>
                    <SelectItem value="Semester 5">Semester 5</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Year Filter */}
              <div className="flex items-center gap-1">
                <span className="text-[11px] text-slate-400 font-bold uppercase mr-1">Year</span>
                <Select value={selectedYear} onValueChange={(val) => {
                  updateFilters({ year: val, page: 1 });
                }}>
                  <SelectTrigger className="h-[28px] bg-white border border-slate-200 text-slate-700 text-[11.5px] rounded-lg font-medium focus:ring-0 focus:ring-offset-0 focus-visible:ring-0">
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent className="bg-white border border-slate-250 shadow-md">
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="2022-2023">2022-2023</SelectItem>
                    <SelectItem value="2023-2024">2023-2024</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          ) : (
            /* Certificate Type Filter */
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-slate-400 font-bold uppercase mr-1">Type</span>
              <Select value={selectedCertType} onValueChange={(val) => {
                updateFilters({ certType: val, page: 1 });
              }}>
                <SelectTrigger className="h-[28px] bg-white border border-slate-200 text-slate-700 text-[11.5px] rounded-lg font-medium focus:ring-0 focus:ring-offset-0 focus-visible:ring-0">
                  <SelectValue placeholder="All Types" />
                </SelectTrigger>
                <SelectContent className="bg-white border border-slate-250 shadow-md">
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="Specialization">Specialization</SelectItem>
                  <SelectItem value="Course Completion">Course Completion</SelectItem>
                  <SelectItem value="External Certification">External Certification</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </div>

      {/* ── Main Tab Panel Content ── */}
      {loading ? (
        activeTab === "grades" ? (
          <TableSkeleton rows={5} columns={4} />
        ) : (
          <CardGridSkeleton count={4} className="grid-cols-1 sm:grid-cols-2" />
        )
      ) : isListError ? (
        <QueryErrorState
          title="Unable to load academic records"
          message="We couldn't fetch your grades or certificates right now. Please try again."
          onRetry={() => {
            gradeStatsQuery.refetch();
            activeQuery.refetch();
          }}
        />
      ) : activeTab === "grades" ? (
        /* ── COURSE GRADES TABLE PANEL ── */
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200/70 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100 text-[11px] font-black text-slate-450 uppercase tracking-wider select-none">
                    <th className="py-4 px-6 cursor-pointer hover:text-slate-800" onClick={() => handleSort("course")}>
                      <div className="flex items-center gap-1">
                        Course Name <ArrowUpDown size={12} />
                      </div>
                    </th>
                    <th className="py-4 px-6 cursor-pointer hover:text-slate-800" onClick={() => handleSort("semester")}>
                      <div className="flex items-center gap-1">
                        Semester <ArrowUpDown size={12} />
                      </div>
                    </th>
                    <th className="py-4 px-6 cursor-pointer hover:text-slate-800 text-center" onClick={() => handleSort("percentage")}>
                      <div className="flex items-center gap-1 justify-center">
                        Grade / Percentage <ArrowUpDown size={12} />
                      </div>
                    </th>
                    <th className="py-4 px-6 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[12.5px] text-slate-700">
                  {currentGrades.length > 0 ? (
                    currentGrades.map((g) => (
                      <tr key={g.id} className="hover:bg-slate-50/20 transition-colors">
                        <td className="py-4 px-6">
                          <div className="font-bold text-slate-800">{g.course}</div>
                          <div className="text-[10.5px] text-slate-400 mt-0.5 font-bold flex items-center gap-1">
                            <User size={10} /> Instructor: {g.instructor}
                          </div>
                        </td>
                        <td className="py-4 px-6 font-semibold text-slate-500">{g.semester}</td>
                        <td className="py-4 px-6 text-center">
                          <span className="font-black text-slate-800 text-[13.5px]">{g.grade}</span>
                          <span className="text-[10.5px] text-slate-400 font-bold ml-1">({g.percentage}%)</span>
                        </td>
                        <td className="py-4 px-6 text-right">
                          <Badge
                            className={`text-[9.5px] font-black uppercase shadow-none border ${
                              g.status === "Completed"
                                ? "bg-teal-50 border-teal-100 text-teal-700 hover:bg-teal-50"
                                : "bg-amber-50 border-amber-100 text-amber-700 hover:bg-amber-50 animate-pulse"
                            }`}
                            variant="outline"
                          >
                            {g.status}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-slate-400 font-semibold">
                        No academic records found matching the filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination for Grades */}
          {totalPagesGrades > 1 && (
            <div className="flex justify-between items-center text-[12.5px] text-slate-450 font-bold px-2">
              <span>Showing {indexOfFirstItem + 1}-{Math.min(indexOfLastItem, filteredGrades.length)} of {filteredGrades.length} courses</span>
              <div className="flex gap-2">
                <button
                  disabled={currentPage === 1}
                  onClick={() => updateFilters({ page: Math.max(currentPage - 1, 1) })}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 hover:border-slate-350 disabled:opacity-40 disabled:cursor-not-allowed bg-white cursor-pointer"
                >
                  Prev
                </button>
                <button
                  disabled={currentPage === totalPagesGrades}
                  onClick={() => updateFilters({ page: Math.min(currentPage + 1, totalPagesGrades) })}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 hover:border-slate-350 disabled:opacity-40 disabled:cursor-not-allowed bg-white cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ── EARNED CERTIFICATES COMPACT GRID PANEL ── */
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {currentCerts.length > 0 ? (
              currentCerts.map((cert) => (
                <div
                  key={cert.id}
                  className="bg-white border border-slate-200/70 rounded-3xl p-5 hover:shadow-md hover:border-[#6C1D5F]/20 transition-all flex flex-col justify-between h-[180px] group"
                >
                  <div className="flex items-start gap-4">
                    {/* Compact Thumbnail Preview Icon */}
                    <div className="w-12 h-12 bg-[#6C1D5F]/5 border border-[#6C1D5F]/10 rounded-2xl flex items-center justify-center text-[#6C1D5F] shrink-0">
                      <Award size={20} className="group-hover:scale-110 transition-transform" />
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Badge className="bg-slate-100 text-slate-500 border border-slate-200/20 truncate hover:bg-slate-100 text-[9px] font-black uppercase shadow-none" variant="outline">
                          {cert.type}
                        </Badge>
                        <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center gap-0.5 shrink-0 hover:bg-emerald-50 text-[9px] font-black uppercase shadow-none" variant="outline">
                          <CheckCircle size={8} /> Verified
                        </Badge>
                      </div>
                      <h3 className="font-extrabold text-[13.5px] text-slate-800 leading-snug truncate group-hover:text-[#6C1D5F] transition-colors" title={cert.title}>
                        {cert.title}
                      </h3>
                      <p className="text-[10.5px] text-slate-400 font-semibold">
                        Issued: {cert.date}
                      </p>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wide">
                        ID: {cert.id}
                      </p>
                    </div>
                  </div>

                  {/* Compact Actions Row */}
                  <div className="flex gap-2.5 pt-3.5 border-t border-slate-50 mt-2 shrink-0">
                    <button className="flex-1 bg-[#6C1D5F]/5 hover:bg-[#6C1D5F]/10 text-[#6C1D5F] font-bold py-2 rounded-xl text-[11px] border border-[#6C1D5F]/10 flex items-center justify-center gap-1.5 cursor-pointer outline-none">
                      <Eye size={12} /> View
                    </button>
                    <button className="flex-1 bg-[#6C1D5F] hover:bg-[#521347] text-white font-bold py-2 rounded-xl text-[11px] shadow-sm shadow-[#6C1D5F]/10 flex items-center justify-center gap-1.5 cursor-pointer border-none outline-none">
                      <Download size={12} /> Download
                    </button>
                    <button className="p-2 text-slate-400 hover:text-slate-650 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer outline-none">
                      <Share2 size={12} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-2 py-12 text-center text-slate-400 font-semibold bg-white border border-slate-100 rounded-3xl shadow-sm">
                No verified certificates found matching the search.
              </div>
            )}
          </div>

          {/* Pagination for Certificates */}
          {totalPagesCerts > 1 && (
            <div className="flex justify-between items-center text-[12.5px] text-slate-450 font-bold px-2 pt-2">
              <span>Showing {indexOfFirstItem + 1}-{Math.min(indexOfLastItem, filteredCertificates.length)} of {filteredCertificates.length} credentials</span>
              <div className="flex gap-2">
                <button
                  disabled={currentPage === 1}
                  onClick={() => updateFilters({ page: Math.max(currentPage - 1, 1) })}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 hover:border-slate-350 disabled:opacity-40 disabled:cursor-not-allowed bg-white cursor-pointer"
                >
                  Prev
                </button>
                <button
                  disabled={currentPage === totalPagesCerts}
                  onClick={() => updateFilters({ page: Math.min(currentPage + 1, totalPagesCerts) })}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 hover:border-slate-350 disabled:opacity-40 disabled:cursor-not-allowed bg-white cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
