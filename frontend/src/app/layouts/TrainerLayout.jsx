import { useState, useEffect } from "react";
import { Outlet } from "react-router-dom";
import TrainerSidebar from "./TrainerSidebar";
import TrainerTopbar from "./TrainerTopbar";

const STORAGE_KEY = "lms-trainer-sidebar-collapsed";

export default function TrainerLayout() {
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

  const marginLeft = collapsed ? "md:ml-[60px]" : "md:ml-[240px]";

  return (
    <div className="min-h-screen bg-slate-50/80 flex">
      <TrainerSidebar
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />

      <div
        className={`flex flex-col flex-1 min-w-0 transition-all duration-300 ease-in-out ${marginLeft}`}
      >
        <TrainerTopbar onOpenMobileMenu={() => setMobileOpen(true)} />

        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-4 md:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
