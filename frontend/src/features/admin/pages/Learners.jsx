import { useState, useEffect, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import AppLayout from "@/app/layouts/AppLayout";
import {
  Users,
  CheckCircle2,
  KeyRound,
  Layers,
  Search,
  Edit2,
  Eye,
  ChevronRight,
  UserPlus,
  Copy,
  Check,
  Power,
  ShieldCheck,
  Clock,
  BookOpen,
  Phone,
  Mail,
} from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui/select";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/shared/components/ui/dialog";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Checkbox } from "@/shared/components/ui/checkbox";
import EmptyState from "@/shared/components/EmptyState";
import UnsavedChangesDialog from "@/shared/components/form/UnsavedChangesDialog";
import { toast } from "sonner";
import studentService from "@/features/student/services/studentService";
import batchService from "@/features/batches/services/batchService";
import courseService from "@/features/courses/services/courseService";

function normalizeMobileInput(raw) {
  let digits = String(raw || "").replace(/[\s\-().]/g, "");
  if (digits.startsWith("+91")) digits = digits.slice(3);
  else if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
  return digits;
}

function isValidIndianMobile(raw) {
  return /^[6-9]\d{9}$/.test(normalizeMobileInput(raw));
}

function formatDate(isoString) {
  if (!isoString) return "—";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatDateTime(isoString) {
  if (!isoString) return "—";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function setupBadge(status) {
  switch (status) {
    case "COMPLETED":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 size={10} /> Completed
        </span>
      );
    case "EXPIRED":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
          <Clock size={10} /> Temp Expired
        </span>
      );
    case "PENDING_FIRST_LOGIN":
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
          <Clock size={10} /> Pending First Login
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
          No Login
        </span>
      );
  }
}

function AssignmentPickerSection({
  label,
  selectedCount,
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  items,
  totalCount,
  selectedIds,
  onToggle,
  getId,
  getTitle,
  getMeta,
  emptyMessage,
}) {
  return (
    <div className="space-y-2.5 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
          {label}
        </label>
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#6C1D5F]/10 text-[#6C1D5F]">
          {selectedCount} selected
        </span>
      </div>

      {totalCount > 0 && (
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="pl-9 h-9 text-xs bg-white border-slate-200"
          />
        </div>
      )}

      <div className="border border-slate-200 rounded-xl p-2.5 bg-slate-50/60">
        {totalCount === 0 ? (
          <p className="text-xs text-slate-400 p-2 italic">{emptyMessage}</p>
        ) : items.length === 0 ? (
          <p className="text-xs text-slate-400 p-2">No matches for &ldquo;{searchQuery}&rdquo;.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {items.map((item) => {
              const id = getId(item);
              const checked = selectedIds.includes(id);
              const meta = getMeta?.(item);
              return (
                <label
                  key={id}
                  className={`flex items-start gap-2.5 p-2.5 rounded-lg border transition-colors cursor-pointer text-xs min-w-0 ${
                    checked
                      ? "bg-white border-[#6C1D5F]/40 ring-1 ring-[#6C1D5F]/15"
                      : "bg-white/80 border-slate-200/80 hover:border-slate-300 hover:bg-white"
                  }`}
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => onToggle(id)}
                    className="mt-0.5 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="font-semibold text-slate-800 break-words [overflow-wrap:anywhere] leading-snug">
                      {getTitle(item)}
                    </div>
                    {meta && (
                      <div className="text-[10.5px] text-slate-500 break-words [overflow-wrap:anywhere]">
                        {meta}
                      </div>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Learners() {
  const [learners, setLearners] = useState([]);
  const [allBatches, setAllBatches] = useState([]);
  const [allCourses, setAllCourses] = useState([]);
  const [stats, setStats] = useState({ total: 0, active: 0 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [batchFilter, setBatchFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const pageSize = 10;

  // Add modal state
  const [addOpen, setAddOpen] = useState(false);
  const [savingAdd, setSavingAdd] = useState(false);
  const [addForm, setAddForm] = useState({
    name: "",
    email: "",
    phoneNumber: "",
    department: "",
    batchIds: [],
    courseIds: [],
  });
  const [addBatchQuery, setAddBatchQuery] = useState("");
  const [addCourseQuery, setAddCourseQuery] = useState("");

  // View profile + audit state
  const [viewLearner, setViewLearner] = useState(null);
  const [audits, setAudits] = useState([]);
  const [loadingAudits, setLoadingAudits] = useState(false);

  // Edit modal state
  const [editLearner, setEditLearner] = useState(null);
  const [editInitial, setEditInitial] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Assign modal state
  const [assignTarget, setAssignTarget] = useState(null);
  const [assignBatchIds, setAssignBatchIds] = useState([]);
  const [assignCourseIds, setAssignCourseIds] = useState([]);
  const [assignInitial, setAssignInitial] = useState({ batchIds: [], courseIds: [] });
  const [assignBatchQuery, setAssignBatchQuery] = useState("");
  const [assignCourseQuery, setAssignCourseQuery] = useState("");
  const [savingAssign, setSavingAssign] = useState(false);

  // Unsaved-changes guard when dismissing modals accidentally
  const [discardTarget, setDiscardTarget] = useState(null);

  // Reset password confirmation + result state
  const [resetConfirmTarget, setResetConfirmTarget] = useState(null);
  const [resettingPwd, setResettingPwd] = useState(false);
  const [resetResult, setResetResult] = useState(null);
  const [copiedPwd, setCopiedPwd] = useState(false);

  // Activate / deactivate confirmation state
  const [statusTarget, setStatusTarget] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadMetadata = useCallback(async () => {
    try {
      const [batchesData, coursesData] = await Promise.all([
        batchService.getBatches().catch(() => []),
        courseService.getAllCourses().catch(() => []),
      ]);
      setAllBatches(Array.isArray(batchesData) ? batchesData : []);
      setAllCourses(Array.isArray(coursesData) ? coursesData : []);
    } catch {
      /* ignore metadata errors */
    }
  }, []);

  const loadLearners = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page,
        size: pageSize,
        sortBy: "createdAt",
        sortDir: "desc",
      };
      if (search.trim()) params.q = search.trim();
      if (batchFilter !== "all") params.batch = batchFilter;
      if (statusFilter !== "all") params.status = statusFilter;

      const [res, statsRes] = await Promise.all([
        studentService.getStudents(params),
        studentService.getStudents({ all: true }).catch(() => null),
      ]);

      const pageData = res?.data;
      if (pageData && Array.isArray(pageData.content)) {
        setLearners(pageData.content);
        setTotalElements(pageData.totalElements ?? pageData.content.length);
        setTotalPages(pageData.totalPages ?? 1);
      } else if (Array.isArray(pageData)) {
        setLearners(pageData);
        setTotalElements(pageData.length);
        setTotalPages(1);
      } else {
        setLearners([]);
        setTotalElements(0);
        setTotalPages(0);
      }

      const allList = Array.isArray(statsRes?.data) ? statsRes.data : [];
      setStats({
        total: allList.length,
        active: allList.filter((l) => l.active).length,
        pendingSetup: allList.filter((l) => l.passwordSetupStatus === "PENDING_FIRST_LOGIN").length,
        withBatches: allList.filter((l) => Array.isArray(l.batches) && l.batches.length > 0).length,
      });
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to fetch learners directory.");
      setLearners([]);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, batchFilter, statusFilter]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLearners();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadLearners]);

  const toggleIdInList = (setter, id) => {
    setter((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleOpenView = async (learner) => {
    setViewLearner(learner);
    setAudits([]);
    setLoadingAudits(true);
    try {
      const res = await studentService.getPasswordResetAudits(learner.id);
      setAudits(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setAudits([]);
    } finally {
      setLoadingAudits(false);
    }
  };

  const handleOpenEdit = (learner) => {
    const initial = {
      id: learner.id,
      name: learner.name || "",
      email: learner.email || "",
      phoneNumber: learner.phoneNumber || "",
      department: learner.department || "",
      status: learner.active ? "Active" : "Inactive",
    };
    setEditInitial(initial);
    setEditLearner(initial);
  };

  const handleOpenAssign = (learner) => {
    const initialBatches = (learner.batches || []).map((b) => b.id);
    const initialCourses = (learner.assignedCourses || []).filter((c) => c.directAssigned).map((c) => c.id);
    setAssignTarget(learner);
    setAssignBatchIds(initialBatches);
    setAssignCourseIds(initialCourses);
    setAssignInitial({ batchIds: initialBatches, courseIds: initialCourses });
    setAssignBatchQuery("");
    setAssignCourseQuery("");
  };

  const isAddDirty = Boolean(
    addForm.name.trim() ||
    addForm.email.trim() ||
    addForm.phoneNumber.trim() ||
    addForm.department.trim() ||
    addForm.batchIds.length > 0 ||
    addForm.courseIds.length > 0
  );

  const isEditDirty = Boolean(
    editLearner &&
    editInitial &&
    (editLearner.name !== editInitial.name ||
      editLearner.email !== editInitial.email ||
      editLearner.phoneNumber !== editInitial.phoneNumber ||
      editLearner.department !== editInitial.department ||
      editLearner.status !== editInitial.status)
  );

  const hasSameIds = (a, b) => {
    if (a.length !== b.length) return false;
    const setB = new Set(b);
    return a.every((id) => setB.has(id));
  };

  const isAssignDirty = Boolean(
    assignTarget &&
    (!hasSameIds(assignBatchIds, assignInitial.batchIds) ||
      !hasSameIds(assignCourseIds, assignInitial.courseIds))
  );

  const resetAddState = () => {
    setAddForm({
      name: "",
      email: "",
      phoneNumber: "",
      department: "",
      batchIds: [],
      courseIds: [],
    });
    setAddBatchQuery("");
    setAddCourseQuery("");
    setAddOpen(false);
  };

  const requestCloseAdd = () => {
    if (isAddDirty && !savingAdd) {
      setDiscardTarget("add");
      return;
    }
    resetAddState();
  };

  const requestCloseEdit = () => {
    if (isEditDirty && !savingEdit) {
      setDiscardTarget("edit");
      return;
    }
    setEditLearner(null);
    setEditInitial(null);
  };

  const requestCloseAssign = () => {
    if (isAssignDirty && !savingAssign) {
      setDiscardTarget("assign");
      return;
    }
    setAssignTarget(null);
  };

  const handleConfirmDiscard = () => {
    if (discardTarget === "add") resetAddState();
    else if (discardTarget === "edit") {
      setEditLearner(null);
      setEditInitial(null);
    } else if (discardTarget === "assign") {
      setAssignTarget(null);
    }
    setDiscardTarget(null);
  };

  const handleCreateLearner = async (e) => {
    e.preventDefault();
    if (!addForm.name.trim()) {
      toast.error("Learner full name is required.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addForm.email.trim())) {
      toast.error("Please enter a valid work email address.");
      return;
    }
    if (!isValidIndianMobile(addForm.phoneNumber)) {
      toast.error("Enter a valid 10-digit Indian mobile number starting with 6-9.");
      return;
    }

    setSavingAdd(true);
    try {
      const payload = {
        name: addForm.name.trim(),
        email: addForm.email.trim().toLowerCase(),
        phoneNumber: normalizeMobileInput(addForm.phoneNumber),
        department: addForm.department.trim(),
        batchIds: addForm.batchIds,
        courseIds: addForm.courseIds,
      };
      const res = await studentService.createStudent(payload);
      toast.success(
        `Learner "${res?.data?.name || payload.name}" onboarded. Initial password is their 10-digit mobile number.`
      );
      setAddForm({
        name: "",
        email: "",
        phoneNumber: "",
        department: "",
        batchIds: [],
        courseIds: [],
      });
      setAddBatchQuery("");
      setAddCourseQuery("");
      setAddOpen(false);
      setPage(0);
      loadLearners();
      loadMetadata();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to onboard learner.");
    } finally {
      setSavingAdd(false);
    }
  };

  const handleUpdateLearner = async (e) => {
    e.preventDefault();
    if (!editLearner) return;
    if (!editLearner.name.trim()) {
      toast.error("Learner name is required.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editLearner.email.trim())) {
      toast.error("Enter a valid email address.");
      return;
    }
    if (!isValidIndianMobile(editLearner.phoneNumber)) {
      toast.error("Enter a valid 10-digit Indian mobile number starting with 6-9.");
      return;
    }

    setSavingEdit(true);
    try {
      await studentService.updateStudent(editLearner.id, {
        name: editLearner.name.trim(),
        email: editLearner.email.trim().toLowerCase(),
        phoneNumber: normalizeMobileInput(editLearner.phoneNumber),
        department: editLearner.department.trim(),
        status: editLearner.status,
      });
      toast.success("Learner profile updated cleanly.");
      setEditLearner(null);
      setEditInitial(null);
      loadLearners();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update learner.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveAssignments = async (e) => {
    e.preventDefault();
    if (!assignTarget) return;
    setSavingAssign(true);
    try {
      await studentService.assignStudentBatches(assignTarget.id, assignBatchIds);
      await studentService.assignStudentCourses(assignTarget.id, assignCourseIds);
      toast.success(`Updated course and batch enrolments for ${assignTarget.name}.`);
      setAssignTarget(null);
      loadLearners();
      loadMetadata();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update enrolments.");
    } finally {
      setSavingAssign(false);
    }
  };

  const handleConfirmResetPassword = async () => {
    if (!resetConfirmTarget) return;
    setResettingPwd(true);
    try {
      const targetId = resetConfirmTarget.id;
      const wasNoLogin = resetConfirmTarget.passwordSetupStatus === "NO_LOGIN";
      const res = await studentService.resetStudentPassword(targetId);
      setResetResult(res?.data || null);
      setCopiedPwd(false);
      setResetConfirmTarget(null);
      toast.success(
        wasNoLogin
          ? "Login account provisioned with a temporary password."
          : "New temporary password generated."
      );
      loadLearners();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to reset learner password.");
    } finally {
      setResettingPwd(false);
    }
  };

  const handleConfirmStatusToggle = async () => {
    if (!statusTarget) return;
    setUpdatingStatus(true);
    try {
      const nextActive = !statusTarget.active;
      await studentService.updateStudentStatus(statusTarget.id, nextActive);
      toast.success(
        `${statusTarget.name} account ${nextActive ? "activated" : "deactivated"}.`
      );
      setStatusTarget(null);
      loadLearners();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update account status.");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleCopyPassword = async () => {
    if (!resetResult?.temporaryPassword) return;
    try {
      await navigator.clipboard.writeText(resetResult.temporaryPassword);
      setCopiedPwd(true);
      toast.success("Temporary password copied to clipboard");
    } catch {
      toast.error("Copy failed — please copy manually.");
    }
  };

  const batchLookup = useMemo(() => allBatches, [allBatches]);
  const courseLookup = useMemo(() => allCourses, [allCourses]);

  const filteredAddBatches = useMemo(() => {
    const q = addBatchQuery.trim().toLowerCase();
    if (!q) return batchLookup;
    return batchLookup.filter(
      (b) => (b.name || b.id || "").toLowerCase().includes(q) || (b.status || "").toLowerCase().includes(q)
    );
  }, [batchLookup, addBatchQuery]);

  const filteredAddCourses = useMemo(() => {
    const q = addCourseQuery.trim().toLowerCase();
    if (!q) return courseLookup;
    return courseLookup.filter((c) => (c.title || "").toLowerCase().includes(q));
  }, [courseLookup, addCourseQuery]);

  const filteredAssignBatches = useMemo(() => {
    const q = assignBatchQuery.trim().toLowerCase();
    if (!q) return batchLookup;
    return batchLookup.filter(
      (b) => (b.name || b.id || "").toLowerCase().includes(q) || (b.course || "").toLowerCase().includes(q)
    );
  }, [batchLookup, assignBatchQuery]);

  const filteredAssignCourses = useMemo(() => {
    const q = assignCourseQuery.trim().toLowerCase();
    if (!q) return courseLookup;
    return courseLookup.filter((c) => (c.title || "").toLowerCase().includes(q));
  }, [courseLookup, assignCourseQuery]);

  return (
    <AppLayout>
      <div className="space-y-6 pb-10">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
              <Link to="/admin" className="hover:text-[#6C1D5F]">Admin</Link>
              <ChevronRight size={13} />
              <span className="text-slate-700 font-semibold">Learners Directory</span>
            </div>
            <h1 className="text-xl font-bold text-slate-900">Learners Onboarding &amp; Directory</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Onboard corporate learners, manage batch and direct course enrolments, and control account access.
            </p>
          </div>
          <Button
            onClick={() => setAddOpen(true)}
            className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-xs font-bold h-9 px-4 cursor-pointer shrink-0"
          >
            <UserPlus size={14} className="mr-1.5" /> Add Learner
          </Button>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between shadow-xs">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Learners</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{stats.total || 0}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#6C1D5F]/10 text-[#6C1D5F] flex items-center justify-center">
              <Users size={18} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between shadow-xs">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Active Accounts</p>
              <p className="text-2xl font-black text-emerald-700 mt-1">{stats.active || 0}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <ShieldCheck size={18} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between shadow-xs">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Pending Password Setup</p>
              <p className="text-2xl font-black text-amber-700 mt-1">{stats.pendingSetup || 0}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <KeyRound size={18} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between shadow-xs">
            <div>
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Batch Enrolled</p>
              <p className="text-2xl font-black text-indigo-700 mt-1">{stats.withBatches || 0}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Layers size={18} />
            </div>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
            <div className="relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                placeholder="Search by name, email, phone, or ID..."
                className="pl-9 h-9 text-xs bg-slate-50 border-slate-200"
              />
            </div>

            <Select
              value={batchFilter}
              onValueChange={(val) => {
                setBatchFilter(val);
                setPage(0);
              }}
            >
              <SelectTrigger className="w-full sm:w-48 h-9 text-xs bg-slate-50 border-slate-200 font-semibold">
                <SelectValue placeholder="Filter by Batch" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Batches</SelectItem>
                {batchLookup.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name || b.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(0);
              }}
            >
              <SelectTrigger className="w-full sm:w-40 h-9 text-xs bg-slate-50 border-slate-200 font-semibold">
                <SelectValue placeholder="Account Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="Active">Active</SelectItem>
                <SelectItem value="Inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Learners Table */}
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-400 font-semibold">
              Loading learners directory...
            </div>
          ) : learners.length === 0 ? (
            <div className="p-10">
              <EmptyState
                icon={Users}
                title="No learners found"
                description="Add a new learner or adjust your search and filter criteria."
                action={
                  <Button
                    onClick={() => setAddOpen(true)}
                    className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-xs font-bold"
                  >
                    <UserPlus size={14} className="mr-1.5" /> Add First Learner
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="px-4 py-3">Learner</th>
                      <th className="px-4 py-3">Contact</th>
                      <th className="px-4 py-3">Batches</th>
                      <th className="px-4 py-3">Assigned Courses</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Password Setup</th>
                      <th className="px-4 py-3">Registered</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {learners.map((learner) => {
                      const initials = (learner.name || "L")
                        .split(" ")
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((part) => part[0]?.toUpperCase())
                        .join("");
                      const learnerBatches = Array.isArray(learner.batches) ? learner.batches : [];
                      const assignedCourses = Array.isArray(learner.assignedCourses) ? learner.assignedCourses : [];
                      return (
                        <tr key={learner.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-[#6C1D5F]/10 text-[#6C1D5F] font-bold text-[11px] flex items-center justify-center shrink-0">
                                {initials || "L"}
                              </div>
                              <div>
                                <div className="font-bold text-slate-900">{learner.name}</div>
                                <div className="text-[10.5px] text-slate-400">
                                  {learner.id}
                                  {learner.department ? ` · ${learner.department}` : ""}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 space-y-0.5 max-w-[280px]">
                            <div className="flex items-start gap-1.5 text-slate-700 font-medium min-w-0">
                              <Mail size={11} className="text-slate-400 shrink-0 mt-0.5" />
                              <span className="[overflow-wrap:anywhere]">{learner.email}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                              <Phone size={11} className="text-slate-400 shrink-0" />
                              <span className="tabular-nums">{learner.phoneNumber || "—"}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            {learnerBatches.length === 0 ? (
                              <span className="text-slate-400 italic">Unassigned</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {learnerBatches.slice(0, 2).map((b) => (
                                  <span
                                    key={b.id}
                                    className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100 text-[10px] font-semibold"
                                  >
                                    {b.name}
                                  </span>
                                ))}
                                {learnerBatches.length > 2 && (
                                  <span className="text-[10px] font-bold text-slate-500">
                                    +{learnerBatches.length - 2}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            {assignedCourses.length === 0 ? (
                              <span className="text-slate-400 italic">None</span>
                            ) : (
                              <div className="flex flex-wrap gap-1 max-w-[220px]">
                                {assignedCourses.slice(0, 2).map((c) => (
                                  <span
                                    key={c.id}
                                    className="px-2 py-0.5 rounded bg-[#6C1D5F]/10 text-[#6C1D5F] text-[10px] font-semibold truncate max-w-[140px]"
                                    title={`${c.title} (${c.source})`}
                                  >
                                    {c.title}
                                  </span>
                                ))}
                                {assignedCourses.length > 2 && (
                                  <span className="text-[10px] font-bold text-slate-500">
                                    +{assignedCourses.length - 2}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                learner.active
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-rose-50 text-rose-700 border-rose-200"
                              }`}
                            >
                              {learner.active ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">{setupBadge(learner.passwordSetupStatus)}</td>
                          <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap">
                            {formatDate(learner.registrationDate)}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenView(learner)}
                                title="View profile & audit"
                                aria-label={`View ${learner.name}`}
                                className="p-1.5 rounded-md text-slate-500 hover:text-[#6C1D5F] hover:bg-slate-100 cursor-pointer"
                              >
                                <Eye size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(learner)}
                                title="Edit learner"
                                aria-label={`Edit ${learner.name}`}
                                className="p-1.5 rounded-md text-slate-500 hover:text-[#6C1D5F] hover:bg-slate-100 cursor-pointer"
                              >
                                <Edit2 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenAssign(learner)}
                                title="Assign batches & courses"
                                aria-label={`Assign courses to ${learner.name}`}
                                className="p-1.5 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                              >
                                <BookOpen size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setResetConfirmTarget(learner)}
                                title={
                                  learner.passwordSetupStatus === "NO_LOGIN"
                                    ? "Provision login & temporary password"
                                    : "Reset password"
                                }
                                aria-label={
                                  learner.passwordSetupStatus === "NO_LOGIN"
                                    ? `Provision login for ${learner.name}`
                                    : `Reset password for ${learner.name}`
                                }
                                className="p-1.5 rounded-md text-slate-500 hover:text-amber-600 hover:bg-amber-50 cursor-pointer"
                              >
                                <KeyRound size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setStatusTarget(learner)}
                                title={learner.active ? "Deactivate learner" : "Activate learner"}
                                aria-label={`${learner.active ? "Deactivate" : "Activate"} ${learner.name}`}
                                className={`p-1.5 rounded-md cursor-pointer ${
                                  learner.active
                                    ? "text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                                    : "text-emerald-600 hover:bg-emerald-50"
                                }`}
                              >
                                <Power size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="px-4 py-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
                <span>
                  Showing <strong className="text-slate-700">{learners.length}</strong> of{" "}
                  <strong className="text-slate-700">{totalElements}</strong> learners
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    className="h-8 text-xs cursor-pointer"
                  >
                    Previous
                  </Button>
                  <span className="font-semibold text-slate-700">
                    Page {totalPages === 0 ? 0 : page + 1} of {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page + 1 >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="h-8 text-xs cursor-pointer"
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add Learner Modal */}
      <Dialog
        open={addOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !discardTarget) requestCloseAdd();
        }}
      >
        <DialogContent
          size="xl"
          onPointerDownOutside={(e) => {
            if (isAddDirty || discardTarget || e.target?.closest?.('[role="dialog"]')) {
              e.preventDefault();
              if (isAddDirty && !discardTarget && !e.target?.closest?.('[role="dialog"]')) {
                setDiscardTarget("add");
              }
            }
          }}
          onFocusOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => {
            if (isAddDirty) {
              e.preventDefault();
              if (!discardTarget) setDiscardTarget("add");
            }
          }}
          className="p-0 gap-0 overflow-hidden bg-white"
        >
          <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 bg-white">
            <DialogTitle className="text-base font-bold text-slate-900">Onboard New Learner</DialogTitle>
            <DialogDescription className="text-xs text-slate-500 leading-relaxed">
              Create a learner account with mandatory first-login password setup. Initial temporary password equals the registered 10-digit mobile number (valid 48 hours).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateLearner} className="flex flex-col flex-1 min-h-0">
            <DialogBody className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="min-w-0 space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    required
                    value={addForm.name}
                    onChange={(e) => setAddForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g., Ananya Verma"
                    className="h-10 text-[13px] px-3"
                  />
                </div>

                <div className="min-w-0 space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                    Work Email <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    required
                    type="email"
                    value={addForm.email}
                    onChange={(e) => setAddForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="ananya.verma@xebia.com"
                    className="h-10 text-[13px] px-3"
                  />
                </div>

                <div className="min-w-0 space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                    10-Digit Mobile Number <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    required
                    value={addForm.phoneNumber}
                    onChange={(e) => setAddForm((f) => ({ ...f, phoneNumber: e.target.value }))}
                    placeholder="9876543210 or +91 98765 43210"
                    className="h-10 text-[13px] px-3"
                  />
                </div>

                <div className="min-w-0 space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                    Department / Track
                  </label>
                  <Input
                    value={addForm.department}
                    onChange={(e) => setAddForm((f) => ({ ...f, department: e.target.value }))}
                    placeholder="e.g., Full Stack Engineering"
                    className="h-10 text-[13px] px-3"
                  />
                </div>
              </div>

              {batchLookup.length > 0 && (
                <AssignmentPickerSection
                  label="Optional Batch Assignment"
                  selectedCount={addForm.batchIds.length}
                  searchQuery={addBatchQuery}
                  onSearchChange={setAddBatchQuery}
                  searchPlaceholder="Filter batches by name or status..."
                  items={filteredAddBatches}
                  totalCount={batchLookup.length}
                  selectedIds={addForm.batchIds}
                  onToggle={(id) =>
                    setAddForm((f) => ({
                      ...f,
                      batchIds: f.batchIds.includes(id)
                        ? f.batchIds.filter((item) => item !== id)
                        : [...f.batchIds, id],
                    }))
                  }
                  getId={(b) => b.id}
                  getTitle={(b) => b.name || b.id}
                  getMeta={(b) => `Status: ${b.status || "Active"}`}
                  emptyMessage="No batches available."
                />
              )}

              {courseLookup.length > 0 && (
                <AssignmentPickerSection
                  label="Optional Direct Course Assignments"
                  selectedCount={addForm.courseIds.length}
                  searchQuery={addCourseQuery}
                  onSearchChange={setAddCourseQuery}
                  searchPlaceholder="Filter courses by title..."
                  items={filteredAddCourses}
                  totalCount={courseLookup.length}
                  selectedIds={addForm.courseIds}
                  onToggle={(id) =>
                    setAddForm((f) => ({
                      ...f,
                      courseIds: f.courseIds.includes(id)
                        ? f.courseIds.filter((item) => item !== id)
                        : [...f.courseIds, id],
                    }))
                  }
                  getId={(c) => c.id}
                  getTitle={(c) => c.title}
                  emptyMessage="No courses available."
                />
              )}
            </DialogBody>

            <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/80">
              <Button type="button" variant="outline" onClick={requestCloseAdd} className="h-9 px-4 cursor-pointer">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingAdd}
                className="h-9 px-5 bg-[#6C1D5F] hover:bg-[#4A1E47] text-white font-bold cursor-pointer"
              >
                {savingAdd ? "Onboarding..." : "Create Learner Account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Learner Modal */}
      <Dialog
        open={Boolean(editLearner)}
        onOpenChange={(open) => {
          if (!open && !discardTarget) requestCloseEdit();
        }}
      >
        <DialogContent
          size="lg"
          onPointerDownOutside={(e) => {
            if (isEditDirty || discardTarget || e.target?.closest?.('[role="dialog"]')) {
              e.preventDefault();
              if (isEditDirty && !discardTarget && !e.target?.closest?.('[role="dialog"]')) {
                setDiscardTarget("edit");
              }
            }
          }}
          onFocusOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => {
            if (isEditDirty) {
              e.preventDefault();
              if (!discardTarget) setDiscardTarget("edit");
            }
          }}
          className="p-0 gap-0 overflow-hidden bg-white"
        >
          <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 bg-white">
            <DialogTitle className="text-base font-bold text-slate-900">Edit Learner Profile</DialogTitle>
            <DialogDescription className="text-xs text-slate-500 leading-relaxed">
              Updating a learner&apos;s phone number updates contact information only and does not overwrite their existing password.
            </DialogDescription>
          </DialogHeader>
          {editLearner && (
            <form onSubmit={handleUpdateLearner} className="flex flex-col flex-1 min-h-0">
              <DialogBody className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">Full Name</label>
                    <Input
                      required
                      value={editLearner.name}
                      onChange={(e) => setEditLearner((prev) => ({ ...prev, name: e.target.value }))}
                      className="h-10 text-[13px] px-3"
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">Work Email</label>
                    <Input
                      required
                      type="email"
                      value={editLearner.email}
                      onChange={(e) => setEditLearner((prev) => ({ ...prev, email: e.target.value }))}
                      className="h-10 text-[13px] px-3"
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">Mobile Number</label>
                    <Input
                      required
                      value={editLearner.phoneNumber}
                      onChange={(e) => setEditLearner((prev) => ({ ...prev, phoneNumber: e.target.value }))}
                      className="h-10 text-[13px] px-3"
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">Department</label>
                    <Input
                      value={editLearner.department}
                      onChange={(e) => setEditLearner((prev) => ({ ...prev, department: e.target.value }))}
                      className="h-10 text-[13px] px-3"
                    />
                  </div>
                </div>
                <div className="min-w-0 space-y-1.5 sm:max-w-[50%]">
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">Status</label>
                  <Select
                    value={editLearner.status}
                    onValueChange={(val) => setEditLearner((prev) => ({ ...prev, status: val }))}
                  >
                    <SelectTrigger className="w-full h-10 text-[13px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Active">Active</SelectItem>
                      <SelectItem value="Inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </DialogBody>
              <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/80">
                <Button type="button" variant="outline" onClick={requestCloseEdit} className="h-9 px-4 cursor-pointer">
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingEdit}
                  className="h-9 px-5 bg-[#6C1D5F] hover:bg-[#4A1E47] text-white font-bold cursor-pointer"
                >
                  {savingEdit ? "Saving..." : "Save Changes"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Assign Batches & Courses Modal */}
      <Dialog
        open={Boolean(assignTarget)}
        onOpenChange={(open) => {
          if (!open && !discardTarget) requestCloseAssign();
        }}
      >
        <DialogContent
          size="xl"
          onPointerDownOutside={(e) => {
            if (isAssignDirty || discardTarget || e.target?.closest?.('[role="dialog"]')) {
              e.preventDefault();
              if (isAssignDirty && !discardTarget && !e.target?.closest?.('[role="dialog"]')) {
                setDiscardTarget("assign");
              }
            }
          }}
          onFocusOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => {
            if (isAssignDirty) {
              e.preventDefault();
              if (!discardTarget) setDiscardTarget("assign");
            }
          }}
          className="p-0 gap-0 overflow-hidden bg-white"
        >
          <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 bg-white">
            <DialogTitle className="text-base font-bold text-slate-900">
              Assign Batches &amp; Direct Courses
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 break-words [overflow-wrap:anywhere]">
              {assignTarget ? `Managing enrolments for ${assignTarget.name} (${assignTarget.email})` : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveAssignments} className="flex flex-col flex-1 min-h-0">
            <DialogBody className="space-y-5">
              <AssignmentPickerSection
                label="Batches"
                selectedCount={assignBatchIds.length}
                searchQuery={assignBatchQuery}
                onSearchChange={setAssignBatchQuery}
                searchPlaceholder="Search batches by name or course..."
                items={filteredAssignBatches}
                totalCount={batchLookup.length}
                selectedIds={assignBatchIds}
                onToggle={(id) => toggleIdInList(setAssignBatchIds, id)}
                getId={(b) => b.id}
                getTitle={(b) => b.name || b.id}
                getMeta={(b) => b.course || undefined}
                emptyMessage="No batches available yet."
              />

              <AssignmentPickerSection
                label="Direct Course Enrolments"
                selectedCount={assignCourseIds.length}
                searchQuery={assignCourseQuery}
                onSearchChange={setAssignCourseQuery}
                searchPlaceholder="Search direct courses by title..."
                items={filteredAssignCourses}
                totalCount={courseLookup.length}
                selectedIds={assignCourseIds}
                onToggle={(id) => toggleIdInList(setAssignCourseIds, id)}
                getId={(c) => c.id}
                getTitle={(c) => c.title}
                emptyMessage="No courses available."
              />
            </DialogBody>

            <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/80">
              <Button type="button" variant="outline" onClick={requestCloseAssign} className="h-9 px-4 cursor-pointer">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingAssign}
                className="h-9 px-5 bg-[#6C1D5F] hover:bg-[#4A1E47] text-white font-bold cursor-pointer"
              >
                {savingAssign ? "Syncing Enrolments..." : "Save Assignments"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* View Learner Details & Password Audit Modal */}
      <Dialog open={Boolean(viewLearner)} onOpenChange={(open) => !open && setViewLearner(null)}>
        <DialogContent size="xl" className="p-0 gap-0 overflow-hidden bg-white">
          <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 bg-white">
            <DialogTitle className="text-base font-bold text-slate-900">Learner Profile Details</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Enrolments, password setup state, and administrator reset audit log.
            </DialogDescription>
          </DialogHeader>
          {viewLearner && (
            <DialogBody className="space-y-6 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 bg-slate-50/90 border border-slate-200 rounded-xl p-4 sm:p-5">
                <div className="min-w-0 space-y-1">
                  <span className="text-[11px] text-slate-500 font-semibold uppercase tracking-wide block">Full Name</span>
                  <span className="font-bold text-sm text-slate-900 block break-words [overflow-wrap:anywhere]">{viewLearner.name}</span>
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-[11px] text-slate-500 font-semibold uppercase tracking-wide block">Learner ID</span>
                  <span className="font-mono text-xs font-semibold text-slate-800 block break-all select-all">{viewLearner.id}</span>
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-[11px] text-slate-500 font-semibold uppercase tracking-wide block">Work Email</span>
                  <span className="font-medium text-[13px] text-slate-800 block [overflow-wrap:anywhere] select-all">
                    {viewLearner.email}
                  </span>
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-[11px] text-slate-500 font-semibold uppercase tracking-wide block">Mobile Number</span>
                  <span className="font-medium text-[13px] text-slate-800 tabular-nums block">
                    {viewLearner.phoneNumber || "—"}
                  </span>
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-[11px] text-slate-500 font-semibold uppercase tracking-wide block">Department / Track</span>
                  <span className="font-medium text-slate-800 block break-words [overflow-wrap:anywhere]">
                    {viewLearner.department || "—"}
                  </span>
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-[11px] text-slate-500 font-semibold uppercase tracking-wide block">Registered</span>
                  <span className="font-medium text-slate-700 block">
                    {formatDate(viewLearner.registrationDate)}
                  </span>
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-[11px] text-slate-500 font-semibold uppercase tracking-wide block">Password Setup</span>
                  <div className="pt-0.5">{setupBadge(viewLearner.passwordSetupStatus)}</div>
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-[11px] text-slate-500 font-semibold uppercase tracking-wide block">Account Status</span>
                  <div className="pt-0.5">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        viewLearner.active
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-rose-50 text-rose-700 border-rose-200"
                      }`}
                    >
                      {viewLearner.active ? "Active" : "Inactive"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-[13px] text-slate-800">Active Course Enrolments</h4>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {viewLearner.assignedCourses?.length || 0} enrolled
                  </span>
                </div>
                {!viewLearner.assignedCourses?.length ? (
                  <p className="text-slate-400 italic py-1">No courses assigned yet.</p>
                ) : (
                  <div className="space-y-2">
                    {viewLearner.assignedCourses.map((c) => (
                      <div
                        key={c.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl border border-slate-200 bg-white min-w-0"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="font-semibold text-[13px] text-slate-800 break-words [overflow-wrap:anywhere]">
                            {c.title}
                          </div>
                          <div className="text-[11px] text-slate-500 break-words [overflow-wrap:anywhere]">
                            Source: {c.source} · Status: {c.enrolmentStatus}
                          </div>
                        </div>
                        <span className="shrink-0 self-start sm:self-center px-2.5 py-1 rounded-md bg-[#6C1D5F]/10 text-[#6C1D5F] text-xs font-bold tabular-nums">
                          {c.progressPercent}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5 min-w-0">
                <h4 className="font-bold text-[13px] text-slate-800">Password Reset Audit Log</h4>
                {loadingAudits ? (
                  <p className="text-slate-400 py-1">Loading audit entries...</p>
                ) : audits.length === 0 ? (
                  <p className="text-slate-400 italic py-1">No administrator password resets recorded.</p>
                ) : (
                  <div className="space-y-2">
                    {audits.map((audit) => (
                      <div key={audit.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs min-w-0 space-y-1">
                        <div className="font-semibold text-slate-800 break-all [overflow-wrap:anywhere]">
                          Reset by {audit.performedByEmail || audit.performedByUserId}
                        </div>
                        <div className="text-slate-500 break-words [overflow-wrap:anywhere]">
                          {formatDateTime(audit.createdAt)} · {audit.notes}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </DialogBody>
          )}
          <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/80">
            <Button type="button" onClick={() => setViewLearner(null)} className="h-9 px-5 bg-[#6C1D5F] hover:bg-[#4A1E47] text-white font-semibold cursor-pointer">
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Password Reset Modal */}
      <Dialog
        open={Boolean(resetConfirmTarget)}
        onOpenChange={(open) => !open && setResetConfirmTarget(null)}
      >
        <DialogContent size="sm" className="bg-white rounded-2xl p-6 gap-4">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              {resetConfirmTarget?.passwordSetupStatus === "NO_LOGIN"
                ? "Provision Login & Temporary Password?"
                : "Reset Learner Password?"}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 pt-1 leading-relaxed break-words [overflow-wrap:anywhere]">
              {resetConfirmTarget?.passwordSetupStatus === "NO_LOGIN" ? (
                <>
                  This legacy learner profile has no login account yet. Provisioning will create their Student
                  authentication account (preserving <strong>{resetConfirmTarget?.id}</strong> and existing enrolments)
                  with a one-time temporary password valid for 48 hours.
                </>
              ) : (
                <>
                  This will generate a new one-time temporary password (valid 48 hours) for{" "}
                  <strong>{resetConfirmTarget?.name}</strong>, revoke all active login tokens, and force them to choose
                  a new password on their next login.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-2 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={() => setResetConfirmTarget(null)} className="cursor-pointer">
              Cancel
            </Button>
            <Button
              type="button"
              disabled={resettingPwd}
              onClick={handleConfirmResetPassword}
              className="bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
            >
              {resettingPwd
                ? "Generating..."
                : resetConfirmTarget?.passwordSetupStatus === "NO_LOGIN"
                  ? "Provision Login"
                  : "Reset Password"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* One-Time Temporary Password Display Modal */}
      <Dialog open={Boolean(resetResult)} onOpenChange={(open) => !open && setResetResult(null)}>
        <DialogContent size="md" className="bg-white rounded-2xl p-6 gap-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
              <KeyRound size={18} className="text-amber-600 shrink-0" />
              Temporary Password Issued
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 pt-1 break-words [overflow-wrap:anywhere]">
              Share this temporary password securely with <strong>{resetResult?.email}</strong>. It is shown only once and expires at{" "}
              <strong>{formatDateTime(resetResult?.expiresAt)}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="my-1 p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 min-w-0">
            <code className="text-sm font-mono font-bold text-amber-950 select-all break-all">
              {resetResult?.temporaryPassword}
            </code>
            <Button type="button" variant="outline" size="sm" onClick={handleCopyPassword} className="shrink-0 cursor-pointer">
              {copiedPwd ? <Check size={14} className="mr-1 text-emerald-600" /> : <Copy size={14} className="mr-1" />}
              {copiedPwd ? "Copied" : "Copy"}
            </Button>
          </div>
          <DialogFooter className="pt-2 border-t border-slate-100">
            <Button type="button" onClick={() => setResetResult(null)} className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white cursor-pointer">
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Activate / Deactivate Confirmation Modal */}
      <Dialog open={Boolean(statusTarget)} onOpenChange={(open) => !open && setStatusTarget(null)}>
        <DialogContent size="sm" className="bg-white rounded-2xl p-6 gap-4">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900">
              {statusTarget?.active ? "Deactivate Learner Account?" : "Activate Learner Account?"}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 pt-1 leading-relaxed break-words [overflow-wrap:anywhere]">
              {statusTarget?.active
                ? `${statusTarget?.name} will immediately lose login access and any active sessions will be revoked. Historical course progress will be preserved.`
                : `${statusTarget?.name} will regain login access to their enrolled courses and progress.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-2 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={() => setStatusTarget(null)} className="cursor-pointer">
              Cancel
            </Button>
            <Button
              type="button"
              disabled={updatingStatus}
              onClick={handleConfirmStatusToggle}
              className={`text-white font-bold cursor-pointer ${
                statusTarget?.active ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              {updatingStatus ? "Updating..." : statusTarget?.active ? "Deactivate Account" : "Activate Account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UnsavedChangesDialog
        open={Boolean(discardTarget)}
        onKeepEditing={() => setDiscardTarget(null)}
        onDiscard={handleConfirmDiscard}
      />
    </AppLayout>
  );
}
