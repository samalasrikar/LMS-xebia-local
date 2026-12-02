import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  GraduationCap,
  ArrowLeft,
  ArrowRight,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Shield,
  Users,
  Briefcase,
  BookOpen,
  CheckCircle2,
  Sparkles,
  KeyRound,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth, isPathAllowedForRole } from "@/features/auth/context/AuthContext";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/shared/components/ui/dialog";
import { Button } from "@/shared/components/ui/button";

/* ─── Demo credentials (unchanged) ─── */
const DEMO_CREDS = {
  admin:   { email: "admin@xebia.com",   password: "Xebia@2024", role: "admin",   label: "Admin Console",     route: "/admin" },
  trainer: { email: "trainer@xebia.com", password: "Xebia@2024", role: "trainer", label: "Trainer Workspace",  route: "/trainer" },
  student: { email: "student@xebia.com", password: "Xebia@2024", role: "student", label: "Student Portal",     route: "/student" },
  manager: { email: "manager@xebia.com", password: "Xebia@2024", role: "manager", label: "Manager Console",    route: "/manager" },
};

const CARD_META = [
  { key: "admin",   icon: Shield,    accentClass: "text-[#6C1D5F] bg-[#6C1D5F]/10 border-[#6C1D5F]/20", activeClass: "bg-[#6C1D5F]/10 border-[#6C1D5F]/40" },
  { key: "trainer", icon: BookOpen,  accentClass: "text-[#84117C] bg-[#84117C]/10 border-[#84117C]/20", activeClass: "bg-[#84117C]/10 border-[#84117C]/40" },
  { key: "manager", icon: Briefcase, accentClass: "text-[#84117C] bg-[#84117C]/10 border-[#84117C]/20", activeClass: "bg-[#84117C]/10 border-[#84117C]/40" },
  { key: "student", icon: Users,     accentClass: "text-[#01ac9f] bg-[#01ac9f]/10 border-[#01ac9f]/25", activeClass: "bg-[#01ac9f]/10 border-[#01ac9f]/40" },
];

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { loginWithCredentials } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("student");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeCard, setActiveCard] = useState(null);

  // Forgot password dialog
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetSending, setResetSending] = useState(false);

  const fromPath = location.state?.from;

  const doLogin = async (loginEmail, loginPassword) => {
    setLoading(true);
    setError("");
    try {
      const sessionUser = await loginWithCredentials(loginEmail.trim().toLowerCase(), loginPassword);
      const roleKey = sessionUser.role || "student";
      const defaultRoute = sessionUser.homeRoute || DEMO_CREDS[roleKey]?.route || "/student";
      const target = fromPath && isPathAllowedForRole(fromPath, roleKey) ? fromPath : defaultRoute;
      toast.success(`Signed in to ${sessionUser.label || DEMO_CREDS[roleKey]?.label || "LMS"}`);
      navigate(target, { replace: true });
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        (err.isBlockedOrNetwork
          ? "Unable to reach authentication server. Please verify backend is running."
          : "Invalid credentials. Please check your email and password.");
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = (type) => {
    const cred = DEMO_CREDS[type];
    setActiveCard(type);
    setEmail(cred.email);
    setPassword(cred.password);
    setRole(cred.role);
    doLogin(cred.email, cred.password);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Please enter both email and password.");
      return;
    }
    doLogin(email, password);
  };

  const handleResetPassword = (e) => {
    e.preventDefault();
    if (!resetEmail.trim()) return;
    setResetSending(true);
    setTimeout(() => {
      setResetSending(false);
      setForgotOpen(false);
      toast.success(`Password reset instructions sent to ${resetEmail.trim()}`);
      setResetEmail("");
    }, 500);
  };

  const submitGradient =
    role === "admin"
      ? "bg-gradient-to-r from-[#6C1D5F] to-[#84117C] shadow-[#6C1D5F]/25"
      : role === "manager" || role === "trainer"
      ? "bg-gradient-to-r from-[#84117C] to-[#a8249f] shadow-[#84117C]/20"
      : "bg-gradient-to-r from-[#009e92] to-[#01ac9f] shadow-[#01ac9f]/20";

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-white text-slate-900">
      {/* ════════════════ LEFT PANEL (Desktop & Tablet) ════════════════ */}
      <aside className="hidden md:flex flex-col justify-between p-10 lg:p-12 w-[45%] min-w-[340px] max-w-[580px] bg-gradient-to-br from-[#f8f7fa] via-[#f0ecf4] to-[#e8e0ec] border-r border-slate-200/80 relative overflow-hidden shrink-0">
        <div
          aria-hidden="true"
          className="absolute -top-20 -right-20 w-80 h-80 rounded-full pointer-events-none"
          style={{ background: "radial-gradient(circle, rgba(132,17,124,0.1) 0%, transparent 70%)" }}
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-16 -left-16 w-64 h-64 rounded-full pointer-events-none"
          style={{ background: "radial-gradient(circle, rgba(1,172,159,0.08) 0%, transparent 70%)" }}
        />

        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 text-[13px] font-semibold transition-colors relative w-fit"
        >
          <ArrowLeft size={15} /> Back to Home
        </Link>

        <div className="relative my-auto py-8">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#6C1D5F] to-[#84117C] flex items-center justify-center mb-7 shadow-lg shadow-[#6C1D5F]/25">
            <GraduationCap size={26} className="text-white" />
          </div>
          <h2 className="text-2xl lg:text-3xl font-extrabold text-slate-900 leading-tight tracking-tight mb-4">
            Elevating Capabilities<br />Across Engineering Teams
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed max-w-sm">
            Access personalized training tracks, monitor learning investments, and manage corporate capabilities from one powerful hub.
          </p>

          <ul className="flex flex-col gap-2.5 mt-8">
            {["AI-Powered Learning Paths", "Real-Time Skill Analytics", "Certification Management"].map((f) => (
              <li key={f} className="flex items-center gap-2.5 text-[13px] text-slate-700 font-medium">
                <span className="w-5 h-5 rounded-md bg-[#01ac9f]/10 border border-[#01ac9f]/25 flex items-center justify-center shrink-0">
                  <CheckCircle2 size={13} className="text-[#01ac9f]" />
                </span>
                {f}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-[11px] text-slate-500 relative">
          © {new Date().getFullYear()} Xebia Learning System. All rights reserved.
        </p>
      </aside>

      {/* ════════════════ RIGHT PANEL ════════════════ */}
      <main className="flex-1 flex items-center justify-center px-5 py-8 sm:px-8 bg-white relative overflow-y-auto">
        <div className="w-full max-w-[440px] relative">
          {/* Mobile back link */}
          <div className="flex items-center justify-between md:hidden mb-6">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 text-[13px] font-semibold"
            >
              <ArrowLeft size={15} /> Back to Home
            </Link>
          </div>

          {/* Brand */}
          <div className="flex items-center gap-2.5 mb-7">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#6C1D5F] to-[#84117C] flex items-center justify-center shrink-0">
              <GraduationCap size={18} className="text-white" />
            </div>
            <div>
              <div className="text-[15px] font-extrabold text-slate-900 leading-none">Xebia LMS</div>
              <div className="text-[9.5px] font-bold text-[#84117C] uppercase tracking-widest mt-1">
                Enterprise Suite
              </div>
            </div>
          </div>

          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight mb-1.5">Welcome Back</h1>
          <p className="text-[13px] text-slate-500 mb-6">Sign in to access your learning portal</p>

          {/* ── Quick Access Cards ── */}
          <div className="mb-6">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2.5">
              <Sparkles size={12} className="text-[#84117C]" />
              Quick Access
            </div>
            <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 gap-2.5">
              {CARD_META.map(({ key, icon: Icon, accentClass, activeClass }) => {
                const cred = DEMO_CREDS[key];
                const isActive = activeCard === key;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={loading}
                    onClick={() => handleQuickLogin(key)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-60 ${
                      isActive
                        ? activeClass
                        : "bg-slate-50/80 border-slate-200 hover:bg-white hover:border-[#6C1D5F]/30 hover:shadow-sm"
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-lg border flex items-center justify-center mb-2.5 ${accentClass}`}>
                      <Icon size={15} />
                    </div>
                    <div className="text-[12px] font-bold text-slate-900 truncate">{cred.label}</div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">{cred.email}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Divider */}
          <div className="flex items-center gap-3 mb-5">
            <div className="flex-1 h-px bg-slate-200" />
            <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider shrink-0">
              Or sign in manually
            </span>
            <div className="flex-1 h-px bg-slate-200" />
          </div>

          {/* ── Form ── */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            {/* Role selector */}
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                Login Profile
              </span>
              <div
                role="radiogroup"
                aria-label="Login Profile"
                className="grid grid-cols-2 sm:grid-cols-4 gap-1 bg-slate-100 border border-slate-200 rounded-xl p-1"
              >
                {["student", "trainer", "manager", "admin"].map((r) => {
                  const isSelected = role === r;
                  const activeBg =
                    r === "student"
                      ? "bg-[#01ac9f] text-white shadow-sm"
                      : r === "admin"
                      ? "bg-[#6C1D5F] text-white shadow-sm"
                      : "bg-[#84117C] text-white shadow-sm";
                  const label = r.charAt(0).toUpperCase() + r.slice(1);
                  return (
                    <button
                      key={r}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => {
                        setRole(r);
                        setEmail(DEMO_CREDS[r].email);
                        setPassword(DEMO_CREDS[r].password);
                        setError("");
                      }}
                      className={`py-2 px-2 rounded-lg text-[12px] font-bold transition-all cursor-pointer ${
                        isSelected ? activeBg : "bg-transparent text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Email */}
            <div>
              <label
                htmlFor="login-email"
                className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={DEMO_CREDS[role]?.email}
                  className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-[13px] text-slate-900 placeholder:text-slate-400 focus:border-[#6C1D5F] focus:ring-2 focus:ring-[#6C1D5F]/15 transition-all"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label
                  htmlFor="login-password"
                  className="text-[11px] font-bold text-slate-600 uppercase tracking-wider"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email);
                    setForgotOpen(true);
                  }}
                  className="text-[11.5px] font-semibold text-[#84117C] hover:underline bg-transparent border-none p-0 cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-11 py-2.5 bg-white border border-slate-300 rounded-xl text-[13px] text-slate-900 placeholder:text-slate-400 focus:border-[#6C1D5F] focus:ring-2 focus:ring-[#6C1D5F]/15 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-500 hover:text-slate-800 bg-transparent border-none cursor-pointer"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Error */}
            {error && (
              <div
                role="alert"
                className="text-[12.5px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 font-medium"
              >
                {error}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className={`w-full py-3 px-4 rounded-xl text-[13px] font-bold text-white shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed ${submitGradient}`}
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Authenticating...
                </>
              ) : (
                <>
                  Access Account <ArrowRight size={15} />
                </>
              )}
            </button>
          </form>
        </div>
      </main>

      {/* Forgot Password Modal */}
      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="max-w-[420px] bg-white rounded-2xl border border-slate-200 p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5 text-base font-bold text-slate-900">
              <div className="w-9 h-9 rounded-lg bg-[#6C1D5F]/10 text-[#6C1D5F] flex items-center justify-center shrink-0">
                <KeyRound size={18} />
              </div>
              <span>Reset Your Password</span>
            </DialogTitle>
            <DialogDescription className="text-[12.5px] text-slate-500 pt-1">
              Enter your registered Xebia LMS email address and we will send password recovery instructions.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="space-y-4 pt-2">
            <div>
              <label htmlFor="reset-email" className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1.5">
                Work Email
              </label>
              <input
                id="reset-email"
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="name@xebia.com"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-[13px] text-slate-900 focus:border-[#6C1D5F] focus:ring-2 focus:ring-[#6C1D5F]/15"
              />
            </div>
            <DialogFooter className="bg-transparent border-t border-slate-100 pt-4 -mx-0 -mb-0 p-0">
              <Button type="button" variant="outline" onClick={() => setForgotOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={resetSending}
                className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white"
              >
                {resetSending ? "Sending..." : "Send Reset Link"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
