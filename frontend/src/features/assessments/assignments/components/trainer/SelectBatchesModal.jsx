import React, { useState, useEffect, useMemo } from "react";
import { Search, Users } from "lucide-react";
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
import assignmentService from "../../services/assignmentService";

export default function SelectBatchesModal({
  isOpen,
  onClose,
  selectedBatches,
  onApply,
  courseId,
  courseTitle,
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [localSelection, setLocalSelection] = useState([]);

  // Dynamic backend states
  const [batches, setBatches] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchBatchesAndStudents = async () => {
    setLoading(true);
    try {
      const [bData, sData] = await Promise.all([
        assignmentService.getBatches(),
        assignmentService.getStudents(),
      ]);
      setBatches(bData || []);
      setStudents(sData || []);
    } catch (e) {
      console.error("Failed to fetch batches/students", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchBatchesAndStudents();
      setLocalSelection(selectedBatches || []);
      setSearchTerm("");
    }
  }, [isOpen, selectedBatches]);

  const handleToggle = (batchId) => {
    setLocalSelection((prev) =>
      prev.includes(batchId) ? prev.filter((id) => id !== batchId) : [...prev, batchId]
    );
  };

  const handleApply = () => {
    onApply(localSelection);
    onClose();
  };

  const scopedBatches = useMemo(() => {
    if (!courseId) return batches;
    return batches.filter(
      (b) =>
        (b.courseIds || []).some((cid) => String(cid) === String(courseId)) ||
        (b.courses || []).some((c) => String(c.id) === String(courseId))
    );
  }, [batches, courseId]);

  const filteredBatches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return scopedBatches;
    return scopedBatches.filter(
      (b) =>
        b.id?.toLowerCase().includes(q) ||
        b.title?.toLowerCase().includes(q) ||
        b.name?.toLowerCase().includes(q)
    );
  }, [scopedBatches, searchTerm]);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="xl" className="p-0 gap-0">
        <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 bg-white shrink-0">
          <DialogTitle className="text-base font-bold text-slate-900">Configure Batches</DialogTitle>
          <DialogDescription className="text-xs text-slate-500 mt-1 [overflow-wrap:anywhere]">
            {courseTitle
              ? `Showing assigned batches where you teach ${courseTitle}.`
              : "Select targeted cohorts from your assigned teaching batches."}
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-3.5 border-b border-slate-100 bg-slate-50/40 shrink-0">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              className="pl-9 h-9 text-xs bg-white border-slate-200"
              placeholder="Search batches by ID or name..."
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <DialogBody className="px-6 py-4 space-y-2 bg-white">
          {loading ? (
            <div className="text-center py-12 text-slate-400 text-xs">Loading assigned cohorts...</div>
          ) : filteredBatches.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              {courseId
                ? "No batches are currently mapped to your teaching assignment for this course."
                : "No assigned cohorts found."}
            </div>
          ) : (
            filteredBatches.map((batch) => {
              const isSelected = localSelection.includes(batch.id);
              const batchStudentsCount = students.filter((s) => {
                const inBatch =
                  (s.batches || []).some((b) => b.id === batch.id) ||
                  s.batch?.toLowerCase() === batch.id?.toLowerCase();
                if (!inBatch) return false;
                if (!courseId) return true;
                return (s.assignedCourses || []).some((c) => String(c.id) === String(courseId));
              }).length;

              return (
                <label
                  key={batch.id}
                  className={`flex items-center justify-between gap-3 p-3.5 rounded-xl cursor-pointer transition-all border ${
                    isSelected
                      ? "bg-[#6C1D5F]/5 border-[#6C1D5F]/30"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <input
                      checked={isSelected}
                      onChange={() => handleToggle(batch.id)}
                      className="mt-1 w-4 h-4 rounded border-slate-300 text-[#6C1D5F] focus:ring-[#6C1D5F]/20 cursor-pointer accent-[#6C1D5F] shrink-0"
                      type="checkbox"
                    />
                    <div className="min-w-0">
                      <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider text-[#653660] bg-[#ffd7f5]">
                        {batch.id}
                      </span>
                      <h3 className="text-xs font-bold text-slate-800 mt-1 [overflow-wrap:anywhere]">
                        {batch.name || batch.title}
                      </h3>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-500 shrink-0 text-xs font-semibold">
                    <Users size={14} />
                    <span>{batchStudentsCount} Learners</span>
                  </div>
                </label>
              );
            })
          )}
        </DialogBody>

        <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 shrink-0 flex-wrap justify-between gap-3">
          <div className="text-xs text-slate-500 font-bold">
            <span className="text-[#6C1D5F] font-black">{localSelection.length}</span>{" "}
            {localSelection.length === 1 ? "batch" : "batches"} selected
          </div>
          <div className="flex gap-2">
            <Button onClick={onClose} type="button" variant="outline" className="h-9 px-4 text-xs cursor-pointer">
              Cancel
            </Button>
            <Button
              onClick={handleApply}
              type="button"
              className="h-9 px-5 bg-[#6C1D5F] text-white hover:bg-[#4A1E47] text-xs font-bold cursor-pointer"
            >
              Apply Selection
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
