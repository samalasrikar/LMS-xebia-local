import React, { useRef } from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Accessible, keyboard-navigable horizontal tab strip tailored for multi-section LMS forms.
 * Supports ArrowLeft / ArrowRight / Home / End navigation and tab-level validation badges.
 */
export function FormTabs({
  tabs = [],
  activeTab,
  onTabChange,
  idPrefix = "form",
  ariaLabel = "Form sections",
  variant = "pills",
  className,
}) {
  const tabRefs = useRef([]);

  const handleKeyDown = (e, currentIndex) => {
    const enabledTabs = tabs
      .map((tab, idx) => ({ ...tab, idx }))
      .filter((tab) => !tab.disabled);
    if (enabledTabs.length === 0) return;

    const currentEnabledPos = enabledTabs.findIndex((t) => t.idx === currentIndex);
    let nextTab = null;

    if (e.key === "ArrowRight") {
      nextTab = enabledTabs[(currentEnabledPos + 1) % enabledTabs.length];
    } else if (e.key === "ArrowLeft") {
      nextTab = enabledTabs[(currentEnabledPos - 1 + enabledTabs.length) % enabledTabs.length];
    } else if (e.key === "Home") {
      nextTab = enabledTabs[0];
    } else if (e.key === "End") {
      nextTab = enabledTabs[enabledTabs.length - 1];
    }

    if (nextTab) {
      e.preventDefault();
      onTabChange?.(nextTab.id);
      tabRefs.current[nextTab.idx]?.focus();
    }
  };

  const isUnderline = variant === "underline";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      aria-orientation="horizontal"
      className={cn(
        isUnderline
          ? "flex items-center gap-1 border-b border-slate-200 overflow-x-auto hide-scrollbar"
          : "bg-white border border-slate-200 rounded-xl p-1.5 shadow-xs flex items-center gap-1 overflow-x-auto hide-scrollbar",
        className
      )}
    >
      {tabs.map((tab, index) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        const hasError = Boolean(tab.hasError || (tab.errorCount && tab.errorCount > 0));
        const errorCount = tab.errorCount || (hasError ? 1 : 0);

        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            id={`${idPrefix}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={`${idPrefix}-panel-${tab.id}`}
            tabIndex={isActive ? 0 : -1}
            disabled={tab.disabled}
            onClick={() => !tab.disabled && onTabChange?.(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={cn(
              "relative inline-flex items-center justify-center gap-2 whitespace-nowrap text-[13px] font-semibold transition-all cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C1D5F] disabled:opacity-45 disabled:cursor-not-allowed",
              isUnderline
                ? cn(
                    "px-3.5 py-2.5 border-b-2 -mb-px rounded-t-md",
                    isActive
                      ? "border-[#6C1D5F] text-[#6C1D5F] bg-[#6C1D5F]/[0.05]"
                      : hasError
                        ? "border-transparent text-rose-600 hover:bg-rose-50/60"
                        : "border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                  )
                : cn(
                    "px-3.5 py-2 rounded-lg flex-1 sm:flex-initial",
                    isActive
                      ? "bg-[#6C1D5F] text-white shadow-sm shadow-[#6C1D5F]/15"
                      : hasError
                        ? "text-rose-700 bg-rose-50/70 hover:bg-rose-100/70 border border-rose-200"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                  )
            )}
          >
            {Icon && (
              <Icon
                size={15}
                className={cn(
                  "shrink-0",
                  isActive
                    ? isUnderline
                      ? "text-[#6C1D5F]"
                      : "text-white"
                    : hasError
                      ? "text-rose-500"
                      : "text-slate-400"
                )}
              />
            )}
            <span>{tab.label}</span>

            {tab.badge !== undefined && tab.badge !== null && !hasError && (
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded-full text-[10.5px] font-bold leading-none",
                  isActive && !isUnderline
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600"
                )}
              >
                {tab.badge}
              </span>
            )}

            {hasError && (
              <span
                aria-label={`${errorCount} validation ${errorCount === 1 ? "issue" : "issues"}`}
                className={cn(
                  "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none",
                  isActive && !isUnderline
                    ? "bg-rose-500 text-white"
                    : "bg-rose-100 text-rose-700 border border-rose-200"
                )}
              >
                <AlertCircle size={10} />
                {errorCount > 1 ? errorCount : null}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Tab panel container. Keeps inactive panels mounted by default so form state,
 * rich text caret/content, and file references remain intact on tab switches.
 */
export function FormTabPanel({
  id,
  activeTab,
  idPrefix = "form",
  keepMounted = true,
  className,
  children,
}) {
  const isActive = activeTab === id;
  if (!keepMounted && !isActive) return null;

  return (
    <div
      id={`${idPrefix}-panel-${id}`}
      role="tabpanel"
      aria-labelledby={`${idPrefix}-tab-${id}`}
      hidden={!isActive}
      className={cn(!isActive && "hidden", isActive && "animate-fadeIn", className)}
    >
      {children}
    </div>
  );
}

/**
 * Consistent accessible inline field validation message.
 */
export function FieldError({ id, message, className }) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className={cn("mt-1 flex items-center gap-1 text-[11.5px] font-medium text-rose-600", className)}
    >
      <AlertCircle size={12} className="shrink-0" />
      <span>{message}</span>
    </p>
  );
}
