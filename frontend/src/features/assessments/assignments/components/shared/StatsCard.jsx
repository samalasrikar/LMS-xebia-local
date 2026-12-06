import React from "react";

/**
 * Reusable stat card with label, value, optional subtitle, and accent bar.
 * Used in Gradebook, ManagerDashboard, StudentDashboard.
 *
 * Variants:
 * - "default"  : white card with optional left accent bar
 * - "accent"   : colored background card (e.g. the purple "Next Deadline" card)
 * - "bordered" : white card with left colored border (student dashboard style)
 */
const StatsCard = React.memo(function StatsCard({
  label,
  value,
  subtitle,
  accentColor,
  icon: Icon,
  variant = "default",
  className = "",
  onClick,
}) {
  const interactiveProps = onClick
    ? {
        role: "button",
        tabIndex: 0,
        onClick,
        onKeyDown: (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick(e);
          }
        },
      }
    : {};
  const interactiveClass = onClick ? "cursor-pointer hover:-translate-y-0.5 transition-all" : "";

  if (variant === "accent") {
    return (
      <div
        {...interactiveProps}
        className={`rounded-xl p-4 border border-transparent shadow-sm flex flex-col justify-between h-[100px] text-white ${interactiveClass} ${className}`}
      >
        <div className="text-white/70 text-[11px] font-semibold uppercase tracking-wider">{label}</div>
        <div className="text-[15px] font-bold truncate leading-none">{value}</div>
        {subtitle && <div className="text-[11px] text-white/95 font-semibold">{subtitle}</div>}
      </div>
    );
  }

  if (variant === "bordered") {
    return (
      <div
        {...interactiveProps}
        className={`bg-white rounded-xl p-5 shadow-sm flex flex-col justify-between h-[100px] hover:shadow-md transition-shadow ${interactiveClass} ${className}`}
      >
        <div className="flex justify-between items-start">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{label}</span>
          {Icon && <Icon size={16} className={accentColor ? `text-[${accentColor}]` : "text-slate-400"} style={accentColor ? { color: accentColor } : undefined} />}
        </div>
        <div className="text-[26px] font-black text-slate-900 leading-none">{value}</div>
      </div>
    );
  }

  // default variant
  return (
    <div
      {...interactiveProps}
      className={`bg-white rounded-xl p-4 border border-slate-200/80 shadow-sm flex flex-col justify-between h-[100px] hover:shadow-md transition-shadow relative overflow-hidden ${interactiveClass} ${className}`}
    >
      {accentColor && (
        <div className="absolute left-0 top-0 bottom-0 w-1" style={{ backgroundColor: accentColor }} />
      )}
      <div className={`text-slate-500 text-[10px] font-bold uppercase tracking-wider ${accentColor ? "pl-1.5" : ""}`}>
        {label}
      </div>
      <div className={`text-[28px] font-black leading-none ${accentColor ? "pl-1.5" : ""}`} style={subtitle ? undefined : { color: "#1e293b" }}>
        {value}
      </div>
      {subtitle && (
        <div className={`text-[11px] font-semibold ${accentColor ? "pl-1.5" : ""}`}>
          {subtitle}
        </div>
      )}
    </div>
  );
});

export default StatsCard;
