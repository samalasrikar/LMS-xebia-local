import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import AppLayout from "@/app/layouts/AppLayout";
import { Tabs, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { toast } from "sonner";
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
} from "lucide-react";

const MIN_PASSWORD_LENGTH = 12;

export default function StudentProfile() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, changePassword } = useAuth();

  const role = (() => {
    if (pathname.startsWith("/admin")) return "admin";
    if (pathname.startsWith("/trainer")) return "trainer";
    return user?.role?.toLowerCase() || "student";
  })();

  const [activeTab, setActiveTab] = useState("general");
  const [dashboard, setDashboard] = useState(null);
  const [passwordForm, setPasswordForm] = useState({
    current: "",
    next: "",
    confirm: "",
  });
  const [submittingPwd, setSubmittingPwd] = useState(false);

  useEffect(() => {
    setActiveTab("general");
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

  const displayName = user?.name || "User";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "U";

  const roleLabel =
    role === "admin" ? "Administrator" : role === "trainer" ? "Trainer" : "Learner";

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!passwordForm.current || !passwordForm.next || !passwordForm.confirm) {
      toast.error("Please fill in all password fields.");
      return;
    }
    if (passwordForm.next.length < MIN_PASSWORD_LENGTH) {
      toast.error(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (passwordForm.next !== passwordForm.confirm) {
      toast.error("New password and confirmation do not match.");
      return;
    }

    setSubmittingPwd(true);
    try {
      await changePassword({
        currentPassword: passwordForm.current,
        newPassword: passwordForm.next,
        confirmPassword: passwordForm.confirm,
      });
      toast.success("Password updated successfully.");
      setPasswordForm({ current: "", next: "", confirm: "" });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update password.");
    } finally {
      setSubmittingPwd(false);
    }
  };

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
      : [
          {
            label: "Role",
            value: roleLabel,
            icon: ShieldCheck,
            bg: "bg-[#6C1D5F]/5",
            text: "text-[#6C1D5F]",
            border: "border-[#6C1D5F]/10",
          },
          {
            label: "Account ID",
            value: user?.userId || user?.id || "-",
            icon: User,
            bg: "bg-teal-50",
            text: "text-teal-600",
            border: "border-teal-100",
          },
          {
            label: "Department",
            value: user?.department || "LMS Platform",
            icon: Layers,
            bg: "bg-orange-50",
            text: "text-orange-600",
            border: "border-orange-100",
          },
        ];

  const profileContent = (
    <div className="max-w-[1000px] w-full mx-auto px-4 sm:px-6 md:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8 animate-fadeIn">
      <section className="flex flex-col md:flex-row items-center md:items-start gap-8 bg-white p-6 md:p-8 rounded-3xl border border-slate-200/70 shadow-sm relative overflow-hidden">
        <div className="w-24 h-24 md:w-28 md:h-28 rounded-full bg-[#6C1D5F] text-white flex items-center justify-center text-3xl font-black shrink-0 shadow-md">
          {initials}
        </div>

        <div className="flex-1 text-center md:text-left space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-center md:justify-start gap-2.5">
            <h1 className="text-2xl md:text-3xl font-black text-slate-800 tracking-tight leading-tight">
              {displayName}
            </h1>
            <span className="px-3 py-0.5 bg-[#84117C]/10 border border-[#84117C]/20 text-[#84117C] rounded-full text-[10px] font-black uppercase tracking-wider w-fit mx-auto md:mx-0">
              {roleLabel}
            </span>
          </div>
          <p className="text-[12.5px] text-slate-500 font-semibold">
            {user?.email || user?.phoneNumber || "Authenticated LMS Account"}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-left">
            <div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Account ID</p>
              <p className="text-[12.5px] font-bold text-slate-800 mt-0.5">{user?.userId || user?.id || "-"}</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Phone Number</p>
              <p className="text-[12.5px] font-bold text-slate-800 mt-0.5">{user?.phoneNumber || "Not set"}</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Department</p>
              <p className="text-[12.5px] font-bold text-slate-800 mt-0.5">{user?.department || "General"}</p>
            </div>
          </div>
        </div>
      </section>

      <section className={`grid grid-cols-2 ${statsList.length >= 4 ? "md:grid-cols-4" : "md:grid-cols-3"} gap-4`}>
        {statsList.map((stat, index) => {
          const IconComponent = stat.icon;
          return (
            <div
              key={index}
              className="bg-white p-4.5 rounded-2xl border border-slate-200/70 shadow-sm flex flex-col justify-between h-[110px]"
            >
              <div className={`w-8 h-8 rounded-lg ${stat.bg} ${stat.text} flex items-center justify-center border ${stat.border}`}>
                <IconComponent size={15} />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{stat.label}</p>
                <p className="text-lg font-black text-slate-800 truncate">{stat.value}</p>
              </div>
            </div>
          );
        })}
      </section>

      <section className="bg-white rounded-3xl border border-slate-200/70 overflow-hidden shadow-sm">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList variant="line" className="w-full justify-start border-b border-slate-100 rounded-none px-6 bg-slate-50/50 gap-2 h-14 overflow-x-auto whitespace-nowrap">
            <TabsTrigger value="general" className="data-active:text-[#6C1D5F] data-active:border-[#6C1D5F] after:bg-[#6C1D5F] py-4 px-4 font-bold text-[13px] border-none shadow-none bg-transparent">
              <User size={15} /> Account Details
            </TabsTrigger>
            {role === "student" && (
              <TabsTrigger value="learning" className="data-active:text-[#6C1D5F] data-active:border-[#6C1D5F] after:bg-[#6C1D5F] py-4 px-4 font-bold text-[13px] border-none shadow-none bg-transparent">
                <GraduationCap size={15} /> Enrolment Summary
              </TabsTrigger>
            )}
            <TabsTrigger value="account" className="data-active:text-[#6C1D5F] data-active:border-[#6C1D5F] after:bg-[#6C1D5F] py-4 px-4 font-bold text-[13px] border-none shadow-none bg-transparent">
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

            {activeTab === "account" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 animate-fadeIn">
                <form onSubmit={handlePasswordSubmit} className="space-y-4">
                  <h4 className="text-[15px] font-bold text-slate-800 pb-2 border-b border-slate-100">Change Password</h4>
                  <div className="space-y-1.5">
                    <label htmlFor="prof-curr-pwd" className="text-[11.5px] font-black uppercase text-slate-500 tracking-wider">Current Password</label>
                    <input
                      id="prof-curr-pwd"
                      type="password"
                      value={passwordForm.current}
                      onChange={(e) => setPasswordForm((p) => ({ ...p, current: e.target.value }))}
                      placeholder="Enter current password"
                      className="w-full bg-slate-50/50 border border-slate-200 rounded-xl px-4 py-2.5 text-[13px] focus:outline-none focus:border-[#6C1D5F]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="prof-new-pwd" className="text-[11.5px] font-black uppercase text-slate-500 tracking-wider">New Password</label>
                    <input
                      id="prof-new-pwd"
                      type="password"
                      value={passwordForm.next}
                      onChange={(e) => setPasswordForm((p) => ({ ...p, next: e.target.value }))}
                      placeholder={`Minimum ${MIN_PASSWORD_LENGTH} characters`}
                      className="w-full bg-slate-50/50 border border-slate-200 rounded-xl px-4 py-2.5 text-[13px] focus:outline-none focus:border-[#6C1D5F]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="prof-conf-pwd" className="text-[11.5px] font-black uppercase text-slate-500 tracking-wider">Confirm New Password</label>
                    <input
                      id="prof-conf-pwd"
                      type="password"
                      value={passwordForm.confirm}
                      onChange={(e) => setPasswordForm((p) => ({ ...p, confirm: e.target.value }))}
                      placeholder="Re-enter new password"
                      className="w-full bg-slate-50/50 border border-slate-200 rounded-xl px-4 py-2.5 text-[13px] focus:outline-none focus:border-[#6C1D5F]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingPwd}
                    className="bg-[#6C1D5F] hover:bg-[#521347] disabled:opacity-60 text-white px-6 py-2.5 rounded-xl text-[12px] font-bold transition-all cursor-pointer"
                  >
                    {submittingPwd ? "Updating..." : "Update Password"}
                  </button>
                </form>

                <div className="space-y-4">
                  <h4 className="text-[15px] font-bold text-slate-800 pb-2 border-b border-slate-100">Password Setup Page</h4>
                  <p className="text-sm text-slate-500 leading-relaxed">
                    You can also open the dedicated password setup screen to update your credentials at any time.
                    Forgot your password? Contact your LMS administrator to issue a temporary password reset.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate("/change-password")}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                  >
                    <KeyRound size={15} /> Open Password Setup Screen
                  </button>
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
