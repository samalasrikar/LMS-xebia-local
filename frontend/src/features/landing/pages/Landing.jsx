import { useState } from "react";
import { Link } from "react-router-dom";
import {
  GraduationCap,
  ArrowRight,
  Shield,
  Award,
  Users,
  BarChart3,
  Layers,
  Sparkles,
  Mail,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/shared/components/ui/dialog";
import { Button } from "@/shared/components/ui/button";

const LEGAL_INFO = {
  privacy: {
    title: "Privacy Policy",
    body: "Xebia LMS processes learner profiles, course enrollments, and assessment telemetry strictly for enterprise training delivery and compliance reporting. Data is encrypted in transit and at rest.",
  },
  terms: {
    title: "Terms of Service",
    body: "Access to Xebia LMS workspaces is provisioned for authorized employees, trainers, and learners. Course content, assessments, and certifications remain the intellectual property of Xebia.",
  },
  support: {
    title: "Contact Support",
    body: "Need assistance with onboarding, SSO access, or course administration? Reach our Enterprise Learning Support desk at enterprise-support@xebia.com or +1 (800) 555-0199.",
  },
};

export default function Landing() {
  const [infoKey, setInfoKey] = useState(null);
  const activeInfo = infoKey ? LEGAL_INFO[infoKey] : null;

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col overflow-x-hidden">
      {/* ── Background Glows ── */}
      <div
        aria-hidden="true"
        className="fixed -top-28 left-[10%] w-[520px] h-[520px] rounded-full pointer-events-none z-0"
        style={{ background: "radial-gradient(circle, rgba(108,29,95,0.06) 0%, transparent 65%)" }}
      />
      <div
        aria-hidden="true"
        className="fixed top-1/4 right-[5%] w-[460px] h-[460px] rounded-full pointer-events-none z-0"
        style={{ background: "radial-gradient(circle, rgba(74,30,71,0.05) 0%, transparent 65%)" }}
      />

      {/* ── Header ── */}
      <header className="sticky top-0 z-50 backdrop-blur-md bg-white/85 border-b border-slate-200/80 px-4 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#6C1D5F] to-[#84117C] flex items-center justify-center shadow-md shadow-[#6C1D5F]/20">
            <GraduationCap size={18} className="text-white" />
          </div>
          <div>
            <div className="text-[15px] font-extrabold text-slate-900 leading-none">Xebia LMS</div>
            <div className="text-[9px] font-bold text-[#84117C] uppercase tracking-wider mt-0.5">
              Enterprise Suite
            </div>
          </div>
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-4 sm:gap-7">
          <a
            href="#features"
            className="hidden sm:inline text-[13px] font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            Features
          </a>
          <a
            href="#impact"
            className="hidden sm:inline text-[13px] font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            Impact
          </a>
          <Link
            to="/login"
            className="px-3.5 sm:px-4 py-2 bg-gradient-to-r from-[#6C1D5F] to-[#84117C] text-white rounded-xl text-[12.5px] sm:text-[13px] font-bold flex items-center gap-1.5 shadow-md shadow-[#6C1D5F]/20 hover:opacity-95 transition-opacity whitespace-nowrap"
          >
            Access Platform <ArrowRight size={13} />
          </Link>
        </nav>
      </header>

      {/* ── Hero Section ── */}
      <main>
        <section className="relative z-10 flex flex-col items-center text-center px-4 sm:px-6 pt-16 sm:pt-24 pb-16 sm:pb-20">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#84117C]/10 border border-[#84117C]/20 text-[11px] font-bold text-[#84117C] uppercase tracking-wider mb-6">
            <Sparkles size={11} /> AI-Powered Training Infrastructure
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-slate-900 tracking-tight leading-[1.1] max-w-[800px] mb-5">
            Empower Your Organization With{" "}
            <span
              style={{
                background: "linear-gradient(135deg, #84117C 0%, #6C1D5F 40%, #01ac9f 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
              }}
            >
              Next-Gen Learning
            </span>
          </h1>

          <p className="text-sm sm:text-[17px] text-slate-600 leading-relaxed max-w-[560px] mb-9">
            The ultimate Enterprise Learning Management System built for high-performance engineering teams.
            Track capabilities, automate certifications, and close skill gaps in real-time.
          </p>

          <div className="flex flex-wrap gap-3 justify-center">
            <Link
              to="/login"
              className="px-6 py-3 bg-gradient-to-r from-[#6C1D5F] to-[#84117C] text-white rounded-xl text-[14px] font-bold flex items-center gap-2 shadow-lg shadow-[#6C1D5F]/25 hover:opacity-95 transition-opacity"
            >
              Launch Platform Portal <ArrowRight size={16} />
            </Link>
            <a
              href="#features"
              className="px-6 py-3 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 hover:text-slate-900 rounded-xl text-[14px] font-semibold transition-colors"
            >
              Learn More
            </a>
          </div>

          {/* Dashboard preview card */}
          <div className="mt-12 sm:mt-16 w-full max-w-[900px] rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center gap-1.5 px-4 py-2.5 bg-slate-50 border-b border-slate-200/80">
              <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <span className="ml-2 text-[11px] text-slate-500 font-mono truncate">
                lms.xebia.com — Executive Dashboard
              </span>
            </div>
            <div className="p-4 sm:p-7 flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { label: "Active Learners", value: "2,845", change: "+14.2% this month", color: "text-[#01ac9f]" },
                  { label: "Hours Logged", value: "48,290h", change: "96.4% completion rate", color: "text-[#84117C]" },
                  { label: "Certifications", value: "1,208", change: "+8% year-over-year", color: "text-amber-600" },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 text-left"
                  >
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      {s.label}
                    </div>
                    <div className="text-2xl sm:text-[28px] font-black text-slate-900 my-1">{s.value}</div>
                    <div className={`text-[11px] font-semibold ${s.color}`}>{s.change}</div>
                  </div>
                ))}
              </div>
              <div className="h-24 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center justify-center px-6 gap-3">
                {[38, 52, 46, 72, 64, 88, 79, 95].map((h, idx) => (
                  <div key={idx} className="flex-1 h-14 bg-slate-200/60 rounded-md flex items-end overflow-hidden">
                    <div
                      className="w-full rounded-md bg-gradient-to-t from-[#6C1D5F] to-[#84117C]/70"
                      style={{ height: `${h}%` }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── Features Grid ── */}
        <section id="features" className="relative z-10 py-16 sm:py-20 px-4 sm:px-6 bg-slate-50/90 border-y border-slate-200/80">
          <div className="max-w-[1100px] mx-auto">
            <div className="text-center mb-12">
              <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-3">
                Full-Spectrum Training Hub
              </h2>
              <p className="text-sm text-slate-600 max-w-[480px] mx-auto leading-relaxed">
                Explore key functional pillars crafted to accelerate enterprise capabilities and maximize returns.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[
                { icon: Users, title: "Comprehensive User Directory", desc: "Track student profiles, assign programs, and monitor milestones inside a fully integrated directory." },
                { icon: BarChart3, title: "Deep Analytics & Insights", desc: "Dive into executive summary, skill gap analytics, training effectiveness, and predictive models." },
                { icon: Layers, title: "Curriculum Builder", desc: "Easily design modules, structure learning blocks, and organize resources in one place." },
                { icon: Award, title: "Certification Tracking", desc: "Issue smart badges, check compliance levels, and verify certified professionals instantly." },
                { icon: Shield, title: "Enterprise Settings", desc: "Manage domain configuration, SMTP parameters, white-label branding, and fine-grained permissions." },
                { icon: Sparkles, title: "App Integrations Ecosystem", desc: "Seamlessly connect Google Meet, Zoom, Slack, Outlook, and GitHub to drive learning workflows." },
              ].map((f) => {
                const Icon = f.icon;
                return (
                  <div
                    key={f.title}
                    className="p-6 rounded-2xl bg-white border border-slate-200/80 hover:border-[#84117C]/30 hover:shadow-md transition-all"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#6C1D5F]/10 border border-[#6C1D5F]/15 flex items-center justify-center mb-4">
                      <Icon size={18} className="text-[#84117C]" />
                    </div>
                    <h3 className="text-[15px] font-bold text-slate-900 mb-2">{f.title}</h3>
                    <p className="text-[13px] text-slate-600 leading-relaxed">{f.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── Impact / Stats Section ── */}
        <section id="impact" className="relative z-10 py-16 sm:py-20 px-4 sm:px-6">
          <div className="max-w-[1100px] mx-auto rounded-2xl p-6 sm:p-10 lg:p-12 bg-gradient-to-br from-[#84117C]/[0.06] via-[#6C1D5F]/[0.04] to-slate-50 border border-[#6C1D5F]/15 flex flex-col lg:flex-row gap-8 lg:gap-12 items-center justify-between">
            <div className="flex-1">
              <span className="inline-block text-[11px] font-bold text-[#01ac9f] bg-[#01ac9f]/10 border border-[#01ac9f]/25 px-3 py-1 rounded-full uppercase tracking-wider mb-4">
                Proven Results
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mb-3">
                Drive Training Return on Investment
              </h2>
              <p className="text-[13.5px] text-slate-600 leading-relaxed max-w-lg">
                We empower industry leaders to upscale workforce skills, track career progression, and monitor team certifications with clean, audit-ready analytics.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 w-full lg:w-auto shrink-0">
              {[
                { value: "40%", label: "Efficiency Jump", color: "text-[#84117C]" },
                { value: "98%", label: "Completion Rate", color: "text-[#01ac9f]" },
                { value: "10k+", label: "Trained Pros", color: "text-amber-600" },
                { value: "200+", label: "Enterprise Clients", color: "text-[#6C1D5F]" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-5 rounded-xl bg-white border border-slate-200/80 text-center shadow-xs"
                >
                  <div className={`text-2xl sm:text-[28px] font-black ${stat.color}`}>{stat.value}</div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-1.5">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="relative z-10 mt-auto px-4 sm:px-8 lg:px-12 py-7 border-t border-slate-200 bg-white flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-md bg-[#6C1D5F] flex items-center justify-center text-[12px] font-extrabold text-white">
            X
          </div>
          <span className="text-[12px] text-slate-600 font-semibold">
            © {new Date().getFullYear()} Xebia Learning System.
          </span>
        </div>
        <div className="flex flex-wrap justify-center gap-5">
          {[
            { key: "privacy", label: "Privacy Policy" },
            { key: "terms", label: "Terms of Service" },
            { key: "support", label: "Contact Support" },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setInfoKey(item.key)}
              className="text-[12px] text-slate-600 hover:text-[#6C1D5F] font-semibold transition-colors bg-transparent border-none cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      </footer>

      <Dialog open={!!activeInfo} onOpenChange={(open) => !open && setInfoKey(null)}>
        <DialogContent className="max-w-md bg-white p-6 rounded-2xl border border-slate-200">
          {activeInfo && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Mail size={16} className="text-[#6C1D5F]" />
                  {activeInfo.title}
                </DialogTitle>
                <DialogDescription className="text-[13px] text-slate-600 leading-relaxed pt-2">
                  {activeInfo.body}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="bg-transparent border-t border-slate-100 pt-3 p-0 -mx-0 -mb-0">
                <Button type="button" variant="outline" onClick={() => setInfoKey(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
