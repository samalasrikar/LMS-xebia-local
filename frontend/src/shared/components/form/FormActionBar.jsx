import React from "react";
import { AlertCircle } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Spinner } from "@/shared/components/ui/spinner";
import { cn } from "@/lib/utils";

/**
 * Shared compact action bar for creation and editing forms.
 * Provides consistent Cancel, optional Save Draft, and primary Save/Create buttons
 * with unsaved status indicator and duplicate-submit protection.
 */
export default function FormActionBar({
  isDirty = false,
  submitting = false,
  disabled = false,
  statusText,
  validationErrorCount = 0,
  onCancel,
  cancelLabel = "Cancel",
  onSaveDraft,
  draftLabel = "Save Draft",
  submitLabel = "Save Changes",
  submittingLabel = "Saving...",
  onSubmit,
  submitType = "submit",
  sticky = true,
  extraActions = null,
  className,
}) {
  const isLocked = submitting || disabled;

  return (
    <div
      className={cn(
        "bg-white border border-slate-200 rounded-xl px-4 sm:px-5 py-3 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3",
        sticky && "sticky bottom-4 z-20 shadow-md/60",
        className
      )}
    >
      {/* Left status indicator */}
      <div className="flex items-center gap-2.5 text-[12px] min-w-0">
        {validationErrorCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600">
            <AlertCircle size={14} className="shrink-0" />
            <span>
              {validationErrorCount} {validationErrorCount === 1 ? "field needs" : "fields need"} attention
            </span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-2 text-slate-500 font-medium truncate">
            <span
              className={cn(
                "w-2 h-2 rounded-full shrink-0",
                isDirty ? "bg-amber-500" : "bg-emerald-500"
              )}
            />
            <span className="truncate">
              {statusText || (isDirty ? "Unsaved changes" : "All changes synced")}
            </span>
          </span>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
        {extraActions}

        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={submitting}
          className="h-9 px-4 text-[12.5px] font-semibold border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          {cancelLabel}
        </Button>

        {onSaveDraft && (
          <Button
            type="button"
            variant="outline"
            onClick={onSaveDraft}
            disabled={isLocked}
            className="h-9 px-4 text-[12.5px] font-semibold border-[#6C1D5F]/35 text-[#6C1D5F] hover:bg-[#6C1D5F]/5 cursor-pointer"
          >
            {draftLabel}
          </Button>
        )}

        <Button
          type={submitType}
          onClick={submitType === "button" ? onSubmit : undefined}
          disabled={isLocked}
          className="h-9 px-5 text-[12.5px] font-bold bg-[#6C1D5F] hover:bg-[#4A1E47] text-white shadow-sm shadow-[#6C1D5F]/15 cursor-pointer"
        >
          {submitting && <Spinner className="w-3.5 h-3.5 text-white mr-1.5" />}
          <span>{submitting ? submittingLabel : submitLabel}</span>
        </Button>
      </div>
    </div>
  );
}
