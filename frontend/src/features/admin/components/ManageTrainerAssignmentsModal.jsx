import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, CheckCircle2, Info, Layers, Search, Users, X } from "lucide-react";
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
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Checkbox } from "@/shared/components/ui/checkbox";
import UnsavedChangesDialog from "@/shared/components/form/UnsavedChangesDialog";
import trainerService from "@/features/trainer/services/trainerService";
import { getApiErrorMessage } from "@/shared/utils/apiError";
import { formatAccountDateTime } from "@/shared/utils/accountUtils";
import { publishDataSync } from "@/shared/utils/dataSync";

function buildSelectionMap(batches = []) {
  const map = {};
  for (const batch of batches) {
    const selected = (batch.courses || [])
      .filter((c) => c.assignedToTargetTrainer)
      .map((c) => c.courseId);
    map[batch.batchId] = selected;
  }
  return map;
}

export default function ManageTrainerAssignmentsModal({
  trainer,
  open,
  onOpenChange,
  onSaved,
}) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [workspace, setWorkspace] = useState(null);
  const [initialMap, setInitialMap] = useState({});
  const [selectionMap, setSelectionMap] = useState({});
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [batchQuery, setBatchQuery] = useState("");
  const [courseQuery, setCourseQuery] = useState("");
  const [unsavedOpen, setUnsavedOpen] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!trainer?.id) return;
    setLoading(true);
    try {
      const res = await trainerService.getTrainerAssignments(trainer.id);
      const data = res?.data || null;
      const batches = data?.batches || [];
      const mapped = buildSelectionMap(batches);
      setWorkspace(data);
      setInitialMap(mapped);
      setSelectionMap(mapped);
      const defaultBatch =
        batches.find((b) => (b.assignedCourseCount || 0) > 0) || batches[0] || null;
      setSelectedBatchId(defaultBatch ? defaultBatch.batchId : "");
      setBatchQuery("");
      setCourseQuery("");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to load trainer assignments"));
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  }, [trainer?.id, onOpenChange]);

  useEffect(() => {
    if (open && trainer?.id) {
      loadWorkspace();
    } else if (!open) {
      setWorkspace(null);
      setInitialMap({});
      setSelectionMap({});
      setSelectedBatchId("");
      setUnsavedOpen(false);
    }
  }, [open, trainer?.id, loadWorkspace]);

  const batches = useMemo(() => workspace?.batches || [], [workspace]);

  const filteredBatches = useMemo(() => {
    const q = batchQuery.trim().toLowerCase();
    if (!q) return batches;
    return batches.filter(
      (b) =>
        b.batchName?.toLowerCase().includes(q) ||
        b.batchId?.toLowerCase().includes(q) ||
        (b.courses || []).some((c) => c.courseTitle?.toLowerCase().includes(q))
    );
  }, [batches, batchQuery]);

  const activeBatch = useMemo(
    () => batches.find((b) => b.batchId === selectedBatchId) || filteredBatches[0] || null,
    [batches, filteredBatches, selectedBatchId]
  );

  const activeBatchCourses = useMemo(() => activeBatch?.courses || [], [activeBatch]);

  const filteredCourses = useMemo(() => {
    const q = courseQuery.trim().toLowerCase();
    if (!q) return activeBatchCourses;
    return activeBatchCourses.filter((c) => c.courseTitle?.toLowerCase().includes(q));
  }, [activeBatchCourses, courseQuery]);

  const summary = useMemo(() => {
    let assignedBatches = 0;
    let totalAssignments = 0;
    const uniqueCourses = new Set();
    const additions = [];
    const removals = [];

    for (const batch of batches) {
      const prevSet = new Set(initialMap[batch.batchId] || []);
      const nextList = selectionMap[batch.batchId] || [];
      const nextSet = new Set(nextList);

      if (nextSet.size > 0) {
        assignedBatches++;
      }
      totalAssignments += nextSet.size;

      for (const course of batch.courses || []) {
        if (nextSet.has(course.courseId)) {
          uniqueCourses.add(course.courseId);
        }
        if (!prevSet.has(course.courseId) && nextSet.has(course.courseId)) {
          additions.push(`${batch.batchName}: ${course.courseTitle}`);
        } else if (prevSet.has(course.courseId) && !nextSet.has(course.courseId)) {
          removals.push(`${batch.batchName}: ${course.courseTitle}`);
        }
      }
    }

    return {
      assignedBatches,
      uniqueCourses: uniqueCourses.size,
      totalAssignments,
      additions,
      removals,
      isDirty: additions.length > 0 || removals.length > 0,
    };
  }, [batches, initialMap, selectionMap]);

  const toggleCourse = (batchId, courseId) => {
    setSelectionMap((prev) => {
      const current = prev[batchId] || [];
      const exists = current.includes(courseId);
      return {
        ...prev,
        [batchId]: exists ? current.filter((id) => id !== courseId) : [...current, courseId],
      };
    });
  };

  const selectAllVisibleInBatch = (batchId, coursesToSelect) => {
    setSelectionMap((prev) => {
      const merged = new Set(prev[batchId] || []);
      coursesToSelect.forEach((c) => {
        const ownedByOther = (c.assignedTrainers || []).some((t) => t.trainerId !== trainer?.id);
        if (!ownedByOther) {
          merged.add(c.courseId);
        }
      });
      return { ...prev, [batchId]: Array.from(merged) };
    });
  };

  const clearBatchSelection = (batchId) => {
    setSelectionMap((prev) => ({ ...prev, [batchId]: [] }));
  };

  const attemptClose = () => {
    if (saving) return;
    if (summary.isDirty) {
      setUnsavedOpen(true);
    } else {
      onOpenChange(false);
    }
  };

  const handleSave = async () => {
    if (!trainer?.id || !summary.isDirty) {
      onOpenChange(false);
      return;
    }
    setSaving(true);
    try {
      const payloadBatches = batches
        .map((b) => ({
          batchId: b.batchId,
          courseIds: selectionMap[b.batchId] || [],
        }))
        .filter((entry) => entry.courseIds.length > 0);

      await trainerService.replaceTrainerAssignments(trainer.id, payloadBatches);
      toast.success(`Teaching assignments updated for ${trainer.name}`);
      publishDataSync("trainers");
      publishDataSync("batches");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update teaching assignments"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) attemptClose();
        }}
      >
        <DialogContent
          size="3xl"
          className="p-0 gap-0"
          onEscapeKeyDown={(e) => {
            if (summary.isDirty) {
              e.preventDefault();
              setUnsavedOpen(true);
            }
          }}
          onPointerDownOutside={(e) => {
            if (summary.isDirty || unsavedOpen) {
              e.preventDefault();
              if (summary.isDirty && !unsavedOpen) setUnsavedOpen(true);
            }
          }}
        >
          <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 shrink-0 bg-white">
            <DialogTitle className="text-base font-bold text-slate-900">
              Manage Teaching Assignments
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 mt-1 [overflow-wrap:anywhere]">
              Assign specific courses per batch for{" "}
              <strong className="text-slate-800">{trainer?.name}</strong> ({trainer?.email}).
              Assigning a course in one batch never auto-assigns other courses in that batch.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="px-6 py-5 space-y-4 bg-white">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 min-w-0">
                <p className="text-[10px] font-bold uppercase text-slate-400">Assigned Batches</p>
                <p className="text-lg font-black text-slate-900 mt-0.5">{summary.assignedBatches}</p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 min-w-0">
                <p className="text-[10px] font-bold uppercase text-slate-400">Unique Courses</p>
                <p className="text-lg font-black text-[#6C1D5F] mt-0.5">{summary.uniqueCourses}</p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 min-w-0">
                <p className="text-[10px] font-bold uppercase text-slate-400">Active Batch-Course Pairs</p>
                <p className="text-lg font-black text-emerald-700 mt-0.5">{summary.totalAssignments}</p>
              </div>
            </div>

            {loading ? (
              <div className="py-14 text-center text-xs font-semibold text-slate-400">
                Loading batches and course assignments...
              </div>
            ) : batches.length === 0 ? (
              <div className="py-10 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                <Layers size={28} className="mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-bold text-slate-700">No batches available</p>
                <p className="text-xs text-slate-400 mt-1">
                  Create a batch cohort with attached courses first, then assign courses to this trainer.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0">
                {/* Left: Batch Selector */}
                <div className="lg:col-span-5 border border-slate-200 rounded-xl p-3 bg-slate-50/40 flex flex-col gap-3 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Layers size={14} className="text-[#6C1D5F]" /> Step 1: Select Batch
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {batches.length} {batches.length === 1 ? "batch" : "batches"}
                    </span>
                  </div>

                  <div className="relative">
                    <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <Input
                      value={batchQuery}
                      onChange={(e) => setBatchQuery(e.target.value)}
                      placeholder="Search batches by name or ID..."
                      className="h-9 pl-8 pr-8 text-xs bg-white"
                    />
                    {batchQuery && (
                      <button
                        type="button"
                        onClick={() => setBatchQuery("")}
                        aria-label="Clear batch search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5 max-h-72 overflow-y-auto custom-scrollbar pr-1">
                    {filteredBatches.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-6">No matching batches found.</p>
                    ) : (
                      filteredBatches.map((batch) => {
                        const isSelected = activeBatch?.batchId === batch.batchId;
                        const currentCount = (selectionMap[batch.batchId] || []).length;
                        const totalCourses = (batch.courses || []).length;
                        return (
                          <button
                            key={batch.batchId}
                            type="button"
                            onClick={() => {
                              setSelectedBatchId(batch.batchId);
                              setCourseQuery("");
                            }}
                            className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer min-w-0 ${
                              isSelected
                                ? "bg-white border-[#6C1D5F] shadow-xs ring-1 ring-[#6C1D5F]/20"
                                : "bg-white/70 border-slate-200 hover:border-slate-300 hover:bg-white"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 min-w-0">
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 [overflow-wrap:anywhere]">
                                  {batch.batchName}
                                </p>
                                <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                                  {batch.batchId} · {batch.batchStatus || "Active"} · {batch.enrolledCount || 0} learners
                                </p>
                              </div>
                              <span
                                className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  currentCount > 0
                                    ? "bg-[#6C1D5F]/10 text-[#6C1D5F]"
                                    : "bg-slate-100 text-slate-500"
                                }`}
                              >
                                {currentCount}/{totalCourses}
                              </span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Right: Course Selection inside Selected Batch */}
                <div className="lg:col-span-7 border border-slate-200 rounded-xl p-3.5 bg-white flex flex-col gap-3 min-w-0">
                  {activeBatch ? (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 [overflow-wrap:anywhere]">
                            <BookOpen size={14} className="text-[#6C1D5F] shrink-0" />
                            Step 2: Select Courses in {activeBatch.batchName}
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Only checked courses in this batch will be accessible to {trainer?.name}.
                          </p>
                        </div>
                        {filteredCourses.length > 0 && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => selectAllVisibleInBatch(activeBatch.batchId, filteredCourses)}
                              className="h-7 px-2 text-[11px] cursor-pointer"
                            >
                              Select all
                            </Button>
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => clearBatchSelection(activeBatch.batchId)}
                              className="h-7 px-2 text-[11px] cursor-pointer text-slate-500"
                            >
                              Clear batch
                            </Button>
                          </div>
                        )}
                      </div>

                      <div className="relative">
                        <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        <Input
                          value={courseQuery}
                          onChange={(e) => setCourseQuery(e.target.value)}
                          placeholder="Filter courses in this batch..."
                          className="h-9 pl-8 pr-8 text-xs"
                        />
                        {courseQuery && (
                          <button
                            type="button"
                            onClick={() => setCourseQuery("")}
                            aria-label="Clear course filter"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>

                      <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar pr-1">
                        {activeBatchCourses.length === 0 ? (
                          <p className="text-xs text-slate-400 text-center py-8 italic">
                            This batch currently has no courses attached. Add courses in Batch Management first.
                          </p>
                        ) : filteredCourses.length === 0 ? (
                          <p className="text-xs text-slate-400 text-center py-6">No matching courses in this batch.</p>
                        ) : (
                          filteredCourses.map((course) => {
                            const selectedIds = selectionMap[activeBatch.batchId] || [];
                            const checked = selectedIds.includes(course.courseId);
                            const otherTrainers = (course.assignedTrainers || []).filter(
                              (t) => t.trainerId !== trainer?.id
                            );
                            const blockedByOtherTrainer = !checked && otherTrainers.length > 0;
                            return (
                              <label
                                key={course.courseId}
                                className={`flex items-start gap-3 p-3 rounded-xl border transition-all min-w-0 ${
                                  blockedByOtherTrainer
                                    ? "bg-slate-50/70 border-slate-200 opacity-75 cursor-not-allowed"
                                    : checked
                                    ? "bg-[#6C1D5F]/5 border-[#6C1D5F]/40 cursor-pointer"
                                    : "bg-slate-50/50 border-slate-200 hover:bg-slate-50 cursor-pointer"
                                }`}
                              >
                                <Checkbox
                                  checked={checked}
                                  disabled={blockedByOtherTrainer}
                                  onCheckedChange={() => {
                                    if (!blockedByOtherTrainer) {
                                      toggleCourse(activeBatch.batchId, course.courseId);
                                    }
                                  }}
                                  className="mt-0.5 shrink-0"
                                />
                                <div className="flex-1 min-w-0 space-y-1.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-slate-900 [overflow-wrap:anywhere]">
                                      {course.courseTitle}
                                    </span>
                                    {checked && otherTrainers.length > 0 ? (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                                        Conflict (uncheck or reassign in batch)
                                      </span>
                                    ) : checked ? (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0 inline-flex items-center gap-1">
                                        <CheckCircle2 size={10} /> Assigned
                                      </span>
                                    ) : null}
                                  </div>

                                  {otherTrainers.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-500">
                                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                                        <Users size={10} /> Assigned to:
                                      </span>
                                      {otherTrainers.map((ot) => (
                                        <span
                                          key={ot.trainerId}
                                          className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold [overflow-wrap:anywhere]"
                                        >
                                          {ot.name}
                                        </span>
                                      ))}
                                      {blockedByOtherTrainer && (
                                        <span className="text-[10px] text-slate-400">
                                          (Reassign via Manage Trainers in Batch Management)
                                        </span>
                                      )}
                                    </div>
                                  )}

                                  {course.assignedToTargetTrainer && course.assignedAt && (
                                    <p className="text-[10px] text-slate-400">
                                      Assigned {formatAccountDateTime(course.assignedAt)}
                                      {course.assignedBy ? ` by ${course.assignedBy}` : ""}
                                    </p>
                                  )}
                                </div>
                              </label>
                            );
                          })
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="py-10 text-center text-xs text-slate-400">
                      Select a batch on the left to manage its course assignments.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Live Delta Summary */}
            {!loading && batches.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1.5">
                <p className="font-bold text-slate-700 flex items-center gap-1.5">
                  <Info size={13} className="text-[#6C1D5F]" />
                  {summary.isDirty
                    ? `Pending Changes (${summary.additions.length} adding, ${summary.removals.length} removing)`
                    : "No unsaved changes"}
                </p>
                {summary.isDirty && (
                  <div className="flex flex-wrap gap-1.5">
                    {summary.additions.map((label) => (
                      <span
                        key={`add-${label}`}
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 [overflow-wrap:anywhere]"
                      >
                        + {label}
                      </span>
                    ))}
                    {summary.removals.map((label) => (
                      <span
                        key={`rem-${label}`}
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 [overflow-wrap:anywhere]"
                      >
                        - {label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </DialogBody>

          <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 shrink-0 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={attemptClose}
              className="h-9 px-4 text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={loading || saving || !summary.isDirty}
              onClick={handleSave}
              className="h-9 px-5 bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Teaching Assignments"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UnsavedChangesDialog
        open={unsavedOpen}
        onOpenChange={setUnsavedOpen}
        onConfirmLeave={() => {
          setUnsavedOpen(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}
