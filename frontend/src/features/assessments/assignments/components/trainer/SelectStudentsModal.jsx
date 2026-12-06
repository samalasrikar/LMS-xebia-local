import React, { useState, useEffect, useMemo } from "react";
import { X, Search, Send } from "lucide-react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import assignmentService from "../../services/assignmentService";

export default function SelectStudentsModal({
  isOpen,
  onClose,
  selectedStudents,
  onApply,
  courseId,
  courseTitle,
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedBatchFilter, setSelectedBatchFilter] = useState("All Batches");
  const [localSelection, setLocalSelection] = useState([]);

  // Backend states
  const [students, setStudents] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchStudentsAndBatches = async () => {
    setLoading(true);
    try {
      const [sData, bData] = await Promise.all([
        assignmentService.getStudents(),
        assignmentService.getBatches(),
      ]);
      setStudents(sData || []);
      setBatches(bData || []);
    } catch (e) {
      console.error("Failed to load students/batches", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchStudentsAndBatches();
      setLocalSelection(selectedStudents || []);
      setSearchTerm("");
      setSelectedBatchFilter("All Batches");
    }
  }, [isOpen, selectedStudents]);

  const handleToggle = (student) => {
    setLocalSelection((prev) => {
      const matched = prev.includes(student.id) || prev.includes(student.name);
      if (matched) {
        return prev.filter((item) => item !== student.id && item !== student.name);
      }
      return [...prev, student.id];
    });
  };

  const handleRemoveChip = (token) => {
    setLocalSelection((prev) => prev.filter((item) => item !== token));
  };

  const handleClearAll = () => {
    setLocalSelection([]);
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

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return students.filter((student) => {
      if (courseId) {
        const enrolledInCourse = (student.assignedCourses || []).some(
          (c) => String(c.id) === String(courseId)
        );
        if (!enrolledInCourse) return false;
      }

      const matchesBatch =
        selectedBatchFilter === "All Batches" ||
        (student.batches || []).some((b) => b.id === selectedBatchFilter) ||
        student.batch === selectedBatchFilter;
      if (!matchesBatch) return false;

      if (!q) return true;
      return (
        student.name?.toLowerCase().includes(q) ||
        student.email?.toLowerCase().includes(q) ||
        student.id?.toLowerCase().includes(q)
      );
    });
  }, [students, courseId, selectedBatchFilter, searchTerm]);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="xl" className="p-0 gap-0">
        <DialogHeader className="px-6 py-4 pr-12 border-b border-slate-100 bg-white shrink-0">
          <DialogTitle className="text-base font-bold text-slate-900">Configure Students</DialogTitle>
          <DialogDescription className="text-xs text-slate-500 mt-1 [overflow-wrap:anywhere]">
            {courseTitle
              ? `Showing learners enrolled in ${courseTitle} within your assigned cohorts.`
              : "Select learners enrolled in your assigned batch-course teaching pairs."}
          </DialogDescription>
        </DialogHeader>

        {/* Search & Filter Bar */}
        <div className="px-6 py-3.5 bg-slate-50/50 grid grid-cols-1 md:grid-cols-3 gap-3 border-b border-slate-100 shrink-0">
          <div className="md:col-span-2 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              className="pl-9 h-9 text-xs bg-white border-slate-200"
              placeholder="Search learner by name, email, or ID..."
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div>
            <Select value={selectedBatchFilter} onValueChange={setSelectedBatchFilter}>
              <SelectTrigger className="w-full bg-white border-slate-200 text-xs h-9 font-semibold">
                <SelectValue placeholder="All Batches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All Batches">All My Batches</SelectItem>
                {scopedBatches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name || b.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Student List */}
        <DialogBody className="px-6 py-4 space-y-1.5 bg-white">
          {loading ? (
            <div className="text-center py-12 text-slate-400 text-xs">Loading learners...</div>
          ) : filteredStudents.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              No scoped learners found matching your filters.
            </div>
          ) : (
            filteredStudents.map((student) => {
              const isSelected = localSelection.includes(student.id) || localSelection.includes(student.name);
              const batchText =
                (student.batches || []).map((b) => b.name || b.id).join(", ") ||
                student.batch ||
                "Unassigned";
              return (
                <label
                  key={student.id}
                  className={`flex items-center px-3.5 py-2.5 rounded-lg cursor-pointer transition-colors border ${
                    isSelected
                      ? "bg-[#6C1D5F]/5 border-[#6C1D5F]/25"
                      : "border-transparent hover:bg-slate-50"
                  }`}
                >
                  <input
                    checked={isSelected}
                    onChange={() => handleToggle(student)}
                    className="w-4 h-4 rounded border-slate-300 text-[#6C1D5F] focus:ring-[#6C1D5F]/20 cursor-pointer accent-[#6C1D5F] shrink-0"
                    type="checkbox"
                  />
                  <div className="ml-3 shrink-0">
                    <div className="w-8 h-8 rounded-full bg-[#6C1D5F]/10 text-[#6C1D5F] flex items-center justify-center font-bold text-[11px]">
                      {student.name
                        ? student.name
                            .split(" ")
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((n) => n[0])
                            .join("")
                            .toUpperCase()
                        : "ST"}
                    </div>
                  </div>
                  <div className="ml-3 flex-1 min-w-0">
                    <div className="text-xs font-bold text-slate-800 [overflow-wrap:anywhere]">
                      {student.name}
                    </div>
                    <div className="text-[10.5px] text-slate-400 mt-0.5 [overflow-wrap:anywhere]">
                      ID: {student.id} · Batches: {batchText}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 bg-[#ffd7f0] text-[#762668] text-[9px] font-black rounded uppercase tracking-wider shrink-0">
                    {student.active === false ? "Inactive" : student.status || "Active"}
                  </span>
                </label>
              );
            })
          )}
        </DialogBody>

        {/* Bottom Selected Area & Actions */}
        <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 shrink-0 flex-col items-stretch gap-3">
          <div className="flex flex-wrap items-center gap-1.5 min-h-[24px]">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mr-1.5">
              Selected ({localSelection.length}):
            </span>
            {localSelection.map((token) => {
              const matchedStudent = students.find((s) => s.id === token || s.name === token);
              const chipLabel = matchedStudent?.name || token;
              return (
              <div
                key={token}
                className="flex items-center gap-1 px-2.5 py-0.5 bg-[#6C1D5F] text-white rounded-full text-[10px] font-semibold"
              >
                {chipLabel}
                <button
                  type="button"
                  onClick={() => handleRemoveChip(token)}
                  className="hover:text-pink-200 transition-colors cursor-pointer"
                >
                  <X size={10} />
                </button>
              </div>
              );
            })}
            {localSelection.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="text-[10px] text-[#6C1D5F] font-bold hover:underline ml-auto cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/70">
            <Button onClick={onClose} type="button" variant="outline" className="h-9 px-4 text-xs cursor-pointer">
              Cancel
            </Button>
            <Button
              onClick={handleApply}
              type="button"
              className="h-9 px-5 text-xs font-bold text-white bg-[#6C1D5F] hover:bg-[#4A1E47] cursor-pointer"
            >
              <span>Assign to Students</span>
              <Send size={12} className="ml-1.5" />
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
