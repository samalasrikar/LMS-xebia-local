import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ShieldCheck, Lock, Eye, EyeOff, CheckCircle2, LogOut, ArrowRight, ArrowLeft, Clock } from "lucide-react";
import { toast } from "sonner";
import { ROLE_CONFIG, useAuth } from "@/features/auth/context/AuthContext";
import { Button } from "@/shared/components/ui/button";

function formatUpdatedAt(value) {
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

export default function ChangePassword() {
  const { user, changePassword, logout } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!user || !user.token) {
    return <Navigate to="/login" replace />;
  }

  const isForced = Boolean(user.mustChangePassword);
  const roleKey = (user.role || "student").toLowerCase();
  const profileSecurityRoute =
    roleKey === "admin"
      ? "/admin/profile?tab=security"
      : roleKey === "trainer"
      ? "/trainer/profile?tab=security"
      : "/student/profile?tab=security";
  const lastUpdated = formatUpdatedAt(user.passwordChangedAt);
  const modeLabel = isForced
    ? lastUpdated
      ? "Temporary Reset"
      : "First-Login Setup"
    : "Account Security";
  const hasMinLength = newPassword.length >= 12;
  const hasLetterAndDigit = /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword);
  const matchesConfirm = Boolean(newPassword) && newPassword === confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!isForced && !currentPassword) {
      setError("Current password is required.");
      return;
    }
    if (!hasMinLength) {
      setError("New password must be at least 12 characters long.");
      return;
    }
    if (!hasLetterAndDigit) {
      setError("New password must contain both letters and numbers.");
      return;
    }
    if (!matchesConfirm) {
      setError("New password and confirmation password do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const updatedUser = await changePassword({
        currentPassword: isForced ? null : currentPassword,
        newPassword,
        confirmPassword,
      });
      toast.success(
        isForced
          ? "Password updated successfully. Welcome to Xebia LMS!"
          : "Password updated successfully."
      );
      const updatedRole = (updatedUser.role || roleKey).toLowerCase();
      const destination = isForced
        ? ROLE_CONFIG[updatedRole]?.homeRoute || "/student"
        : updatedRole === "admin"
        ? "/admin/profile?tab=security"
        : updatedRole === "trainer"
        ? "/trainer/profile?tab=security"
        : "/student/profile?tab=security";
      navigate(destination, { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to update password. Please check all password requirements and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f8f7fa] via-white to-[#f0ecf4] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[460px] bg-white border border-slate-200 rounded-2xl shadow-lg p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#6C1D5F] to-[#84117C] text-white flex items-center justify-center shadow-md shadow-[#6C1D5F]/20 shrink-0">
              <ShieldCheck size={22} />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#6C1D5F]/10 text-[#6C1D5F] mb-1">
                {modeLabel}
              </span>
              <h1 className="text-lg font-extrabold text-slate-900 leading-tight">
                {isForced ? "Set Your New Password" : "Manage Password"}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5 [overflow-wrap:anywhere]">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isForced && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => navigate(profileSecurityRoute)}
                className="text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <ArrowLeft size={14} className="mr-1" /> Back to Profile
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <LogOut size={14} className="mr-1" /> Sign Out
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-[#6C1D5F]/20 bg-[#6C1D5F]/5 px-4 py-3 text-[12.5px] text-slate-700 leading-relaxed space-y-1.5">
          <p>
            {isForced
              ? "For your security, please set a new password before continuing. You cannot access courses or assessments while using a temporary password."
              : "Choose a strong, unique password for your Xebia LMS account. Your current password is required to confirm this change."}
          </p>
          {lastUpdated && (
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <Clock size={12} className="text-[#6C1D5F]" /> Last password update: {lastUpdated}
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {!isForced && (
            <div>
              <label
                htmlFor="current-password"
                className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1.5"
              >
                Current Password
              </label>
              <div className="relative">
                <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  id="current-password"
                  type={showCurrent ? "text" : "password"}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password"
                  className="w-full pl-10 pr-11 py-2.5 bg-white border border-slate-300 rounded-xl text-[13px] text-slate-900 focus:border-[#6C1D5F] focus:ring-2 focus:ring-[#6C1D5F]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label={showCurrent ? "Hide current password" : "Show current password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="new-password"
              className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1.5"
            >
              New Password
            </label>
            <div className="relative">
              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                id="new-password"
                type={showNew ? "text" : "password"}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 12 characters"
                className="w-full pl-10 pr-11 py-2.5 bg-white border border-slate-300 rounded-xl text-[13px] text-slate-900 focus:border-[#6C1D5F] focus:ring-2 focus:ring-[#6C1D5F]/15"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label={showNew ? "Hide new password" : "Show new password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1.5"
            >
              Confirm New Password
            </label>
            <div className="relative">
              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                id="confirm-password"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
                className="w-full pl-10 pr-11 py-2.5 bg-white border border-slate-300 rounded-xl text-[13px] text-slate-900 focus:border-[#6C1D5F] focus:ring-2 focus:ring-[#6C1D5F]/15"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? "Hide confirmation password" : "Show confirmation password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <ul className="space-y-1.5 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-3 text-[11.5px] text-slate-600">
            <li className={`flex items-center gap-2 ${hasMinLength ? "text-emerald-700 font-semibold" : ""}`}>
              <CheckCircle2 size={13} className={hasMinLength ? "text-emerald-600" : "text-slate-300"} />
              At least 12 characters long
            </li>
            <li className={`flex items-center gap-2 ${hasLetterAndDigit ? "text-emerald-700 font-semibold" : ""}`}>
              <CheckCircle2 size={13} className={hasLetterAndDigit ? "text-emerald-600" : "text-slate-300"} />
              Includes both letters and numbers
            </li>
            <li className={`flex items-center gap-2 ${matchesConfirm ? "text-emerald-700 font-semibold" : ""}`}>
              <CheckCircle2 size={13} className={matchesConfirm ? "text-emerald-600" : "text-slate-300"} />
              Matches confirmation password &amp; differs from initial or mobile password
            </li>
          </ul>

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#6C1D5F] to-[#84117C] text-white text-[13px] font-bold shadow-lg shadow-[#6C1D5F]/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
          >
            {submitting ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Updating Password...
              </>
            ) : (
              <>
                Change Password &amp; Continue <ArrowRight size={15} />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
