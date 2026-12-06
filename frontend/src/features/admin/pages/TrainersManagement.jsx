import { useState, useEffect, useCallback, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import AppLayout from "@/app/layouts/AppLayout";
import {
  Users,
  CheckCircle2,
  KeyRound,
  BookOpen,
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
  Phone,
  Mail,
  Layers,
  LayoutGrid,
  List,
  Briefcase,
  Trash2,
  Shield,
  Info,
  AlertTriangle,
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
import DeleteDialog from "@/shared/components/DeleteDialog";
import ActionMenu from "@/shared/components/ui/action-menu";
import UnsavedChangesDialog from "@/shared/components/form/UnsavedChangesDialog";
import ManageTrainerAssignmentsModal from "@/features/admin/components/ManageTrainerAssignmentsModal";
import ManageBatchTrainersModal from "@/features/batches/components/ManageBatchTrainersModal";
import { toast } from "sonner";
import trainerService from "@/features/trainer/services/trainerService";
import batchService from "@/features/batches/services/batchService";
import { publishDataSync, subscribeDataSync } from "@/shared/utils/dataSync";
import { getApiErrorMessage } from "@/shared/utils/apiError";
import { queryKeys } from "@/shared/lib/queryClient";
import { useAuthScope, useAssignmentConflictsQuery } from "@/shared/hooks/usePortalQueries";
import {
  StatsRowSkeleton,
  TableSkeleton,
  CardGridSkeleton,
  QueryErrorState,
  RefreshingPill,
} from "@/shared/components/ui/data-states";
import {
  normalizeMobileInput,
  isValidIndianMobile,
  isValidEmailAddress,
  formatAccountDateTime,
  getPasswordSetupBadge,
} from "@/shared/utils/accountUtils";

const EMPTY_ADD_FORM = {
  name: "",
  email: "",
  phoneNumber: "",
  specialization: "",
  dept: "",
  role: "",
  canEditCourseContent: false,
};

export default function TrainersManagement() {
  const [searchParams, setSearchParams] = useSearchParams();
  const scope = useAuthScope();

  const search = searchParams.get("q") || "";
  const statusFilter = searchParams.get("status") || "all";
  const viewMode = searchParams.get("view") === "cards" ? "cards" : "table";
  const parsedPage = Number.parseInt(searchParams.get("page") || "0", 10);
  const page = Number.isNaN(parsedPage) || parsedPage < 0 ? 0 : parsedPage;
  const pageSize = 10;

  const [debouncedSearch, setDebouncedSearch] = useState(search);
  useEffect(() => {
    if (search === "" || search === debouncedSearch) {
      setDebouncedSearch(search);
      return undefined;
    }
    const timer = setTimeout(() => setDebouncedSearch(search), 220);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);
  const effectiveSearch = search === "" ? "" : debouncedSearch;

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
              (key === "view" && value === "table") ||
              (key === "page" && Number(value) <= 0)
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

  const setViewMode = useCallback(
    (nextView) => updateFilters({ view: nextView }),
    [updateFilters]
  );

  // Create Trainer modal
  const [addOpen, setAddOpen] = useState(false);
  const [savingAdd, setSavingAdd] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_ADD_FORM);

  // View Details + Audits modal
  const [viewTrainer, setViewTrainer] = useState(null);
  const [audits, setAudits] = useState([]);
  const [loadingAudits, setLoadingAudits] = useState(false);

  // Edit Trainer modal
  const [editTrainer, setEditTrainer] = useState(null);
  const [editInitial, setEditInitial] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Manage batch-course assignments modal
  const [assignTarget, setAssignTarget] = useState(null);
  const [resolveBatchModalTarget, setResolveBatchModalTarget] = useState(null);

  // Unsaved-changes guard
  const [discardTarget, setDiscardTarget] = useState(null);

  // Reset Password confirmation + one-time temporary password modal
  const [resetConfirmTarget, setResetConfirmTarget] = useState(null);
  const [resettingPwd, setResettingPwd] = useState(false);
  const [resetResult, setResetResult] = useState(null);
  const [copiedPwd, setCopiedPwd] = useState(false);

  // Activate / Deactivate modal
  const [statusTarget, setStatusTarget] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Delete Trainer modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingTrainer, setDeletingTrainer] = useState(false);

  const trainerStatsQuery = useQuery({
    queryKey: queryKeys.trainerStats(scope),
    queryFn: ({ signal }) => trainerService.getTrainerStats({ signal }),
  });

  const conflictsQuery = useAssignmentConflictsQuery();

  const trainersQuery = useQuery({
    queryKey: queryKeys.trainers(scope, {
      q: effectiveSearch.trim(),
      status: statusFilter,
      page,
      size: pageSize,
    }),
    queryFn: ({ signal }) =>
      trainerService.getTrainers(
        {
          q: effectiveSearch.trim() || undefined,
          status: statusFilter !== "all" ? statusFilter : undefined,
          page,
          size: pageSize,
          sortBy: "name",
          sortDir: "asc",
        },
        { signal }
      ),
    placeholderData: (prev) => prev,
  });

  const stats = useMemo(
    () => trainerStatsQuery.data?.data ?? null,
    [trainerStatsQuery.data]
  );
  const assignmentConflicts = conflictsQuery.data ?? null;

  const rawPageData = trainersQuery.data?.data;
  const trainers = useMemo(() => {
    if (rawPageData && Array.isArray(rawPageData.content)) return rawPageData.content;
    if (Array.isArray(rawPageData)) return rawPageData;
    return [];
  }, [rawPageData]);
  const totalElements = useMemo(() => {
    if (rawPageData && Array.isArray(rawPageData.content)) return rawPageData.totalElements || 0;
    if (Array.isArray(rawPageData)) return rawPageData.length;
    return 0;
  }, [rawPageData]);
  const totalPages = useMemo(() => {
    if (rawPageData && Array.isArray(rawPageData.content)) return rawPageData.totalPages || 0;
    if (Array.isArray(rawPageData)) return 1;
    return 0;
  }, [rawPageData]);

  const loading = trainersQuery.isPending && trainersQuery.data === undefined;
  const isError = trainersQuery.isError && trainersQuery.data === undefined;
  const isStatsLoading = trainerStatsQuery.isPending && stats === null;
  const isStatsError = trainerStatsQuery.isError && stats === null;
  const isRefreshing =
    (trainersQuery.isFetching || trainerStatsQuery.isFetching || conflictsQuery.isFetching) &&
    !loading;

  const loadMetadata = useCallback(() => {
    trainerStatsQuery.refetch();
    conflictsQuery.refetch();
  }, [trainerStatsQuery, conflictsQuery]);

  const loadTrainers = useCallback(() => {
    trainersQuery.refetch();
  }, [trainersQuery]);

  const handleOpenResolveConflictBatch = async (batchId, batchName) => {
    if (!batchId) return;
    try {
      const res = await batchService.getBatchById(batchId);
      setResolveBatchModalTarget(res || { id: batchId, name: batchName || batchId });
    } catch {
      setResolveBatchModalTarget({ id: batchId, name: batchName || batchId });
    }
  };

  useEffect(() => {
    return subscribeDataSync(["trainers", "batches"], () => {
      trainersQuery.refetch();
      trainerStatsQuery.refetch();
      conflictsQuery.refetch();
    });
  }, [trainersQuery, trainerStatsQuery, conflictsQuery]);

  useEffect(() => {
    setViewTrainer((prev) => {
      if (!prev?.id) return prev;
      const latest = trainers.find((t) => t.id === prev.id);
      return latest || prev;
    });
  }, [trainers]);

  const loadAuditsForTrainer = useCallback(async (trainerId) => {
    setLoadingAudits(true);
    try {
      const auditRes = await trainerService.getPasswordResetAudits(trainerId);
      setAudits(Array.isArray(auditRes?.data) ? auditRes.data : []);
    } catch {
      setAudits([]);
    } finally {
      setLoadingAudits(false);
    }
  }, []);

  const handleOpenView = async (trainer) => {
    setViewTrainer(trainer);
    setAudits([]);
    await loadAuditsForTrainer(trainer.id);
  };

  const handleOpenEdit = (trainer) => {
    const initial = {
      id: trainer.id,
      name: trainer.name || "",
      email: trainer.email || "",
      phoneNumber: trainer.phoneNumber || "",
      specialization: trainer.specialization || "",
      dept: trainer.dept || "",
      role: trainer.role || "Trainer",
      status: trainer.active ? "Active" : "Inactive",
      canEditCourseContent: Boolean(trainer.canEditCourseContent),
    };
    setEditInitial(initial);
    setEditTrainer(initial);
  };

  const handleOpenAssign = (trainer) => {
    setAssignTarget(trainer);
  };

  const isAddDirty = Boolean(
    addForm.name.trim() ||
      addForm.email.trim() ||
      addForm.phoneNumber.trim() ||
      addForm.specialization.trim() ||
      addForm.dept.trim() ||
      addForm.role.trim() ||
      addForm.canEditCourseContent
  );

  const isEditDirty = Boolean(
    editTrainer &&
      editInitial &&
      (editTrainer.name !== editInitial.name ||
        editTrainer.email !== editInitial.email ||
        editTrainer.phoneNumber !== editInitial.phoneNumber ||
        editTrainer.specialization !== editInitial.specialization ||
        editTrainer.dept !== editInitial.dept ||
        editTrainer.role !== editInitial.role ||
        editTrainer.status !== editInitial.status ||
        Boolean(editTrainer.canEditCourseContent) !== Boolean(editInitial.canEditCourseContent))
  );

  const resetAddState = () => {
    setAddForm(EMPTY_ADD_FORM);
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
    setEditTrainer(null);
    setEditInitial(null);
  };

  const handleConfirmDiscard = () => {
    if (discardTarget === "add") {
      resetAddState();
    } else if (discardTarget === "edit") {
      setEditTrainer(null);
      setEditInitial(null);
    }
    setDiscardTarget(null);
  };

  const handleCreateTrainer = async (e) => {
    e.preventDefault();
    if (!addForm.name.trim()) {
      toast.error("Trainer full name is required.");
      return;
    }
    if (!isValidEmailAddress(addForm.email)) {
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
        specialization: addForm.specialization.trim(),
        dept: addForm.dept.trim(),
        role: addForm.role.trim() || "Trainer",
        canEditCourseContent: Boolean(addForm.canEditCourseContent),
      };
      const res = await trainerService.createTrainer(payload);
      toast.success(
        `Trainer "${res?.data?.name || payload.name}" created with 0 assigned batches/courses. Initial password is their 10-digit mobile number.`
      );
      resetAddState();
      updateFilters({ page: 0 });
      loadTrainers();
      loadMetadata();
      publishDataSync(["trainers", "batches"]);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to onboard trainer."));
    } finally {
      setSavingAdd(false);
    }
  };

  const handleUpdateTrainer = async (e) => {
    e.preventDefault();
    if (!editTrainer) return;
    if (!editTrainer.name.trim()) {
      toast.error("Trainer full name is required.");
      return;
    }
    if (!isValidEmailAddress(editTrainer.email)) {
      toast.error("Enter a valid email address.");
      return;
    }
    if (!isValidIndianMobile(editTrainer.phoneNumber)) {
      toast.error("Enter a valid 10-digit Indian mobile number starting with 6-9.");
      return;
    }

    setSavingEdit(true);
    try {
      const res = await trainerService.updateTrainer(editTrainer.id, {
        name: editTrainer.name.trim(),
        email: editTrainer.email.trim().toLowerCase(),
        phoneNumber: normalizeMobileInput(editTrainer.phoneNumber),
        specialization: editTrainer.specialization.trim(),
        dept: editTrainer.dept.trim(),
        role: editTrainer.role.trim() || "Trainer",
        status: editTrainer.status,
        canEditCourseContent: Boolean(editTrainer.canEditCourseContent),
      });
      toast.success("Trainer profile updated cleanly.");
      if (viewTrainer?.id === editTrainer.id && res?.data) {
        setViewTrainer(res.data);
      }
      setEditTrainer(null);
      setEditInitial(null);
      loadTrainers();
      loadMetadata();
      publishDataSync(["trainers", "batches"]);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update trainer."));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmResetPassword = async () => {
    if (!resetConfirmTarget) return;
    setResettingPwd(true);
    try {
      const targetId = resetConfirmTarget.id;
      const wasNoLogin = resetConfirmTarget.passwordSetupStatus === "NO_LOGIN";
      const res = await trainerService.resetTrainerPassword(targetId);
      setResetResult(res?.data || null);
      setCopiedPwd(false);
      setResetConfirmTarget(null);
      toast.success(
        wasNoLogin
          ? "Login account provisioned with a one-time temporary password."
          : "New temporary password generated for trainer."
      );
      loadTrainers();
      loadMetadata();
      if (viewTrainer?.id === targetId) {
        trainerService
          .getTrainerById(targetId)
          .then((detailRes) => {
            if (detailRes?.data) {
              setViewTrainer(detailRes.data);
            }
          })
          .catch(() => {});
        loadAuditsForTrainer(targetId);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to reset trainer password."));
    } finally {
      setResettingPwd(false);
    }
  };

  const handleConfirmStatusToggle = async () => {
    if (!statusTarget) return;
    setUpdatingStatus(true);
    try {
      const nextActive = !statusTarget.active;
      const res = await trainerService.updateTrainerStatus(statusTarget.id, nextActive);
      toast.success(`${statusTarget.name} account ${nextActive ? "activated" : "deactivated"}.`);
      if (viewTrainer?.id === statusTarget.id && res?.data) {
        setViewTrainer(res.data);
      }
      setStatusTarget(null);
      loadTrainers();
      loadMetadata();
      publishDataSync(["trainers"]);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update trainer status."));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleToggleContentPermission = async (trainer) => {
    if (!trainer?.id) return;
    const nextCanEdit = !trainer.canEditCourseContent;
    try {
      const res = await trainerService.updateCourseContentPermission(trainer.id, nextCanEdit);
      toast.success(
        nextCanEdit
          ? `Granted course content editing to ${trainer.name}.`
          : `Revoked course content editing from ${trainer.name}.`
      );
      if (viewTrainer?.id === trainer.id && res?.data) {
        setViewTrainer(res.data);
      }
      loadTrainers();
      loadMetadata();
      publishDataSync(["trainers"]);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update content editing permission."));
    }
  };

  const handleConfirmDeleteTrainer = async () => {
    if (!deleteTarget) return;
    setDeletingTrainer(true);
    try {
      const targetId = deleteTarget.id;
      const targetName = deleteTarget.name;
      await trainerService.deleteTrainer(targetId);
      toast.success(`Trainer "${targetName}" deleted cleanly.`);
      if (viewTrainer?.id === targetId) {
        setViewTrainer(null);
      }
      setDeleteTarget(null);
      if (trainers.length <= 1 && page > 0) {
        updateFilters({ page: Math.max(0, page - 1) });
      } else {
        loadTrainers();
      }
      loadMetadata();
      publishDataSync(["trainers", "batches"]);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to delete trainer."));
    } finally {
      setDeletingTrainer(false);
    }
  };

  const handleCopyPassword = async () => {
    if (!resetResult?.temporaryPassword) return;
    try {
      await navigator.clipboard.writeText(resetResult.temporaryPassword);
      setCopiedPwd(true);
      toast.success("Temporary password copied to clipboard.");
    } catch {
      toast.error("Copy failed — please copy manually.");
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6 pb-10 min-w-0">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
              <Link to="/admin" className="hover:text-[#6C1D5F]">Admin</Link>
              <ChevronRight size={13} />
              <span className="text-slate-700 font-semibold">Trainers Management</span>
            </div>
            <h1 className="text-xl font-bold text-slate-900">Trainers Onboarding &amp; Directory</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Onboard corporate trainers independently, assign explicit batch-course teaching pairs, and manage credentials &amp; permissions.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <RefreshingPill refreshing={isRefreshing} />
            <Button
              onClick={() => setAddOpen(true)}
              className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-xs font-bold h-9 px-4 cursor-pointer shrink-0"
            >
              <UserPlus size={14} className="mr-1.5" /> Add Trainer
            </Button>
          </div>
        </div>

        {/* Summary KPIs */}
        {isStatsLoading ? (
          <StatsRowSkeleton count={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" />
        ) : !isStatsError && stats ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between shadow-xs min-w-0">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Trainers</p>
                <p className="text-2xl font-black text-slate-900 mt-1">{stats.totalTrainers || 0}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-[#6C1D5F]/10 text-[#6C1D5F] flex items-center justify-center shrink-0">
                <Users size={18} />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between shadow-xs min-w-0">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Active Accounts</p>
                <p className="text-2xl font-black text-emerald-700 mt-1">{stats.activeTrainers || 0}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 size={18} />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between shadow-xs min-w-0">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Pending Password Setup</p>
                <p className="text-2xl font-black text-amber-700 mt-1">{stats.pendingPasswordSetup || 0}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <KeyRound size={18} />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between shadow-xs min-w-0">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Assigned Courses</p>
                <p className="text-2xl font-black text-slate-900 mt-1">{stats.totalCoursesAssigned || 0}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <BookOpen size={18} />
              </div>
            </div>
          </div>
        ) : null}

        {assignmentConflicts && assignmentConflicts.totalConflictCount > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-4 space-y-2.5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle size={18} className="text-amber-700 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-amber-900">
                    Legacy Trainer Assignment Conflicts Detected ({assignmentConflicts.totalConflictCount})
                  </p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    A student can have only one active trainer per course. Existing assignments were preserved for Administrator review—select a single trainer per conflicted batch-course below.
                  </p>
                </div>
              </div>
            </div>
            <div className="space-y-1.5 pl-6">
              {(assignmentConflicts.conflicts || []).map((conflict, idx) => (
                <div
                  key={`${conflict.conflictType}-${conflict.batchId || conflict.studentId}-${conflict.courseId}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 border border-amber-200 px-3 py-2 text-[11px]"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold text-slate-800 [overflow-wrap:anywhere]">
                      {conflict.message}
                    </p>
                    {Array.isArray(conflict.conflictingTrainers) && conflict.conflictingTrainers.length > 0 && (
                      <p className="text-[10.5px] text-slate-500">
                        Active trainers:{" "}
                        {conflict.conflictingTrainers
                          .map((ct) =>
                            ct.batchName && conflict.conflictType !== "BATCH_COURSE_MULTIPLE_TRAINERS"
                              ? `${ct.trainerName} (${ct.batchName})`
                              : ct.trainerName
                          )
                          .join(" vs ")}
                      </p>
                    )}
                  </div>
                  {conflict.batchId && (
                    <Button
                      type="button"
                      size="xs"
                      onClick={() => handleOpenResolveConflictBatch(conflict.batchId, conflict.batchName)}
                      className="h-7 px-2.5 bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      Resolve Batch Conflict
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Search, Filter & View Controls */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden min-w-0">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  updateFilters({ q: e.target.value, page: 0 }, { replace: true });
                }}
                placeholder="Search trainers by name, email, phone, specialization, or ID..."
                className="pl-9 h-9 text-xs bg-slate-50 border-slate-200"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  updateFilters({ status: val, page: 0 });
                }}
              >
                <SelectTrigger className="w-full sm:w-36 h-9 text-xs bg-slate-50 border-slate-200 font-semibold">
                  <SelectValue placeholder="Account Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>

              <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                    viewMode === "table" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  <List size={13} /> Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("cards")}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                    viewMode === "cards" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  <LayoutGrid size={13} /> Cards
                </button>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="p-4">
              {viewMode === "cards" ? (
                <CardGridSkeleton count={6} className="grid-cols-1 md:grid-cols-2 lg:grid-cols-3" />
              ) : (
                <TableSkeleton rows={6} columns={7} />
              )}
            </div>
          ) : isError ? (
            <div className="p-6">
              <QueryErrorState
                title="Unable to load trainers directory"
                message={getApiErrorMessage(trainersQuery.error, "We couldn't fetch trainers right now.")}
                onRetry={() => {
                  trainersQuery.refetch();
                  trainerStatsQuery.refetch();
                }}
              />
            </div>
          ) : trainers.length === 0 ? (
            <div className="p-10">
              <EmptyState
                icon={Users}
                title="No trainers found"
                description="Onboard your first trainer or adjust your search and filter criteria."
                action={
                  <Button
                    onClick={() => setAddOpen(true)}
                    className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-xs font-bold cursor-pointer"
                  >
                    <UserPlus size={14} className="mr-1.5" /> Add First Trainer
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              {viewMode === "table" ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        <th className="px-3.5 py-3">Trainer</th>
                        <th className="px-3.5 py-3">Contact</th>
                        <th className="px-3.5 py-3">Specialization</th>
                        <th className="px-3.5 py-3">Teaching Assignments</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-3.5 py-3">Password</th>
                        <th className="px-3.5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {trainers.map((trainer) => {
                        const initials = (trainer.name || "T")
                          .split(" ")
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((part) => part[0]?.toUpperCase())
                          .join("");
                        const setupBadge = getPasswordSetupBadge(trainer.passwordSetupStatus);
                        const assignmentGroups = trainer.assignmentGroups || [];
                        const assignmentsCount = trainer.assignmentsCount ?? 0;

                        return (
                          <tr key={trainer.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="px-3.5 py-3 align-top">
                              <div className="flex items-center gap-2.5 min-w-[140px]">
                                <div className="w-8 h-8 rounded-full bg-[#6C1D5F]/10 text-[#6C1D5F] font-bold text-[11px] flex items-center justify-center shrink-0">
                                  {initials || "T"}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 [overflow-wrap:anywhere]">{trainer.name}</p>
                                  <p className="text-[11px] text-slate-400 font-mono [overflow-wrap:anywhere]">
                                    {trainer.id} · Trainer
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="px-3.5 py-3 align-top min-w-[165px]">
                              <p className="text-slate-700 font-medium [overflow-wrap:anywhere]">{trainer.email}</p>
                              <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                                {trainer.phoneNumber || "Not set"}
                              </p>
                            </td>

                            <td className="px-3.5 py-3 align-top min-w-[120px]">
                              <p className="text-slate-700 font-medium [overflow-wrap:anywhere]">
                                {trainer.specialization || trainer.dept || "General"}
                              </p>
                              {trainer.role && trainer.role !== "Trainer" && (
                                <p className="text-[11px] text-slate-400 mt-0.5 [overflow-wrap:anywhere]">
                                  {trainer.role}
                                </p>
                              )}
                            </td>

                            <td className="px-3.5 py-3 align-top min-w-[220px]">
                              {assignmentGroups.length === 0 ? (
                                <span className="text-slate-400">0 assignments</span>
                              ) : (
                                <div className="space-y-1.5">
                                  {assignmentGroups.slice(0, 2).map((group) => (
                                    <div
                                      key={group.batchId}
                                      className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1.5"
                                    >
                                      <p className="text-[10.5px] font-bold text-slate-800 [overflow-wrap:anywhere]">
                                        {group.batchName}
                                      </p>
                                      <div className="flex flex-wrap gap-1 mt-1">
                                        {(group.courses || []).slice(0, 3).map((course) => (
                                          <span
                                            key={course.courseId}
                                            className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#6C1D5F]/10 text-[#6C1D5F] text-[10px] font-semibold [overflow-wrap:anywhere]"
                                          >
                                            {course.courseTitle}
                                          </span>
                                        ))}
                                        {(group.courses || []).length > 3 && (
                                          <span className="text-[10px] text-slate-500 font-semibold">
                                            +{group.courses.length - 3} more
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                  {assignmentGroups.length > 2 && (
                                    <p className="text-[10px] text-[#6C1D5F] font-semibold">
                                      +{assignmentGroups.length - 2} more batch{assignmentGroups.length - 2 === 1 ? "" : "es"} ({assignmentsCount} pairs total)
                                    </p>
                                  )}
                                </div>
                              )}
                            </td>

                            <td className="px-3.5 py-3 align-top">
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                    trainer.active
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      : "bg-slate-100 text-slate-600 border-slate-200"
                                  }`}
                                >
                                  {trainer.active ? "Active" : "Inactive"}
                                </span>
                                {trainer.canEditCourseContent && (
                                  <span
                                    title="Explicit permission to edit modules, submodules & lesson content in assigned courses"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap"
                                  >
                                    <Shield size={10} /> Content Editor
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="px-3.5 py-3 align-top">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${setupBadge.cls}`}
                              >
                                {setupBadge.label}
                              </span>
                            </td>

                            <td className="px-3.5 py-3 align-top text-right">
                              <ActionMenu
                                label={`Actions for ${trainer.name}`}
                                items={[
                                  {
                                    label: "View Details",
                                    icon: Eye,
                                    onSelect: () => handleOpenView(trainer),
                                  },
                                  {
                                    label: "Edit",
                                    icon: Edit2,
                                    onSelect: () => handleOpenEdit(trainer),
                                  },
                                  {
                                    label: "Manage Assignments",
                                    icon: Layers,
                                    onSelect: () => handleOpenAssign(trainer),
                                  },
                                  {
                                    label: trainer.canEditCourseContent
                                      ? "Revoke Content Editing"
                                      : "Allow Content Editing",
                                    icon: Shield,
                                    onSelect: () => handleToggleContentPermission(trainer),
                                  },
                                  {
                                    label:
                                      trainer.passwordSetupStatus === "NO_LOGIN"
                                        ? "Provision Login & Password"
                                        : "Reset Password",
                                    icon: KeyRound,
                                    onSelect: () => setResetConfirmTarget(trainer),
                                  },
                                  {
                                    label: trainer.active ? "Deactivate" : "Activate",
                                    icon: Power,
                                    onSelect: () => setStatusTarget(trainer),
                                  },
                                  {
                                    label: "Delete",
                                    icon: Trash2,
                                    destructive: true,
                                    onSelect: () => setDeleteTarget(trainer),
                                  },
                                ]}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {trainers.map((trainer) => {
                    const initials = (trainer.name || "T")
                      .split(" ")
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((part) => part[0]?.toUpperCase())
                      .join("");
                    const setupBadge = getPasswordSetupBadge(trainer.passwordSetupStatus);
                    return (
                      <div
                        key={trainer.id}
                        className="border border-slate-200 rounded-xl p-4 bg-white flex flex-col justify-between gap-4 hover:shadow-sm transition-shadow min-w-0"
                      >
                        <div className="space-y-3 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-10 h-10 rounded-full bg-[#6C1D5F]/10 text-[#6C1D5F] font-bold text-xs flex items-center justify-center shrink-0">
                                {initials || "T"}
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-sm font-bold text-slate-900 [overflow-wrap:anywhere]">
                                  {trainer.name}
                                </h3>
                                <p className="text-[11px] text-slate-400 [overflow-wrap:anywhere]">
                                  {trainer.specialization || trainer.dept || "Trainer"}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold border ${setupBadge.cls}`}
                            >
                              {setupBadge.label}
                            </span>
                          </div>

                          <div className="space-y-1 text-xs text-slate-600 min-w-0">
                            <p className="flex items-center gap-1.5 [overflow-wrap:anywhere]">
                              <Mail size={12} className="text-slate-400 shrink-0" />
                              <span className="min-w-0">{trainer.email}</span>
                            </p>
                            <p className="flex items-center gap-1.5 font-mono">
                              <Phone size={12} className="text-slate-400 shrink-0" />
                              <span>{trainer.phoneNumber || "Not set"}</span>
                            </p>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center">
                            <div className="bg-slate-50 rounded-lg p-2">
                              <p className="text-[10px] font-bold text-slate-400 uppercase">Batches</p>
                              <p className="text-sm font-black text-slate-900">
                                {trainer.batchesCount ?? (trainer.batches || []).length}
                              </p>
                            </div>
                            <div className="bg-slate-50 rounded-lg p-2">
                              <p className="text-[10px] font-bold text-slate-400 uppercase">Courses</p>
                              <p className="text-sm font-black text-slate-900">
                                {(trainer.assignedCourses || []).length}
                              </p>
                            </div>
                            <div className="bg-slate-50 rounded-lg p-2">
                              <p className="text-[10px] font-bold text-slate-400 uppercase">Learners</p>
                              <p className="text-sm font-black text-slate-900">{trainer.learners || 0}</p>
                            </div>
                          </div>

                          {trainer.canEditCourseContent && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              <Shield size={10} /> Content Editing Enabled
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              trainer.active
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-slate-100 text-slate-600 border-slate-200"
                            }`}
                          >
                            {trainer.active ? "Active" : "Inactive"}
                          </span>
                          <div className="flex items-center gap-1">
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => handleOpenView(trainer)}
                              className="cursor-pointer text-[11px]"
                            >
                              Details
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => handleOpenAssign(trainer)}
                              className="cursor-pointer text-[11px]"
                            >
                              Assignments
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => handleToggleContentPermission(trainer)}
                              className="cursor-pointer text-[11px]"
                            >
                              {trainer.canEditCourseContent ? "Revoke Edit" : "Allow Edit"}
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => setResetConfirmTarget(trainer)}
                              className="cursor-pointer text-[11px]"
                            >
                              {trainer.passwordSetupStatus === "NO_LOGIN" ? "Provision Login" : "Reset"}
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              title="Delete trainer"
                              aria-label={`Delete ${trainer.name}`}
                              onClick={() => setDeleteTarget(trainer)}
                              className="cursor-pointer text-[11px] text-rose-600 border-rose-200 hover:bg-rose-50"
                            >
                              <Trash2 size={12} />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="px-4 py-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, totalElements)} of {totalElements}{" "}
                    trainers
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={page === 0}
                      onClick={() => updateFilters({ page: Math.max(0, page - 1) })}
                      className="cursor-pointer"
                    >
                      Previous
                    </Button>
                    <span className="px-2 font-semibold text-slate-700">
                      Page {page + 1} of {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={page + 1 >= totalPages}
                      onClick={() => updateFilters({ page: page + 1 })}
                      className="cursor-pointer"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── Onboard New Trainer Modal ── */}
      <Dialog
        open={addOpen}
        onOpenChange={(open) => {
          if (!open) requestCloseAdd();
        }}
      >
        <DialogContent size="2xl" showCloseButton={!savingAdd} className="p-0 gap-0">
          <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 shrink-0 bg-white">
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle className="text-base font-bold text-slate-900">Onboard New Trainer</DialogTitle>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6C1D5F]/10 text-[#6C1D5F]">
                <Briefcase size={11} /> Role: Trainer (Auto-assigned)
              </span>
            </div>
            <DialogDescription className="text-xs text-slate-500 mt-1">
              Register a Trainer account. Their registered 10-digit mobile number becomes their initial login password.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateTrainer} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <DialogBody className="px-6 py-5 space-y-5 bg-white">
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200/80 text-xs text-amber-900 flex items-start gap-2.5">
                <ShieldCheck size={16} className="shrink-0 mt-0.5 text-amber-700" />
                <div>
                  <p className="font-bold">Initial Login Credential Rule</p>
                  <p className="text-amber-800/90 mt-0.5">
                    No password input needed. Initial password is automatically set to the normalized 10-digit mobile
                    number (excluding <span className="font-mono font-semibold">+91</span>) and must be changed on
                    first login. No email or SMS notifications are sent automatically.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1.5 min-w-0">
                  <label className="text-xs font-bold text-slate-700">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    required
                    value={addForm.name}
                    onChange={(e) => setAddForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Demo Trainer"
                    className="h-10 text-xs"
                  />
                </div>

                <div className="space-y-1.5 min-w-0">
                  <label className="text-xs font-bold text-slate-700">
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="email"
                    required
                    value={addForm.email}
                    onChange={(e) => setAddForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="trainer@example.com"
                    className="h-10 text-xs"
                  />
                </div>

                <div className="space-y-1.5 min-w-0">
                  <label className="text-xs font-bold text-slate-700">
                    Mobile Number <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    required
                    value={addForm.phoneNumber}
                    onChange={(e) => setAddForm((f) => ({ ...f, phoneNumber: e.target.value }))}
                    placeholder="+91 9876543210 or 9876543210"
                    className="h-10 text-xs font-mono"
                  />
                  <p className="text-[11px] text-slate-400">
                    10-digit Indian mobile number starting with 6–9 (normalized on save).
                  </p>
                </div>

                <div className="space-y-1.5 min-w-0">
                  <label className="text-xs font-bold text-slate-700">Specialization</label>
                  <Input
                    value={addForm.specialization}
                    onChange={(e) => setAddForm((f) => ({ ...f, specialization: e.target.value }))}
                    placeholder="e.g. Spring Boot, Cloud Architecture"
                    className="h-10 text-xs"
                  />
                </div>

                <div className="space-y-1.5 min-w-0">
                  <label className="text-xs font-bold text-slate-700">Department (Optional)</label>
                  <Input
                    value={addForm.dept}
                    onChange={(e) => setAddForm((f) => ({ ...f, dept: e.target.value }))}
                    placeholder="e.g. Engineering Academy"
                    className="h-10 text-xs"
                  />
                </div>
              </div>

              <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-white cursor-pointer hover:border-[#6C1D5F]/40 transition-colors">
                <Checkbox
                  checked={Boolean(addForm.canEditCourseContent)}
                  onCheckedChange={(checked) =>
                    setAddForm((f) => ({ ...f, canEditCourseContent: Boolean(checked) }))
                  }
                  className="mt-0.5"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Shield size={13} className="text-indigo-600" />
                    Allow course content editing
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                    Optional explicit permission. Grants ability to edit modules, submodules, and lesson content strictly within courses explicitly assigned to this trainer.
                  </p>
                </div>
              </label>

              <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-600 flex items-start gap-2.5">
                <Info size={15} className="text-[#6C1D5F] shrink-0 mt-0.5" />
                <div className="min-w-0 leading-relaxed">
                  <span className="font-bold text-slate-800">Independent creation:</span> Newly created trainers start with{" "}
                  <strong>0 assigned batches</strong> and <strong>0 assigned courses</strong>. Use{" "}
                  <strong>Manage Assignments</strong> after onboarding to bind specific courses per batch.
                </div>
              </div>
            </DialogBody>

            <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 shrink-0 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={requestCloseAdd}
                disabled={savingAdd}
                className="cursor-pointer h-9 px-4"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingAdd}
                className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white cursor-pointer h-9 px-5 font-bold"
              >
                {savingAdd ? "Creating Trainer..." : "Create Trainer Account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Edit Trainer Modal ── */}
      <Dialog
        open={Boolean(editTrainer)}
        onOpenChange={(open) => {
          if (!open) requestCloseEdit();
        }}
      >
        <DialogContent size="xl" showCloseButton={!savingEdit} className="p-0 gap-0">
          <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 shrink-0 bg-white">
            <DialogTitle className="text-base font-bold text-slate-900">Edit Trainer Details</DialogTitle>
            <DialogDescription className="text-xs text-slate-500 mt-1">
              Update trainer profile information. Changing mobile number never overwrites their current password.
            </DialogDescription>
          </DialogHeader>

          {editTrainer && (
            <form onSubmit={handleUpdateTrainer} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <DialogBody className="px-6 py-5 space-y-4 bg-white">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2 space-y-1.5 min-w-0">
                    <label className="text-xs font-bold text-slate-700">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <Input
                      required
                      value={editTrainer.name}
                      onChange={(e) => setEditTrainer((f) => ({ ...f, name: e.target.value }))}
                      className="h-10 text-xs"
                    />
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <label className="text-xs font-bold text-slate-700">
                      Email Address <span className="text-rose-500">*</span>
                    </label>
                    <Input
                      type="email"
                      required
                      value={editTrainer.email}
                      onChange={(e) => setEditTrainer((f) => ({ ...f, email: e.target.value }))}
                      className="h-10 text-xs"
                    />
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <label className="text-xs font-bold text-slate-700">
                      Mobile Number <span className="text-rose-500">*</span>
                    </label>
                    <Input
                      required
                      value={editTrainer.phoneNumber}
                      onChange={(e) => setEditTrainer((f) => ({ ...f, phoneNumber: e.target.value }))}
                      placeholder="10-digit Indian mobile"
                      className="h-10 text-xs font-mono"
                    />
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <label className="text-xs font-bold text-slate-700">Specialization</label>
                    <Input
                      value={editTrainer.specialization}
                      onChange={(e) => setEditTrainer((f) => ({ ...f, specialization: e.target.value }))}
                      placeholder="e.g. Cloud Architecture"
                      className="h-10 text-xs"
                    />
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <label className="text-xs font-bold text-slate-700">Department</label>
                    <Input
                      value={editTrainer.dept}
                      onChange={(e) => setEditTrainer((f) => ({ ...f, dept: e.target.value }))}
                      placeholder="e.g. Engineering"
                      className="h-10 text-xs"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1.5 min-w-0">
                    <label className="text-xs font-bold text-slate-700">Account Status</label>
                    <Select
                      value={editTrainer.status}
                      onValueChange={(val) => setEditTrainer((f) => ({ ...f, status: val }))}
                    >
                      <SelectTrigger className="h-10 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Active">Active</SelectItem>
                        <SelectItem value="Inactive">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer hover:border-[#6C1D5F]/40 transition-colors mt-4">
                  <Checkbox
                    checked={Boolean(editTrainer.canEditCourseContent)}
                    onCheckedChange={(checked) =>
                      setEditTrainer((f) => ({ ...f, canEditCourseContent: Boolean(checked) }))
                    }
                    className="mt-0.5"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Shield size={13} className="text-indigo-600" />
                      Allow editing modules, submodules &amp; content in assigned courses
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      Teaching a course never grants content modification access by itself. Top-level course creation and deletion remain Admin-only.
                    </p>
                  </div>
                </label>
              </DialogBody>

              <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 shrink-0 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={requestCloseEdit}
                  disabled={savingEdit}
                  className="cursor-pointer h-9 px-4"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingEdit}
                  className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white cursor-pointer h-9 px-5 font-bold"
                >
                  {savingEdit ? "Saving Changes..." : "Save Changes"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Manage Batch-Course Teaching Assignments Modal ── */}
      <ManageTrainerAssignmentsModal
        trainer={assignTarget}
        open={Boolean(assignTarget)}
        onOpenChange={(open) => {
          if (!open) setAssignTarget(null);
        }}
        onSaved={() => {
          loadTrainers();
          loadMetadata();
        }}
      />

      {/* ── View Trainer Profile & Audit Log Modal ── */}
      <Dialog open={Boolean(viewTrainer)} onOpenChange={(open) => !open && setViewTrainer(null)}>
        <DialogContent size="2xl" className="p-0 gap-0">
          <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 shrink-0 bg-white">
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle className="text-base font-bold text-slate-900">Trainer Profile Details</DialogTitle>
              {viewTrainer && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    viewTrainer.active
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-100 text-slate-600 border-slate-200"
                  }`}
                >
                  {viewTrainer.active ? "Active" : "Inactive"}
                </span>
              )}
            </div>
            <DialogDescription className="text-xs text-slate-500 mt-1">
              Review account readiness, assigned cohorts, linked courses, and password reset history.
            </DialogDescription>
          </DialogHeader>

          {viewTrainer && (
            <>
              <DialogBody className="px-6 py-5 space-y-5 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 [overflow-wrap:anywhere]">
                      {viewTrainer.name}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 [overflow-wrap:anywhere]">
                      ID: <span className="font-mono font-semibold text-slate-700">{viewTrainer.id}</span> · Role:{" "}
                      <span className="font-semibold text-[#6C1D5F]">Trainer</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                        viewTrainer.canEditCourseContent
                          ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                          : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                    >
                      {viewTrainer.canEditCourseContent ? "Content Editing Enabled" : "Content Read-Only"}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                        getPasswordSetupBadge(viewTrainer.passwordSetupStatus).cls
                      }`}
                    >
                      {getPasswordSetupBadge(viewTrainer.passwordSetupStatus).label}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3 rounded-xl border border-slate-200 min-w-0">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <Mail size={11} /> Email Address
                    </p>
                    <p className="font-semibold text-slate-800 mt-1 [overflow-wrap:anywhere]">{viewTrainer.email}</p>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 min-w-0">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <Phone size={11} /> Mobile Number
                    </p>
                    <p className="font-mono font-semibold text-slate-800 mt-1 [overflow-wrap:anywhere]">
                      {viewTrainer.phoneNumber || "Not set"}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 min-w-0">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Specialization</p>
                    <p className="font-semibold text-slate-800 mt-1 [overflow-wrap:anywhere]">
                      {viewTrainer.specialization || "Not specified"}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 min-w-0">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <Clock size={11} /> Registered On
                    </p>
                    <p className="font-semibold text-slate-800 mt-1">
                      {formatAccountDateTime(viewTrainer.registrationDate)}
                    </p>
                  </div>
                </div>

                {viewTrainer.passwordSetupStatus === "NO_LOGIN" && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold">Legacy Profile Missing Login Account</p>
                      <p className="text-rose-800 mt-0.5">
                        This trainer cannot sign in yet because no authentication account is linked to this profile.
                        Provision login to generate a secure one-time temporary password while preserving{" "}
                        <span className="font-mono font-semibold">{viewTrainer.id}</span> and assigned batches.
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="xs"
                      onClick={() => setResetConfirmTarget(viewTrainer)}
                      className="bg-rose-600 hover:bg-rose-700 text-white font-bold shrink-0 cursor-pointer"
                    >
                      <KeyRound size={12} className="mr-1" /> Provision Login
                    </Button>
                  </div>
                )}

                {viewTrainer.mustChangePassword && viewTrainer.tempPasswordExpiresAt && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    Temporary password window expires:{" "}
                    <strong>{formatAccountDateTime(viewTrainer.tempPasswordExpiresAt)}</strong>
                  </div>
                )}

                <div className="border border-slate-200 rounded-xl p-4 space-y-3 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-800">
                      Batch &amp; Course Teaching Assignments ({viewTrainer.assignmentsCount ?? 0} pairs across{" "}
                      {(viewTrainer.assignmentGroups || viewTrainer.batches || []).length} batch
                      {(viewTrainer.assignmentGroups || viewTrainer.batches || []).length === 1 ? "" : "es"})
                    </p>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => handleOpenAssign(viewTrainer)}
                      className="cursor-pointer h-7 text-[11px]"
                    >
                      <Layers size={12} className="mr-1" /> Manage Assignments
                    </Button>
                  </div>

                  {(viewTrainer.assignmentGroups || []).length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No batch-course teaching assignments yet. Assign courses per batch to grant scoped learner and assessment access.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {viewTrainer.assignmentGroups.map((group) => (
                        <div
                          key={group.batchId}
                          className="rounded-lg bg-slate-50/70 border border-slate-200 p-3 space-y-2 min-w-0"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-slate-800 [overflow-wrap:anywhere]">
                              {group.batchName}
                            </p>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 shrink-0">
                              {group.batchStatus || "Upcoming"}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {(group.courses || []).map((course) => (
                              <span
                                key={course.courseId}
                                className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#6C1D5F]/10 text-[#6C1D5F] [overflow-wrap:anywhere]"
                              >
                                {course.courseTitle}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <p className="text-xs font-bold text-slate-800">Password Reset Audit Log</p>
                  {loadingAudits ? (
                    <p className="text-xs text-slate-400">Loading audit history...</p>
                  ) : audits.length === 0 ? (
                    <p className="text-xs text-slate-400">No administrative password resets recorded.</p>
                  ) : (
                    <div className="space-y-2">
                      {audits.map((audit) => (
                        <div key={audit.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-800 [overflow-wrap:anywhere]">{audit.action}</span>
                            <span className="text-[11px] text-slate-400">
                              {formatAccountDateTime(audit.createdAt)}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1 [overflow-wrap:anywhere]">
                            By {audit.performedByEmail} · {audit.notes}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </DialogBody>

              <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 shrink-0 flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenEdit(viewTrainer)}
                  className="cursor-pointer h-9 text-xs"
                >
                  <Edit2 size={13} className="mr-1.5" /> Edit
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenAssign(viewTrainer)}
                  className="cursor-pointer h-9 text-xs"
                >
                  <Layers size={13} className="mr-1.5" /> Manage Assignments
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setResetConfirmTarget(viewTrainer)}
                  className="cursor-pointer h-9 text-xs text-amber-700 border-amber-200 hover:bg-amber-50"
                >
                  <KeyRound size={13} className="mr-1.5" /> Reset Password
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStatusTarget(viewTrainer)}
                  className="cursor-pointer h-9 text-xs"
                >
                  <Power size={13} className="mr-1.5" /> {viewTrainer.active ? "Deactivate" : "Activate"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDeleteTarget(viewTrainer)}
                  className="cursor-pointer h-9 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
                >
                  <Trash2 size={13} className="mr-1.5" /> Delete
                </Button>
                <Button
                  type="button"
                  onClick={() => setViewTrainer(null)}
                  className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white cursor-pointer h-9 px-4 text-xs font-bold"
                >
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Confirm Password Reset / Provision Login Modal ── */}
      <Dialog
        open={Boolean(resetConfirmTarget)}
        onOpenChange={(open) => !open && !resettingPwd && setResetConfirmTarget(null)}
      >
        <DialogContent size="md" showCloseButton={!resettingPwd} className="p-0 gap-0">
          <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 shrink-0 bg-white">
            <DialogTitle className="text-base font-bold text-slate-900">
              {resetConfirmTarget?.passwordSetupStatus === "NO_LOGIN"
                ? "Provision Login & Temporary Password?"
                : "Reset Trainer Password?"}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 mt-1 [overflow-wrap:anywhere]">
              Generate a one-time temporary password for {resetConfirmTarget?.name} ({resetConfirmTarget?.email}).
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="px-6 py-5 text-xs text-slate-600 space-y-2 bg-white">
            <p>
              {resetConfirmTarget?.passwordSetupStatus === "NO_LOGIN"
                ? "This will provision a Trainer login account linked cleanly to their existing trainer profile and batches, then issue a one-time temporary password (valid for 48 hours) requiring a password update at first login."
                : "All active trainer sessions will be invalidated immediately, and the trainer will be forced to set a new permanent password at their next login."}
            </p>
          </DialogBody>

          <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 shrink-0 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setResetConfirmTarget(null)}
              disabled={resettingPwd}
              className="cursor-pointer h-9"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={resettingPwd}
              onClick={handleConfirmResetPassword}
              className="bg-amber-600 hover:bg-amber-700 text-white cursor-pointer h-9 font-bold"
            >
              {resettingPwd
                ? "Generating..."
                : resetConfirmTarget?.passwordSetupStatus === "NO_LOGIN"
                  ? "Provision Login & Temp Password"
                  : "Generate Temporary Password"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Temporary Password Generated Result Modal ── */}
      <Dialog open={Boolean(resetResult)} onOpenChange={(open) => !open && setResetResult(null)}>
        <DialogContent size="md" className="p-0 gap-0">
          <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 shrink-0 bg-white">
            <DialogTitle className="text-base font-bold text-slate-900">Temporary Password Generated</DialogTitle>
            <DialogDescription className="text-xs text-slate-500 mt-1">
              Share this password directly with the trainer. It will not be shown again once dismissed.
            </DialogDescription>
          </DialogHeader>

          {resetResult && (
            <DialogBody className="px-6 py-5 space-y-4 bg-white">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Login Email</p>
                <p className="text-xs font-semibold text-slate-900 [overflow-wrap:anywhere]">{resetResult.email}</p>
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider pt-2">
                  One-Time Temporary Password
                </p>
                <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
                  <code className="text-sm font-mono font-bold text-[#6C1D5F] [overflow-wrap:anywhere]">
                    {resetResult.temporaryPassword}
                  </code>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={handleCopyPassword}
                    className="cursor-pointer shrink-0"
                  >
                    {copiedPwd ? <Check size={13} className="mr-1 text-emerald-600" /> : <Copy size={13} className="mr-1" />}
                    {copiedPwd ? "Copied" : "Copy"}
                  </Button>
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Expires at: <strong>{formatAccountDateTime(resetResult.expiresAt)}</strong>
              </p>
            </DialogBody>
          )}

          <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 shrink-0">
            <Button
              type="button"
              onClick={() => setResetResult(null)}
              className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white cursor-pointer h-9 px-5 font-bold"
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Confirm Activate / Deactivate Modal ── */}
      <Dialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => !open && !updatingStatus && setStatusTarget(null)}
      >
        <DialogContent size="md" showCloseButton={!updatingStatus} className="p-0 gap-0">
          <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 shrink-0 bg-white">
            <DialogTitle className="text-base font-bold text-slate-900">
              {statusTarget?.active ? "Deactivate Trainer Account?" : "Activate Trainer Account?"}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 mt-1 [overflow-wrap:anywhere]">
              {statusTarget?.name} ({statusTarget?.email})
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="px-6 py-5 text-xs text-slate-600 bg-white">
            {statusTarget?.active
              ? "Deactivating this trainer blocks login and revokes any active sessions immediately. Assigned batches remain intact."
              : "Reactivating this trainer restores login access without resetting their existing password setup state."}
          </DialogBody>

          <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 shrink-0 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStatusTarget(null)}
              disabled={updatingStatus}
              className="cursor-pointer h-9"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={updatingStatus}
              onClick={handleConfirmStatusToggle}
              className={`cursor-pointer h-9 font-bold text-white ${
                statusTarget?.active ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              {updatingStatus
                ? "Updating..."
                : statusTarget?.active
                  ? "Deactivate Account"
                  : "Activate Account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DeleteDialog
        show={Boolean(deleteTarget)}
        title="Delete Trainer Account?"
        message="This permanently removes the trainer's profile and login credentials, and unassigns them from any cohorts (batches, courses, and learners remain intact). This action cannot be undone."
        itemName={
          deleteTarget
            ? `${deleteTarget.name} (${deleteTarget.email})${
                (deleteTarget.assignmentsCount ?? deleteTarget.batches?.length)
                  ? ` · ${deleteTarget.assignmentsCount ?? deleteTarget.batches?.length} active teaching assignment${
                      (deleteTarget.assignmentsCount ?? deleteTarget.batches?.length) === 1 ? "" : "s"
                    } will be removed`
                  : ""
              }`
            : ""
        }
        deleting={deletingTrainer}
        onCancel={() => {
          if (!deletingTrainer) setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDeleteTrainer}
      />

      <UnsavedChangesDialog
        open={Boolean(discardTarget)}
        onKeepEditing={() => setDiscardTarget(null)}
        onDiscard={handleConfirmDiscard}
      />

      <ManageBatchTrainersModal
        batch={resolveBatchModalTarget}
        open={Boolean(resolveBatchModalTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setResolveBatchModalTarget(null);
        }}
        onSaved={() => {
          loadTrainers();
          loadMetadata();
        }}
      />
    </AppLayout>
  );
}
