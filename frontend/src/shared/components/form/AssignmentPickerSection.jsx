import { Search, X } from "lucide-react";
import { Input } from "@/shared/components/ui/input";
import { Checkbox } from "@/shared/components/ui/checkbox";

export default function AssignmentPickerSection({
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
  const selectedSet = new Set(selectedIds);
  const resolvedCount = selectedCount ?? selectedIds.length;
  const resolvedTotal = totalCount ?? items.length;

  return (
    <div className="space-y-2.5 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-bold text-slate-700">{label}</label>
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
          {resolvedCount} of {resolvedTotal} selected
        </span>
      </div>

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        <Input
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className="h-9 pl-8 pr-8 text-xs"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            aria-label="Clear filter"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <div className="border border-slate-200 rounded-xl p-2 space-y-1 bg-slate-50/40 max-h-52 overflow-y-auto custom-scrollbar">
        {items.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-5">{emptyMessage}</p>
        ) : (
          items.map((item) => {
            const itemId = getId ? getId(item) : item.id;
            const checked = selectedSet.has(itemId);
            const metaText = getMeta ? getMeta(item) : "";
            return (
              <label
                key={itemId}
                className={`flex items-start gap-2.5 p-2 rounded-lg text-xs cursor-pointer transition-colors ${
                  checked ? "bg-[#6C1D5F]/5 text-slate-900" : "hover:bg-white text-slate-700"
                }`}
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => onToggle(itemId)}
                  className="mt-0.5 shrink-0"
                />
                <span className="flex-1 min-w-0 leading-snug">
                  <span className="font-semibold block [overflow-wrap:anywhere]">
                    {getTitle ? getTitle(item) : item.name || item.title}
                  </span>
                  {metaText && (
                    <span className="text-[11px] text-slate-400 block [overflow-wrap:anywhere]">{metaText}</span>
                  )}
                </span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}
