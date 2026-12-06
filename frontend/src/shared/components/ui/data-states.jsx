import React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Lightweight skeleton matching KPI summary cards cleanly without flashing temporary zeros.
 */
export function StatsRowSkeleton({
  count = 4,
  className = "grid grid-cols-2 lg:grid-cols-4 gap-4",
  cardClassName,
}) {
  return (
    <div className={className} aria-busy="true" aria-label="Loading summary metrics">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className={cn(
            "bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-xs",
            cardClassName
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <Skeleton className="h-3 w-20 bg-slate-200/80" />
            <Skeleton className="w-7 h-7 rounded-lg bg-slate-100 shrink-0" />
          </div>
          <Skeleton className="h-7 w-14 bg-slate-200/80" />
        </div>
      ))}
    </div>
  );
}

/**
 * Table-row skeleton preserving table headers and approximate row density (56-72px).
 */
export function TableSkeleton({ rows = 5, columns = 5, className }) {
  return (
    <div
      className={cn("bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-xs", className)}
      aria-busy="true"
      aria-label="Loading records"
    >
      <div className="bg-slate-50/80 border-b border-slate-100 px-5 py-3 grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: columns }).map((_, cIdx) => (
          <Skeleton key={cIdx} className="h-3 w-20 bg-slate-200/70" />
        ))}
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div
            key={rIdx}
            className="px-5 py-4 grid gap-4 items-center"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((__, cIdx) => (
              <div key={cIdx} className="space-y-1.5 min-w-0">
                <Skeleton className={cn("h-3.5 bg-slate-200/70", cIdx === 0 ? "w-3/4" : "w-1/2")} />
                {cIdx === 0 && <Skeleton className="h-2.5 w-1/2 bg-slate-100" />}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Card-grid skeleton for course catalogs, events, quizzes, and assignments.
 */
export function CardGridSkeleton({
  count = 6,
  className = "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4",
  hasMedia = false,
}) {
  return (
    <div className={className} aria-busy="true" aria-label="Loading cards">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-xs flex flex-col"
        >
          {hasMedia && <Skeleton className="h-36 w-full rounded-none bg-slate-100" />}
          <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-20 rounded-full bg-slate-100" />
                <Skeleton className="h-3.5 w-16 bg-slate-100" />
              </div>
              <Skeleton className="h-4 w-4/5 bg-slate-200/80" />
              <Skeleton className="h-3 w-full bg-slate-100" />
            </div>
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              <Skeleton className="h-3.5 w-24 bg-slate-100" />
              <Skeleton className="h-8 w-24 rounded-lg bg-slate-200/70" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Compact stacked list skeleton for activity feeds, notifications, and queue panels.
 */
export function ListItemsSkeleton({ count = 4, className }) {
  return (
    <div className={cn("divide-y divide-slate-100", className)} aria-busy="true" aria-label="Loading items">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Skeleton className="w-8 h-8 rounded-lg bg-slate-100 shrink-0" />
            <div className="space-y-1.5 min-w-0 flex-1">
              <Skeleton className="h-3.5 w-48 max-w-full bg-slate-200/80" />
              <Skeleton className="h-2.5 w-32 max-w-full bg-slate-100" />
            </div>
          </div>
          <Skeleton className="h-7 w-16 rounded-md bg-slate-100 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/**
 * Chart panel skeleton keeping vertical height stable while metrics load.
 */
export function ChartSkeleton({ heightClass = "h-[200px]", className }) {
  return (
    <div className={cn("flex items-end gap-3 pt-4 px-2", heightClass, className)} aria-busy="true" aria-label="Loading analytics chart">
      {[42, 68, 54, 82, 61, 74].map((pct, idx) => (
        <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
          <Skeleton className="w-full rounded-t-md bg-slate-200/75" style={{ height: `${pct}%` }} />
          <Skeleton className="h-2.5 w-8 bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

/**
 * Explicit API failure state with retry action so errors never masquerade as empty data.
 */
export function QueryErrorState({
  title = "Unable to load data",
  message = "We couldn't reach the server to fetch the latest records. Please check your connection and try again.",
  onRetry,
  retrying = false,
  compact = false,
  className,
}) {
  return (
    <div
      role="alert"
      className={cn(
        "bg-red-50/70 border border-red-200 rounded-xl flex flex-col items-center justify-center text-center",
        compact ? "p-5 gap-2" : "p-8 sm:p-10 gap-3 max-w-lg mx-auto my-4",
        className
      )}
    >
      <div className={cn("rounded-xl bg-red-100 text-red-600 flex items-center justify-center", compact ? "w-9 h-9" : "w-11 h-11")}>
        <AlertCircle size={compact ? 18 : 22} />
      </div>
      <div className="space-y-1">
        <h3 className={cn("font-bold text-slate-900", compact ? "text-xs" : "text-sm")}>{title}</h3>
        <p className={cn("text-slate-600 max-w-md mx-auto leading-relaxed", compact ? "text-[11px]" : "text-xs")}>
          {message}
        </p>
      </div>
      {typeof onRetry === "function" && (
        <Button
          type="button"
          size={compact ? "sm" : "default"}
          disabled={retrying}
          onClick={onRetry}
          className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-xs font-semibold gap-1.5 mt-1 cursor-pointer"
        >
          <RefreshCw size={13} className={retrying ? "animate-spin" : ""} />
          <span>{retrying ? "Retrying..." : "Retry"}</span>
        </Button>
      )}
    </div>
  );
}

/**
 * Subtle inline background-refresh indicator that preserves currently rendered data.
 */
export function RefreshingPill({ refreshing, label = "Refreshing...", className }) {
  if (!refreshing) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-500 whitespace-nowrap",
        className
      )}
    >
      <RefreshCw size={11} className="animate-spin text-[#6C1D5F]" />
      <span>{label}</span>
    </span>
  );
}
