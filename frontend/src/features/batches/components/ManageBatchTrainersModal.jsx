import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, BookOpen, CheckCircle2, Info, Search, Users, X } from "lucide-react";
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
import batchService from "@/features/batches/services/batchService";
import trainerService from "@/features/trainer/services/trainerService";
import { getApiErrorMessage } from "@/shared/utils/apiError";
import { publishDataSync } from "@/shared/utils/dataSync";

function buildCourseTrainerMap(courses = []) {
  const map = {};
  for (const c of courses) {
    map[c.courseId] = (c.trainers || []).map((t) => t.trainerId);
  }
  return map;
}

export default function ManageBatchTrainersModal({
  batch,
  open,
  onOpenChange,
  onSaved,
}) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [workspace, setWorkspace] = useState(null);
  const [allTrainers, setAllTrainers] = useState([]);
  const [initialMap, setInitialMap] = useState({});
  const [selectionMap, setSelectionMap] = useState({});
  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const [courseQuery, setCourseQuery] = useState("");
  const [trainerQuery, setTrainerQuery] = useState("");
  const [unsavedOpen, setUnsavedOpen] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!batch?.id) return;
    setLoading(true);
    try {
      const [ws, trRes] = await Promise.all([
        batchService.getBatchTrainerAssignments(batch.id),
        trainerService.getTrainers({ all: true, sortBy: "name", sortDir: "asc" }),
      ]);
      const courses = ws?.courses || [];
      const mapped = buildCourseTrainerMap(courses);
      setWorkspace(ws);
      setAllTrainers((trRes?.data || []).filter((t) => t.active !== false));
      setInitialMap(mapped);
      setSelectionMap(mapped);
      setSelectedCourseId(courses[0]?.courseId ?? null);
      setCourseQuery("");
      setTrainerQuery("");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to load batch course trainer assignments"));
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  }, [batch?.id, onOpenChange]);

  useEffect(() => {
    if (open && batch?.id) {
      loadWorkspace();
    } else if (!open) {
      setWorkspace(null);
      setAllTrainers([]);
      setInitialMap({});
      setSelectionMap({});
      setSelectedCourseId(null);
      setUnsavedOpen(false);
    }
  }, [open, batch?.id, loadWorkspace]);

  const batchCourses = useMemo(() => workspace?.courses || [], [workspace]);

  const filteredCourses = useMemo(() => {
    const q = courseQuery.trim().toLowerCase();
    if (!q) return batchCourses;
    return batchCourses.filter((c) => c.courseTitle?.toLowerCase().includes(q));
  }, [batchCourses, courseQuery]);

  const activeCourse = useMemo(
    () => batchCourses.find((c) => c.courseId === selectedCourseId) || filteredCourses[0] || null,
    [batchCourses, filteredCourses, selectedCourseId]
  );

  const filteredTrainers = useMemo(() => {
    const q = trainerQuery.trim().toLowerCase();
    if (!q) return allTrainers;
    return allTrainers.filter(
      (t) =>
        t.name?.toLowerCase().includes(q) ||
        t.email?.toLowerCase().includes(q) ||
        t.specialization?.toLowerCase().includes(q) ||
        t.id?.toLowerCase().includes(q)
    );
  }, [allTrainers, trainerQuery]);

  const trainerNameById = useMemo(() => {
    const map = new Map();
    allTrainers.forEach((t) => map.set(t.id, t.name));
    batchCourses.forEach((c) => (c.trainers || []).forEach((t) => map.set(t.trainerId, t.name)));
    return map;
  }, [allTrainers, batchCourses]);

  const diffSummary = useMemo(() => {
    const modifiedCourses = [];
    const additions = [];
    const removals = [];
    let unassignedCount = 0;

    for (const c of batchCourses) {
      const prev = new Set(initialMap[c.courseId] || []);
      const next = new Set(selectionMap[c.courseId] || []);
      if (next.size === 0) {
        unassignedCount++;
      }
      let changed = prev.size !== next.size;
      if (!changed) {
        for (const id of next) {
          if (!prev.has(id)) {
            changed = true;
            break;
          }
        }
      }
      if (changed) {
        modifiedCourses.push({ courseId: c.courseId, trainerIds: Array.from(next) });
      }
      for (const tid of next) {
        if (!prev.has(tid)) {
          additions.push(`${c.courseTitle}: ${trainerNameById.get(tid) || tid}`);
        }
      }
      for (const tid of prev) {
        if (!next.has(tid)) {
          removals.push(`${c.courseTitle}: ${trainerNameById.get(tid) || tid}`);
        }
      }
    }

    return {
      modifiedCourses,
      additions,
      removals,
      unassignedCount,
      isDirty: modifiedCourses.length > 0,
    };
  }, [batchCourses, initialMap, selectionMap, trainerNameById]);

  const toggleTrainer = (courseId, trainerId) => {
    setSelectionMap((prev) => {
      const current = prev[courseId] || [];
      const exists = current.includes(trainerId);
      // Enforce single trainer per (batchId, courseId): selecting a trainer replaces any prior or conflicting selection.
      return {
        ...prev,
        [courseId]: exists && current.length === 1 ? [] : [trainerId],
      };
    });
  };

  const attemptClose = () => {
    if (saving) return;
    if (diffSummary.isDirty) {
      setUnsavedOpen(true);
    } else {
      onOpenChange(false);
    }
  };

  const handleSave = async () => {
    if (!batch?.id || !diffSummary.isDirty) {
      onOpenChange(false);
      return;
    }
    setSaving(true);
    try {
      for (const mod of diffSummary.modifiedCourses) {
        await batchService.assignTrainersToBatchCourse(batch.id, mod.courseId, mod.trainerIds);
      }
      toast.success(`Updated course trainer assignments for ${workspace?.batchName || batch.name}`);
      publishDataSync("batches");
      publishDataSync("trainers");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update batch course trainers"));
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
            if (diffSummary.isDirty) {
              e.preventDefault();
              setUnsavedOpen(true);
            }
          }}
          onPointerDownOutside={(e) => {
            if (diffSummary.isDirty || unsavedOpen) {
              e.preventDefault();
              if (diffSummary.isDirty && !unsavedOpen) setUnsavedOpen(true);
            }
          }}
        >
          <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 shrink-0 bg-white">
            <DialogTitle className="text-base font-bold text-slate-900">
              Manage Course Trainers — {workspace?.batchName || batch?.name}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 mt-1 [overflow-wrap:anywhere]">
              Assign one or more co-trainers explicitly per course in batch{" "}
              <span className="font-mono font-semibold text-slate-700">{batch?.id}</span>.
              Courses with no trainer remain unassigned.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="px-6 py-5 space-y-4 bg-white">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 min-w-0">
                <p className="text-[10px] font-bold uppercase text-slate-400">Batch Courses</p>
                <p className="text-lg font-black text-slate-900 mt-0.5">{batchCourses.length}</p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 min-w-0">
                <p className="text-[10px] font-bold uppercase text-slate-400">Courses With Trainers</p>
                <p className="text-lg font-black text-emerald-700 mt-0.5">
                  {Math.max(0, batchCourses.length - diffSummary.unassignedCount)}
                </p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 min-w-0">
                <p className="text-[10px] font-bold uppercase text-slate-400">Unassigned Courses</p>
                <p className={`text-lg font-black mt-0.5 ${diffSummary.unassignedCount > 0 ? "text-amber-600" : "text-slate-600"}`}>
                  {diffSummary.unassignedCount}
                </p>
              </div>
            </div>

            {loading ? (
              <div className="py-14 text-center text-xs font-semibold text-slate-400">
                Loading batch courses and trainer roster...
              </div>
            ) : batchCourses.length === 0 ? (
              <div className="py-10 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                <BookOpen size={28} className="mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-bold text-slate-700">No courses attached to this batch</p>
                <p className="text-xs text-slate-400 mt-1">
                  Edit the batch to attach courses before assigning trainers.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0">
                {/* Left: Batch Courses */}
                <div className="lg:col-span-5 border border-slate-200 rounded-xl p-3 bg-slate-50/40 flex flex-col gap-3 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <BookOpen size={14} className="text-[#6C1D5F]" /> Select Course
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {batchCourses.length} total
                    </span>
                  </div>

                  <div className="relative">
                    <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <Input
                      value={courseQuery}
                      onChange={(e) => setCourseQuery(e.target.value)}
                      placeholder="Filter courses..."
                      className="h-9 pl-8 pr-8 text-xs bg-white"
                    />
                    {courseQuery && (
                      <button
                        type="button"
                        onClick={() => setCourseQuery("")}
                        aria-label="Clear course search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5 max-h-72 overflow-y-auto custom-scrollbar pr-1">
                    {filteredCourses.map((course) => {
                      const isSelected = activeCourse?.courseId === course.courseId;
                      const assignedCount = (selectionMap[course.courseId] || []).length;
                      return (
                        <button
                          key={course.courseId}
                          type="button"
                          onClick={() => setSelectedCourseId(course.courseId)}
                          className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer min-w-0 ${
                            isSelected
                              ? "bg-white border-[#6C1D5F] shadow-xs ring-1 ring-[#6C1D5F]/20"
                              : "bg-white/70 border-slate-200 hover:border-slate-300 hover:bg-white"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 min-w-0">
                            <span className="text-xs font-bold text-slate-900 [overflow-wrap:anywhere]">
                              {course.courseTitle}
                            </span>
                            {assignedCount === 0 ? (
                              <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 inline-flex items-center gap-1">
                                <AlertTriangle size={10} /> Unassigned
                              </span>
                            ) : assignedCount > 1 ? (
                              <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center gap-1">
                                <AlertTriangle size={10} /> {assignedCount} trainers (Conflict)
                              </span>
                            ) : (
                              <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                1 trainer
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Active Trainers Picker */}
                <div className="lg:col-span-7 border border-slate-200 rounded-xl p-3.5 bg-white flex flex-col gap-3 min-w-0">
                  {activeCourse ? (
                    <>
                      <div className="border-b border-slate-100 pb-2.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 [overflow-wrap:anywhere]">
                            <Users size={14} className="text-[#6C1D5F] shrink-0" />
                            Trainer for {activeCourse.courseTitle}
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Select one trainer for this batch-course combination. A student can have only one trainer per course.
                          </p>
                        </div>
                        {(selectionMap[activeCourse.courseId] || []).length > 0 && (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => setSelectionMap((prev) => ({ ...prev, [activeCourse.courseId]: [] }))}
                            className="h-7 px-2 text-[11px] text-slate-600 cursor-pointer shrink-0"
                          >
                            Unassign
                          </Button>
                        )}
                      </div>

                      {(selectionMap[activeCourse.courseId] || []).length > 1 && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800 flex items-start gap-2">
                          <AlertTriangle size={14} className="shrink-0 mt-0.5 text-rose-600" />
                          <span>
                            Legacy conflict detected: {(selectionMap[activeCourse.courseId] || []).length} trainers are currently active on this course. Click a single trainer below and save to resolve.
                          </span>
                        </div>
                      )}

                      <div className="relative">
                        <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        <Input
                          value={trainerQuery}
                          onChange={(e) => setTrainerQuery(e.target.value)}
                          placeholder="Search active trainers by name, email, or specialization..."
                          className="h-9 pl-8 pr-8 text-xs"
                        />
                        {trainerQuery && (
                          <button
                            type="button"
                            onClick={() => setTrainerQuery("")}
                            aria-label="Clear trainer search"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>

                      <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar pr-1">
                        {filteredTrainers.length === 0 ? (
                          <p className="text-xs text-slate-400 text-center py-6">
                            No active trainers match your search.
                          </p>
                        ) : (
                          filteredTrainers.map((t) => {
                            const selectedIds = selectionMap[activeCourse.courseId] || [];
                            const checked = selectedIds.includes(t.id);
                            return (
                              <label
                                key={t.id}
                                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all min-w-0 ${
                                  checked
                                    ? "bg-[#6C1D5F]/5 border-[#6C1D5F]/40"
                                    : "bg-slate-50/50 border-slate-200 hover:bg-slate-50"
                                }`}
                              >
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={() => toggleTrainer(activeCourse.courseId, t.id)}
                                  className="mt-0.5 shrink-0"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-slate-900 [overflow-wrap:anywhere]">
                                      {t.name}
                                    </span>
                                    {checked && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0 inline-flex items-center gap-1">
                                        <CheckCircle2 size={10} /> Assigned
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-500 [overflow-wrap:anywhere]">
                                    {t.email}
                                    {t.specialization ? ` · ${t.specialization}` : ""}
                                  </p>
                                </div>
                              </label>
                            );
                          })
                        )}
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
            )}

            {!loading && batchCourses.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1.5">
                <p className="font-bold text-slate-700 flex items-center gap-1.5">
                  <Info size={13} className="text-[#6C1D5F]" />
                  {diffSummary.isDirty
                    ? `Pending Changes (${diffSummary.additions.length} adding, ${diffSummary.removals.length} removing)`
                    : "No unsaved changes"}
                </p>
                {diffSummary.isDirty && (
                  <div className="flex flex-wrap gap-1.5">
                    {diffSummary.additions.map((label) => (
                      <span
                        key={`add-${label}`}
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 [overflow-wrap:anywhere]"
                      >
                        + {label}
                      </span>
                    ))}
                    {diffSummary.removals.map((label) => (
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
              disabled={loading || saving || !diffSummary.isDirty}
              onClick={handleSave}
              className="h-9 px-5 bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Course Trainers"}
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
