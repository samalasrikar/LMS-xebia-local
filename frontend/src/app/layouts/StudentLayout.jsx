import { useState, useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import StudentSidebar from "./StudentSidebar";
import StudentTopbar from "./StudentTopbar";

const STORAGE_KEY = "lms-student-sidebar-collapsed";

export default function StudentLayout() {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(collapsed));
    } catch { /* ignore */ }
  }, [collapsed]);

  const isLessonWorkspace =
    /^\/student\/courses\/[^/]+\/learn$/.test(location.pathname) ||
    /^\/student\/courses\/[^/]+\/modules\/[^/]+\/lessons\/[^/]+$/.test(location.pathname);

  const marginLeft = collapsed ? "md:ml-[60px]" : "md:ml-[240px]";

  return (
    <div className="min-h-screen bg-slate-50/80 flex">
      <StudentSidebar
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />

      <div
        className={`flex flex-col flex-1 min-w-0 transition-all duration-300 ease-in-out ${marginLeft}`}
      >
        <StudentTopbar onOpenMobileMenu={() => setMobileOpen(true)} />

        <main
          className={
            isLessonWorkspace
              ? "flex-1 min-w-0 flex flex-col lg:h-[calc(100dvh-3.5rem)] lg:overflow-hidden"
              : "flex-1 min-w-0 overflow-x-hidden p-4 sm:p-6 lg:p-8"
          }
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
