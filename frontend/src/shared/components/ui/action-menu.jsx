import * as React from "react";
import { MoreVertical } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Shared accessible three-dot contextual action menu for management tables.
 * Renders in a Radix Portal so dropdowns never clip inside scrollable tables.
 */
export default function ActionMenu({
  items = [],
  label = "Actions",
  align = "end",
  sideOffset = 6,
  triggerClassName,
  contentClassName,
  menuLabel,
}) {
  const visibleItems = React.useMemo(
    () => (Array.isArray(items) ? items.filter((item) => item && !item.hidden) : []),
    [items]
  );

  if (visibleItems.length === 0) {
    return null;
  }

  const standardItems = visibleItems.filter((item) => !item.destructive);
  const destructiveItems = visibleItems.filter((item) => item.destructive);

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          title={label}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "h-8 w-8 rounded-lg text-slate-500 hover:text-[#6C1D5F] hover:bg-slate-100 data-[state=open]:bg-[#6C1D5F]/10 data-[state=open]:text-[#6C1D5F] cursor-pointer",
            triggerClassName
          )}
        >
          <MoreVertical size={15} />
          <span className="sr-only">{label}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        sideOffset={sideOffset}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "w-52 p-1.5 rounded-xl bg-white border border-slate-200/90 shadow-lg",
          contentClassName
        )}
      >
        {menuLabel && (
          <>
            <DropdownMenuLabel className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {menuLabel}
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="my-1" />
          </>
        )}

        {standardItems.map((item) => {
          const Icon = item.icon;
          return (
            <DropdownMenuItem
              key={item.id || item.label}
              disabled={Boolean(item.disabled)}
              onSelect={(e) => {
                e.stopPropagation();
                item.onSelect?.();
              }}
              className={cn(
                "px-2.5 py-2 text-xs font-semibold text-slate-700 rounded-lg cursor-pointer flex items-center gap-2.5 focus:bg-slate-100 focus:text-[#6C1D5F]",
                item.className
              )}
            >
              {Icon && <Icon size={14} className="shrink-0 text-slate-500" />}
              <span className="truncate">{item.label}</span>
            </DropdownMenuItem>
          );
        })}

        {standardItems.length > 0 && destructiveItems.length > 0 && (
          <DropdownMenuSeparator className="my-1" />
        )}

        {destructiveItems.map((item) => {
          const Icon = item.icon;
          return (
            <DropdownMenuItem
              key={item.id || item.label}
              variant="destructive"
              disabled={Boolean(item.disabled)}
              onSelect={(e) => {
                e.stopPropagation();
                item.onSelect?.();
              }}
              className={cn(
                "px-2.5 py-2 text-xs font-semibold text-rose-600 rounded-lg cursor-pointer flex items-center gap-2.5 focus:bg-rose-50 focus:text-rose-700",
                item.className
              )}
            >
              {Icon && <Icon size={14} className="shrink-0 text-rose-600" />}
              <span className="truncate">{item.label}</span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
