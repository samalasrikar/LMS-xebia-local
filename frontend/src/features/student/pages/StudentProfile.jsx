import React, { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import AppLayout from "@/app/layouts/AppLayout";
import { Tabs, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { useAuth } from "@/features/auth/context/AuthContext";
import studentService from "@/features/student/services/studentService";
import {
  User,
  BookOpen,
  Settings,
  CheckCircle,
  TrendingUp,
  Layers,
  GraduationCap,
  ShieldCheck,
  KeyRound,
  AlertTriangle,
  Clock,
  ArrowRight,
} from "lucide-react";

function resolveProfileTab(tabParam, roleKey) {
  if (tabParam === "security" || tabParam === "account") return "security";
  if (tabParam === "learning" && roleKey === "student") return "learning";
  return "general";
}

function formatPasswordUpdatedAt(value) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(parsed);
}

export default function StudentProfile() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const role = (() => {
    if (pathname.startsWith("/admin")) return "admin";
    if (pathname.startsWith("/trainer")) return "trainer";
    return user?.role?.toLowerCase() || "student";
  })();

  const [activeTab, setActiveTab] = useState(() =>
    resolveProfileTab(searchParams.get("tab"), role)
  );
  const [dashboard, setDashboard] = useState(null);

  useEffect(() => {
    setActiveTab(resolveProfileTab(searchParams.get("tab"), role));
  }, [searchParams, role, pathname]);

  useEffect(() => {
    if (role !== "student") return undefined;

    let active = true;
    studentService
      .getStudentDashboard()
      .then((data) => {
        if (active) setDashboard(data);
      })
      .catch(() => {
        if (active) setDashboard(null);
      });
    return () => {
      active = false;
    };
  }, [role, pathname]);

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === "general") {
      nextParams.delete("tab");
    } else {
      nextParams.set("tab", nextTab);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const displayName = user?.name || "User";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "U";

  const roleLabel =
    role === "admin" ? "Administrator" : role === "trainer" ? "Trainer" : "Learner";

  const isTemporaryPassword = Boolean(user?.mustChangePassword);
  const lastPasswordUpdated = formatPasswordUpdatedAt(user?.passwordChangedAt);

  const summary = dashboard?.summary || {};
  const statsList =
    role === "student"
      ? [
          {
            label: "Enrolled Courses",
            value: String(summary.enrolledCoursesCount ?? 0),
            icon: BookOpen,
            bg: "bg-[#6C1D5F]/5",
            text: "text-[#6C1D5F]",
            border: "border-[#6C1D5F]/10",
          },
          {
            label: "In Progress",
            value: String(summary.inProgressCount ?? 0),
            icon: TrendingUp,
            bg: "bg-orange-50",
            text: "text-orange-600",
            border: "border-orange-100",
          },
          {
            label: "Completed Courses",
            value: String(summary.completedCoursesCount ?? 0),
            icon: CheckCircle,
            bg: "bg-teal-50",
            text: "text-teal-600",
            border: "border-teal-100",
          },
          {
            label: "Average Progress",
            value: `${Math.round(summary.overallProgressPercent ?? 0)}%`,
            icon: Layers,
            bg: "bg-[#6C1D5F]/5",
            text: "text-[#6C1D5F]",
            border: "border-[#6C1D5F]/10",
          },
        ]
      : [];

  const profileContent = (
    <div className="max-w-[1000px] w-full mx-auto space-y-6 animate-fadeIn">
      <section className="flex flex-col md:flex-row items-center md:items-start gap-6 md:gap-8 bg-white p-6 md:p-8 rounded-3xl border border-slate-200/70 shadow-sm relative overflow-hidden">
        <div className="w-24 h-24 md:w-28 md:h-28 rounded-full bg-[#6C1D5F] text-white flex items-center justify-center text-3xl font-black shrink-0 shadow-md">
          {initials}
        </div>

        <div className="flex-1 min-w-0 text-center md:text-left space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-center md:justify-start gap-2.5 min-w-0">
            <h1 className="text-2xl md:text-3xl font-black text-slate-800 tracking-tight leading-tight break-words">
              {displayName}
            </h1>
            <span className="px-3 py-0.5 bg-[#84117C]/10 border border-[#84117C]/20 text-[#84117C] rounded-full text-[10px] font-black uppercase tracking-wider w-fit mx-auto md:mx-0 shrink-0">
              {roleLabel}
            </span>
          </div>
          <p className="text-[12.5px] text-slate-500 font-semibold [overflow-wrap:anywhere]">
            {user?.email || user?.phoneNumber || "Authenticated LMS Account"}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-left">
            <div className="min-w-0">
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Account ID</p>
              <p className="text-[12.5px] font-bold text-slate-800 mt-0.5 [overflow-wrap:anywhere]">{user?.userId || user?.id || "-"}</p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Phone Number</p>
              <p className="text-[12.5px] font-bold text-slate-800 mt-0.5 [overflow-wrap:anywhere]">{user?.phoneNumber || "Not set"}</p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Department</p>
              <p className="text-[12.5px] font-bold text-slate-800 mt-0.5 [overflow-wrap:anywhere]">{user?.department || "General"}</p>
            </div>
          </div>
        </div>
      </section>

      {statsList.length > 0 && (
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {statsList.map((stat) => {
            const IconComponent = stat.icon;
            return (
              <div
                key={stat.label}
                className="bg-white p-4.5 rounded-2xl border border-slate-200/70 shadow-sm flex flex-col justify-between min-h-[110px] min-w-0"
              >
                <div className={`w-8 h-8 rounded-lg ${stat.bg} ${stat.text} flex items-center justify-center border ${stat.border}`}>
                  <IconComponent size={15} />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">{stat.label}</p>
                  <p className="text-lg font-black text-slate-800 truncate">{stat.value}</p>
                </div>
              </div>
            );
          })}
        </section>
      )}

      <section className="bg-white rounded-3xl border border-slate-200/70 overflow-hidden shadow-sm">
        <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full gap-0">
          <TabsList variant="line" className="w-full justify-start border-b border-slate-100 rounded-none px-4 sm:px-6 bg-slate-50/50 gap-2 h-auto py-0 overflow-x-auto overflow-y-hidden whitespace-nowrap">
            <TabsTrigger value="general" className="data-active:text-[#6C1D5F] data-active:border-[#6C1D5F] after:bg-[#6C1D5F] py-3.5 px-3.5 font-bold text-[13px] border-none shadow-none bg-transparent cursor-pointer">
              <User size={15} /> Account Details
            </TabsTrigger>
            {role === "student" && (
              <TabsTrigger value="learning" className="data-active:text-[#6C1D5F] data-active:border-[#6C1D5F] after:bg-[#6C1D5F] py-3.5 px-3.5 font-bold text-[13px] border-none shadow-none bg-transparent cursor-pointer">
                <GraduationCap size={15} /> Enrolment Summary
              </TabsTrigger>
            )}
            <TabsTrigger value="security" className="data-active:text-[#6C1D5F] data-active:border-[#6C1D5F] after:bg-[#6C1D5F] py-3.5 px-3.5 font-bold text-[13px] border-none shadow-none bg-transparent cursor-pointer">
              <Settings size={15} /> Security &amp; Password
            </TabsTrigger>
          </TabsList>

          <div className="p-5 sm:p-8">
            {activeTab === "general" && (
              <div className="space-y-4 animate-fadeIn">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-1.5">
                    <label className="text-[11.5px] font-black uppercase text-slate-500 tracking-wider">Full Name</label>
                    <input readOnly value={displayName} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-[13px] text-slate-700 outline-none" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11.5px] font-black uppercase text-slate-500 tracking-wider">Account ID</label>
                    <input readOnly value={user?.userId || user?.id || "-"} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-[13px] text-slate-700 outline-none" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11.5px] font-black uppercase text-slate-500 tracking-wider">Email Address</label>
                    <input readOnly value={user?.email || "Not set"} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-[13px] text-slate-700 outline-none" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11.5px] font-black uppercase text-slate-500 tracking-wider">Phone Number</label>
                    <input readOnly value={user?.phoneNumber || "Not set"} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-[13px] text-slate-700 outline-none" />
                  </div>
                </div>
                <p className="text-xs text-slate-400">
                  Identity, phone number, and batch memberships are managed by your LMS administrator.
                </p>
              </div>
            )}

            {role === "student" && activeTab === "learning" && (
              <div className="space-y-4 animate-fadeIn">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70">
                    <p className="text-[11px] font-bold uppercase text-slate-400">Enrolled Courses</p>
                    <p className="text-2xl font-black text-slate-800 mt-1">{summary.enrolledCoursesCount ?? 0}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70">
                    <p className="text-[11px] font-bold uppercase text-slate-400">Completed Courses</p>
                    <p className="text-2xl font-black text-emerald-700 mt-1">{summary.completedCoursesCount ?? 0}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70">
                    <p className="text-[11px] font-bold uppercase text-slate-400">Overall Completion</p>
                    <p className="text-2xl font-black text-[#6C1D5F] mt-1">
                      {Math.round(summary.overallProgressPercent ?? 0)}%
                    </p>
                  </div>
                </div>
                {Array.isArray(dashboard?.courses) && dashboard.courses.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Enrolled Course Progress</h4>
                    {dashboard.courses.map((course) => (
                      <div key={course.courseId} className="p-3 rounded-xl border border-slate-100 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-800 truncate">{course.title}</p>
                          <p className="text-xs text-slate-400">
                            {course.completedLessons} / {course.totalLessons} lessons
                          </p>
                        </div>
                        <span className="text-xs font-bold text-[#6C1D5F] shrink-0">
                          {Math.round(course.progressPercent ?? 0)}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "security" && (
              <div className="space-y-6 animate-fadeIn">
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                        isTemporaryPassword
                          ? "bg-amber-50 border-amber-200 text-amber-700"
                          : "bg-emerald-50 border-emerald-200 text-emerald-700"
                      }`}
                    >
                      {isTemporaryPassword ? <AlertTriangle size={20} /> : <ShieldCheck size={20} />}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-[15px] font-bold text-slate-900">Password &amp; Credential Status</h4>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            isTemporaryPassword
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          }`}
                        >
                          {isTemporaryPassword ? "Password Change Required" : "Password Active"}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-slate-600 leading-relaxed">
                        {isTemporaryPassword
                          ? "Your account currently uses a temporary credential. Update your password in the dedicated security screen before continuing."
                          : "Your account password is active and verified for portal sign-in. Manage password updates in one unified security view."}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11.5px] text-slate-500 pt-1">
                        <Clock size={13} className="shrink-0 text-slate-400" />
                        <span>
                          {lastPasswordUpdated
                            ? `Last updated on ${lastPasswordUpdated}`
                            : "No password update recorded since onboarding"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate("/change-password")}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#6C1D5F] hover:bg-[#521347] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer shrink-0"
                  >
                    <KeyRound size={15} />
                    <span>Manage Password</span>
                    <ArrowRight size={14} />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-slate-200/70 bg-white p-5 space-y-2.5">
                    <h5 className="text-[13px] font-bold text-slate-800">Password Policy &amp; Requirements</h5>
                    <ul className="space-y-1.5 text-[12px] text-slate-600 list-disc pl-4">
                      <li>Minimum 12 characters in length.</li>
                      <li>Must contain both alphabetic letters and numeric digits.</li>
                      <li>Current password verification is enforced for voluntary updates.</li>
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-slate-200/70 bg-white p-5 space-y-2.5">
                    <h5 className="text-[13px] font-bold text-slate-800">Credential Recovery</h5>
                    <p className="text-[12px] text-slate-600 leading-relaxed">
                      Forgot your current password or locked out of your account? Contact your LMS administrator to issue a temporary password reset link or credential reset.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </Tabs>
      </section>
    </div>
  );

  if (role === "admin" || role === "trainer") {
    return <AppLayout>{profileContent}</AppLayout>;
  }

  return profileContent;
}
