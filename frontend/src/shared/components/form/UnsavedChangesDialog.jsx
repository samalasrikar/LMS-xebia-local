import React from "react";
import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/shared/components/ui/dialog";
import { Button } from "@/shared/components/ui/button";

/**
 * Confirmation dialog shown when a user attempts to leave a form with unsaved changes.
 */
export default function UnsavedChangesDialog({
  open,
  onKeepEditing,
  onDiscard,
  title = "Discard unsaved changes?",
  description = "You have unsaved changes on this form. If you leave now, your edits will be lost.",
  keepLabel = "Keep Editing",
  discardLabel = "Discard & Leave",
}) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onKeepEditing?.()}>
      <DialogContent className="max-w-[420px] rounded-xl shadow-xl bg-white border border-slate-200 p-6">
        <DialogHeader className="pb-2">
          <DialogTitle className="text-base font-bold text-slate-800 flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <AlertTriangle size={20} />
            </div>
            <div className="flex flex-col text-left">
              <span className="leading-tight">{title}</span>
              <span className="text-[12px] text-slate-500 font-medium mt-1 normal-case leading-relaxed">
                {description}
              </span>
            </div>
          </DialogTitle>
        </DialogHeader>

        <DialogFooter className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={onKeepEditing}
            className="text-[12.5px] font-semibold border-slate-200 text-slate-700 cursor-pointer"
          >
            {keepLabel}
          </Button>
          <Button
            type="button"
            onClick={onDiscard}
            className="bg-rose-600 hover:bg-rose-700 text-white text-[12.5px] font-semibold px-5 cursor-pointer"
          >
            {discardLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
