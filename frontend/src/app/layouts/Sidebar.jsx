import { useState, useRef, useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "@/features/auth/context/AuthContext";
import { prefetchForRoute } from "@/shared/hooks/usePortalQueries";
import {
  LayoutDashboard,
  BarChart3,
  FolderOpen,
  BookOpen,
  Layers,
  FileText,
  Users,
  Calendar,
  GraduationCap,
  LayoutTemplate,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";

/* ─── Tooltip on hover (collapsed mode) ─── */
function NavTooltip({ label, children }) {
  const [show, setShow] = useState(false);
  const ref = useRef(null);
  const [top, setTop] = useState(0);

  const handleEnter = () => {
    if (ref.current) {
      const rect = ref.current.getBoundingClientRect();
      setTop(rect.top + rect.height / 2);
    }
    setShow(true);
  };

  return (
    <div
      ref={ref}
      className="relative"
      onMouseEnter={handleEnter}
      onMouseLeave={() => setShow(false)}
    >
      {children}
      {show && (
        <div
          className="fixed z-[9999] ml-2 -translate-y-1/2 pointer-events-none"
          style={{ left: "60px", top }}
        >
          <div className="bg-slate-900 text-white text-[11px] font-semibold px-2.5 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
            {label}
            <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-slate-900 rotate-45" />
          </div>
        </div>
      )}
    </div>
  );
}

const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      { title: "Dashboard", path: "/admin", icon: LayoutDashboard },
      {
        title: "Analytics",
        path: "/analytics",
        icon: BarChart3,
        badge: "New",
        badgeAccent: true,
      },
    ],
  },
  {
    label: "Content",
    items: [
      { title: "Categories", path: "/categories", icon: FolderOpen },
      { title: "Courses", path: "/courses", icon: BookOpen },
      { title: "Module Management", path: "/module-management", icon: Layers },
      { title: "Curriculum Builder", path: "/curriculum", icon: LayoutTemplate },
      { title: "Content Library", path: "/content-library", icon: FileText },
    ],
  },
  {
    label: "People and Learning",
    items: [
      { title: "Learners", path: "/learners", icon: Users },
      { title: "Trainers", path: "/admin/trainers", icon: GraduationCap },
      { title: "Batches", path: "/admin/batches", icon: Layers },
      { title: "Events Management", path: "/admin/events", icon: Calendar },
    ],
  },
];

export default function Sidebar({ collapsed, setCollapsed, mobileOpen = false, setMobileOpen }) {
  const location = useLocation();
  const { user } = useAuth();

  useEffect(() => {
    setMobileOpen?.(false);
  }, [location.pathname, setMobileOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setMobileOpen?.(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen, setMobileOpen]);

  const isActive = (path) => {
    if (path === "/admin") return location.pathname === "/admin";
    if (path === "/admin/batches") {
      return location.pathname.startsWith("/admin/batches") || location.pathname.startsWith("/batches");
    }
    if (path === "/admin/trainers") {
      return location.pathname.startsWith("/admin/trainers") || location.pathname.startsWith("/trainers");
    }
    return location.pathname.startsWith(path);
  };

  const renderSidebarBody = (isMobile = false) => {
    const isCollapsed = isMobile ? false : collapsed;
    return (
      <div className="flex flex-col h-full bg-white">
        {/* ── Logo ── */}
        <div
          className={`flex items-center border-b border-slate-200/80 shrink-0 transition-all duration-300 ${
            isCollapsed ? "justify-center py-3.5" : "justify-between px-5 py-[18px]"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`rounded-xl bg-gradient-to-br from-[#6C1D5F] to-[#84117C] flex items-center justify-center shrink-0 shadow-sm shadow-[#6C1D5F]/20 transition-all duration-300 ${
                isCollapsed ? "w-8 h-8" : "w-9 h-9"
              }`}
            >
              <GraduationCap size={isCollapsed ? 16 : 18} className="text-white" />
            </div>
            {!isCollapsed && (
              <div>
                <div className="text-[14px] font-bold text-slate-900 tracking-tight leading-none whitespace-nowrap">
                  Xebia LMS
                </div>
                <div className="text-[9px] text-[#6C1D5F] font-semibold tracking-widest uppercase mt-1 whitespace-nowrap">
                  Admin Portal
                </div>
              </div>
            )}
          </div>
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileOpen?.(false)}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* ── Nav Groups (scrollable) ── */}
        <nav aria-label="Admin navigation" className="flex-1 overflow-y-auto py-2">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!isCollapsed && (
                <div className="px-4 pt-3 pb-1.5 text-[10px] font-bold text-slate-400 tracking-widest uppercase">
                  {group.label}
                </div>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);

                const linkEl = isCollapsed ? (
                  <NavLink
                    to={item.path}
                    onMouseEnter={() => prefetchForRoute(user, item.path)}
                    aria-label={item.title}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center justify-center w-9 h-9 mx-auto rounded-xl transition-all duration-200 ${
                      active
                        ? "bg-[#6C1D5F]/10 text-[#6C1D5F] shadow-sm"
                        : "text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                    }`}
                  >
                    <Icon size={18} className="shrink-0" />
                  </NavLink>
                ) : (
                  <NavLink
                    to={item.path}
                    onMouseEnter={() => prefetchForRoute(user, item.path)}
                    aria-current={active ? "page" : undefined}
                    className={`group flex items-center gap-3 mx-2 rounded-xl text-[13px] font-medium transition-all duration-200 relative px-3.5 py-2 ${
                      active
                        ? "bg-[#6C1D5F]/10 text-[#6C1D5F] font-semibold"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {active && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-[#6C1D5F] rounded-r-full" />
                    )}
                    <Icon
                      size={16}
                      className={`shrink-0 transition-colors duration-200 ${
                        active ? "text-[#6C1D5F]" : "text-slate-400 group-hover:text-slate-600"
                      }`}
                    />
                    <span className="whitespace-nowrap">{item.title}</span>
                    {item.badge && (
                      <span
                        className={`ml-auto text-[10px] font-semibold px-1.5 py-px rounded-full border ${
                          item.badgeAccent
                            ? "bg-[#6C1D5F] text-white border-[#6C1D5F]"
                            : "bg-slate-100 text-slate-500 border-slate-200"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );

                return isCollapsed ? (
                  <NavTooltip key={item.title} label={item.title}>
                    <div className="py-0.5">{linkEl}</div>
                  </NavTooltip>
                ) : (
                  <div key={item.title}>{linkEl}</div>
                );
              })}
              {isCollapsed && <div className="my-1.5 mx-3 border-t border-slate-100" />}
            </div>
          ))}
        </nav>

        {/* ── Toggle button (desktop only) ── */}
        {!isMobile && (
          <div
            className={`shrink-0 border-t border-slate-200/80 py-2.5 ${
              isCollapsed ? "flex justify-center" : "px-2 bg-white"
            }`}
          >
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              className={`flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-all cursor-pointer ${
                isCollapsed ? "w-9 h-9" : "w-full gap-2 px-3.5 py-2 text-[12px] font-semibold"
              }`}
              title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
              aria-label={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {isCollapsed ? (
                <PanelLeftOpen size={16} />
              ) : (
                <>
                  <PanelLeftClose size={16} />
                  <span className="whitespace-nowrap">Collapse</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <aside
        className={`fixed left-0 top-0 hidden h-screen bg-white border-r border-slate-200/80 flex-col md:flex z-40 transition-all duration-300 ease-in-out shadow-[1px_0_3px_rgba(0,0,0,0.02)] ${
          collapsed ? "w-[60px]" : "w-[240px]"
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileOpen?.(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile navigation"
            className="relative w-[260px] max-w-[80vw] h-full bg-white border-r border-slate-200 z-10 shadow-2xl animate-slide-in"
          >
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
}
