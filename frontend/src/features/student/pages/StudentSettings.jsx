import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import {
  Palette,
  Bell,
  Eye,
  Download,
  Shield,
  Moon,
  Sun,
  Laptop,
  HelpCircle,
  Save,
  Check,
  ChevronRight,
  Lock,
  Trash2,
  MessageCircle,
  Mail,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/shared/components/ui/dialog";

// ─── Reusable toggle switch ────────────────────────────────────────────────────
function Toggle({ checked, onChange }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer border-none outline-none flex-shrink-0 ${
        checked ? "bg-[#6C1D5F]" : "bg-slate-200"
      }`}
    >
      <div
        className={`bg-white w-5 h-5 rounded-full shadow transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

// ─── Reusable save footer ──────────────────────────────────────────────────────
function SaveBar({ onSave, saved }) {
  return (
    <div className="flex justify-end pt-4 border-t border-slate-100">
      <button
        onClick={onSave}
        className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-[12.5px] font-bold transition-all cursor-pointer border-none outline-none shadow-sm ${
          saved
            ? "bg-emerald-500 text-white shadow-emerald-500/20"
            : "bg-[#6C1D5F] hover:bg-[#521347] text-white shadow-[#6C1D5F]/20"
        }`}
      >
        {saved ? <Check size={14} /> : <Save size={14} />}
        {saved ? "Saved!" : "Save Settings"}
      </button>
    </div>
  );
}

// ─── Clear Cache Confirm Modal ─────────────────────────────────────────────────
function ClearCacheModal({ onClose, onConfirm }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="sm" className="bg-white rounded-2xl border border-slate-200 p-6 gap-4">
        <DialogHeader className="flex flex-row items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center shrink-0">
            <AlertTriangle size={18} className="text-rose-500" />
          </div>
          <div className="min-w-0">
            <DialogTitle className="font-black text-[15px] text-slate-800">Clear Offline Cache?</DialogTitle>
            <DialogDescription className="text-[12px] text-slate-500 mt-1 leading-relaxed">
              This will delete all locally stored course files (452 MB). You'll need to re-download content to access it offline.
            </DialogDescription>
          </div>
        </DialogHeader>
        <DialogFooter className="pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-[12px] font-bold hover:bg-slate-50 transition cursor-pointer outline-none"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-[12px] font-bold transition cursor-pointer border-none outline-none shadow-sm shadow-rose-500/20"
          >
            Clear Cache
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────────
export default function StudentSettings() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab]         = useState("appearance");
  const [theme, setTheme]                 = useState("light");
  const [showClearModal, setShowClearModal] = useState(false);
  const [cacheCleared, setCacheCleared]   = useState(false);
  const [savedTab, setSavedTab]           = useState(null);

  const [notifSettings, setNotifSettings] = useState({
    emailNotif:    true,
    pushNotif:     false,
    chatNotif:     true,
  });

  const [appearSettings, setAppearSettings] = useState({
    highContrast: false,
    largeText:    false,
  });

  const [downloadSettings, setDownloadSettings] = useState({
    autoDownload: true,
  });

  const [securitySettings, setSecuritySettings] = useState({
    twoFactor:        false,
    loginAlerts:      true,
    sessionTimeout:   true,
  });

  // ── Helpers ──
  function toggleNotif(key)     { setNotifSettings(p    => ({ ...p,    [key]: !p[key] }));    setSavedTab(null); }
  function toggleAppear(key)    { setAppearSettings(p   => ({ ...p,   [key]: !p[key] }));    setSavedTab(null); }
  function toggleDownload(key)  { setDownloadSettings(p => ({ ...p, [key]: !p[key] }));  setSavedTab(null); }
  function toggleSecurity(key)  { setSecuritySettings(p => ({ ...p, [key]: !p[key] }));  setSavedTab(null); }

  function handleSave(tab) {
    setSavedTab(tab);
    toast.success("Settings saved successfully");
    setTimeout(() => setSavedTab(null), 2500);
  }

  function handleClearCache() {
    setShowClearModal(false);
    setCacheCleared(true);
    toast.success("Offline cache cleared — 452 MB freed");
  }

  const TABS = [
    { value: "appearance",   label: "Appearance & Access",   icon: Palette },
    { value: "notifications",label: "Notifications & Alerts", icon: Bell },
    { value: "downloads",    label: "Downloads & Storage",    icon: Download },
    { value: "security",     label: "Security & Privacy",     icon: Shield },
    { value: "help",         label: "Help & Support",         icon: HelpCircle },
  ];

  return (
    <>
      {showClearModal && (
        <ClearCacheModal
          onClose={() => setShowClearModal(false)}
          onConfirm={handleClearCache}
        />
      )}

      <div className="max-w-[1000px] w-full mx-auto space-y-6 animate-fadeIn">
        {/* ── Page Header ── */}
        <div>
          <h2 className="text-2xl font-black text-slate-800 tracking-tight">Settings</h2>
          <p className="text-[13px] text-slate-400 mt-1">Manage your account preferences and application experience.</p>
        </div>

        <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setSavedTab(null); }} orientation="vertical" className="flex flex-col lg:flex-row gap-8 w-full">
          {/* ── Left Nav ── */}
          <div className="w-full lg:w-60 shrink-0">
            <TabsList className="flex lg:flex-col gap-1.5 overflow-x-auto pb-3 lg:pb-0 bg-transparent border-none w-full h-auto p-0">
              {TABS.map(({ value, label, icon: Icon }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="flex items-center justify-start gap-3 px-4 py-3 rounded-xl font-bold text-[12.5px] transition-all border-none shadow-none cursor-pointer data-[state=active]:bg-[#6C1D5F]/10 data-[state=active]:text-[#6C1D5F] text-slate-500 hover:bg-slate-100 w-full whitespace-nowrap"
                >
                  <Icon size={16} /> {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {/* ── Right Panel ── */}
          <div className="flex-1 space-y-6">

            {/* ──── Appearance ──── */}
            {activeTab === "appearance" && (
              <div className="bg-white rounded-3xl p-6 lg:p-8 border border-slate-200/70 shadow-sm space-y-8 animate-fadeIn">
                {/* Theme */}
                <div className="space-y-4">
                  <div>
                    <h3 className="font-bold text-[14.5px] text-slate-800">Theme Mode</h3>
                    <p className="text-[11.5px] text-slate-400">Choose your preferred visual style.</p>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { id: "light",  label: "Light Mode",  Icon: Sun },
                      { id: "dark",   label: "Dark Mode",   Icon: Moon },
                      { id: "system", label: "System Auto", Icon: Laptop },
                    ].map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        onClick={() => { setTheme(id); setSavedTab(null); }}
                        className={`flex flex-col items-center gap-2 p-4 rounded-2xl border transition-all cursor-pointer bg-white outline-none ${
                          theme === id
                            ? "border-[#6C1D5F] bg-[#6C1D5F]/5 text-[#6C1D5F] font-bold"
                            : "border-slate-200 hover:border-slate-300 text-slate-500"
                        }`}
                      >
                        <Icon size={18} />
                        <span className="text-[11.5px]">{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Accessibility */}
                <div className="space-y-4 pt-6 border-t border-slate-100">
                  <div>
                    <h3 className="font-bold text-[14.5px] text-slate-800">Accessibility</h3>
                    <p className="text-[11.5px] text-slate-400">Optimize the interface for readability.</p>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {[
                      { key: "highContrast", label: "High Contrast Mode", desc: "Increases visual contrast between text and background elements." },
                      { key: "largeText",    label: "Larger Font Sizes",   desc: "Scale up text sizes to aid reading comfort." },
                    ].map(({ key, label, desc }) => (
                      <div key={key} className="flex items-center justify-between py-4">
                        <div>
                          <h4 className="text-[13px] font-bold text-slate-700">{label}</h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">{desc}</p>
                        </div>
                        <Toggle checked={appearSettings[key]} onChange={() => toggleAppear(key)} />
                      </div>
                    ))}
                  </div>
                </div>

                <SaveBar onSave={() => handleSave("appearance")} saved={savedTab === "appearance"} />
              </div>
            )}

            {/* ──── Notifications ──── */}
            {activeTab === "notifications" && (
              <div className="bg-white rounded-3xl p-6 lg:p-8 border border-slate-200/70 shadow-sm space-y-6 animate-fadeIn">
                <div>
                  <h3 className="font-bold text-[14.5px] text-slate-800">Notification Preferences</h3>
                  <p className="text-[11.5px] text-slate-400">Configure how and when you receive portal updates.</p>
                </div>
                <div className="divide-y divide-slate-100">
                  {[
                    { key: "emailNotif", label: "Email Notifications",      desc: "Receive digests and deadline reminders in your mailbox." },
                    { key: "pushNotif",  label: "Browser Push Alerts",       desc: "Instant popup alerts when grades or modules are published." },
                    { key: "chatNotif",  label: "AI Companion Notifications", desc: "Receive hints and interactive reminders from your study buddy." },
                  ].map(({ key, label, desc }) => (
                    <div key={key} className="flex items-center justify-between py-4">
                      <div>
                        <h4 className="text-[13px] font-bold text-slate-700">{label}</h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">{desc}</p>
                      </div>
                      <Toggle checked={notifSettings[key]} onChange={() => toggleNotif(key)} />
                    </div>
                  ))}
                </div>
                <SaveBar onSave={() => handleSave("notifications")} saved={savedTab === "notifications"} />
              </div>
            )}

            {/* ──── Downloads ──── */}
            {activeTab === "downloads" && (
              <div className="bg-white rounded-3xl p-6 lg:p-8 border border-slate-200/70 shadow-sm space-y-6 animate-fadeIn">
                <div>
                  <h3 className="font-bold text-[14.5px] text-slate-800">Offline Storage Settings</h3>
                  <p className="text-[11.5px] text-slate-400">Configure file cache limits and download behaviors.</p>
                </div>
                <div className="divide-y divide-slate-100">
                  <div className="flex items-center justify-between py-4">
                    <div>
                      <h4 className="text-[13px] font-bold text-slate-700">Pre-download Reading Material</h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">Automatically sync class PDFs when enrolling in a new module.</p>
                    </div>
                    <Toggle checked={downloadSettings.autoDownload} onChange={() => toggleDownload("autoDownload")} />
                  </div>

                  <div className="py-5 space-y-3.5">
                    <div className="flex justify-between items-center text-[12.5px] font-bold text-slate-700">
                      <span>Cache Storage Usage</span>
                      <span className="text-[#6C1D5F]">{cacheCleared ? "0 MB / 2 GB limit" : "452 MB / 2 GB limit"}</span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#6C1D5F] rounded-full transition-all duration-700"
                        style={{ width: cacheCleared ? "0%" : "22%" }}
                      />
                    </div>
                    <button
                      onClick={() => !cacheCleared && setShowClearModal(true)}
                      disabled={cacheCleared}
                      className={`px-4 py-2 border rounded-xl text-[11.5px] font-bold transition-all cursor-pointer outline-none ${
                        cacheCleared
                          ? "border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed"
                          : "border-slate-200 hover:border-rose-500 hover:bg-rose-50 text-slate-600 hover:text-rose-600 bg-white"
                      }`}
                    >
                      {cacheCleared ? "Cache Cleared ✓" : "Clear Offline Cache"}
                    </button>
                  </div>
                </div>
                <SaveBar onSave={() => handleSave("downloads")} saved={savedTab === "downloads"} />
              </div>
            )}

            {/* ──── Security ──── */}
            {activeTab === "security" && (
              <div className="bg-white rounded-3xl p-6 lg:p-8 border border-slate-200/70 shadow-sm space-y-6 animate-fadeIn">
                <div>
                  <h3 className="font-bold text-[14.5px] text-slate-800">Security & Privacy</h3>
                  <p className="text-[11.5px] text-slate-400">Manage access controls and account security preferences.</p>
                </div>
                <div className="divide-y divide-slate-100">
                  {[
                    { key: "twoFactor",      label: "Two-Factor Authentication", desc: "Require a verification code on every new login." },
                    { key: "loginAlerts",    label: "Login Activity Alerts",      desc: "Get notified when a new device or location logs in." },
                    { key: "sessionTimeout", label: "Auto Session Timeout",       desc: "Automatically log out after 30 minutes of inactivity." },
                  ].map(({ key, label, desc }) => (
                    <div key={key} className="flex items-center justify-between py-4">
                      <div>
                        <h4 className="text-[13px] font-bold text-slate-700">{label}</h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">{desc}</p>
                      </div>
                      <Toggle checked={securitySettings[key]} onChange={() => toggleSecurity(key)} />
                    </div>
                  ))}

                  {/* Manage Password */}
                  <div className="py-4">
                    <button
                      type="button"
                      onClick={() => navigate("/change-password")}
                      className="flex items-center justify-between w-full group cursor-pointer bg-transparent border-none outline-none"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500">
                          <Lock size={15} />
                        </div>
                        <div className="text-left">
                          <h4 className="text-[13px] font-bold text-slate-700">Manage Password</h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">Open unified password settings to update your login credentials</p>
                        </div>
                      </div>
                      <ChevronRight size={16} className="text-slate-400 group-hover:text-slate-600 transition-colors" />
                    </button>
                  </div>

                  {/* Delete Account */}
                  <div className="py-4">
                    <button
                      onClick={() => toast.error("Please contact support to delete your account.")}
                      className="flex items-center gap-3 text-rose-500 hover:text-rose-600 cursor-pointer bg-transparent border-none outline-none transition-colors"
                    >
                      <Trash2 size={15} />
                      <span className="text-[12.5px] font-bold">Delete My Account</span>
                    </button>
                  </div>
                </div>
                <SaveBar onSave={() => handleSave("security")} saved={savedTab === "security"} />
              </div>
            )}

            {/* ──── Help & Support ──── */}
            {activeTab === "help" && (
              <div className="space-y-4 animate-fadeIn">
                {/* Quick Actions */}
                <div className="bg-white rounded-3xl p-6 lg:p-8 border border-slate-200/70 shadow-sm space-y-4">
                  <div>
                    <h3 className="font-bold text-[14.5px] text-slate-800">Help & Support</h3>
                    <p className="text-[11.5px] text-slate-400">Get in touch or browse resources.</p>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {[
                      {
                        icon: MessageCircle,
                        label: "Live Chat Support",
                        desc: "Talk to our support team in real time",
                        bg: "bg-[#6C1D5F]/5 text-[#6C1D5F]",
                        action: () => toast.info("Opening live chat…"),
                      },
                      {
                        icon: Mail,
                        label: "Email Support",
                        desc: "support@xebia-lms.com",
                        bg: "bg-blue-50 text-blue-600",
                        action: () => toast.info("Composing email to support@xebia-lms.com"),
                      },
                      {
                        icon: HelpCircle,
                        label: "FAQs & Knowledge Base",
                        desc: "Browse common questions and guides",
                        bg: "bg-amber-50 text-amber-600",
                        action: () => toast.info("Opening knowledge base…"),
                      },
                      {
                        icon: ExternalLink,
                        label: "Video Tutorials",
                        desc: "Step-by-step walkthrough videos",
                        bg: "bg-emerald-50 text-emerald-600",
                        action: () => toast.info("Opening video tutorials…"),
                      },
                    ].map(({ icon: Icon, label, desc, bg, action }) => (
                      <button
                        key={label}
                        onClick={action}
                        className="flex items-start gap-3.5 p-4 rounded-2xl border border-slate-200 hover:border-slate-300 hover:shadow-sm transition-all cursor-pointer bg-white text-left outline-none group"
                      >
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${bg}`}>
                          <Icon size={16} />
                        </div>
                        <div>
                          <h4 className="text-[12.5px] font-bold text-slate-700 group-hover:text-slate-900 transition-colors">{label}</h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">{desc}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Report a Problem */}
                <div className="bg-white rounded-3xl p-6 lg:p-8 border border-slate-200/70 shadow-sm space-y-4">
                  <div>
                    <h3 className="font-bold text-[14.5px] text-slate-800">Report a Problem</h3>
                    <p className="text-[11.5px] text-slate-400">Tell us what went wrong and we'll look into it.</p>
                  </div>
                  <ReportProblemForm />
                </div>

                {/* App version */}
                <div className="text-center text-[11px] text-slate-400 py-2">
                  LMS Xebia Portal • Version 2.4.1 • © 2024 Xebia Training
                </div>
              </div>
            )}
          </div>
        </Tabs>
      </div>
    </>
  );
}

// ─── Report a Problem inline form ─────────────────────────────────────────────
function ReportProblemForm() {
  const [subject, setSubject]     = useState("");
  const [message, setMessage]     = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleSubmit(e) {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      toast.error("Please fill in both subject and message.");
      return;
    }
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      setSubject("");
      setMessage("");
      toast.success("Problem report submitted — we'll get back to you within 24 hours.");
    }, 900);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-[11.5px] font-bold text-slate-600 uppercase tracking-wider">Subject</label>
        <input
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="e.g. Video won't load, Quiz not submitting…"
          className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-[13px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#6C1D5F]/20 focus:border-[#6C1D5F] placeholder:text-slate-400"
        />
      </div>
      <div className="space-y-1.5">
        <label className="text-[11.5px] font-bold text-slate-600 uppercase tracking-wider">Description</label>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Describe the issue in detail…"
          rows={4}
          className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-[13px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#6C1D5F]/20 focus:border-[#6C1D5F] placeholder:text-slate-400 resize-none"
        />
      </div>
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 bg-[#6C1D5F] hover:bg-[#521347] text-white text-[12.5px] font-bold rounded-xl transition-all cursor-pointer border-none outline-none shadow-sm shadow-[#6C1D5F]/20 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {submitting ? "Sending…" : "Submit Report"}
        </button>
      </div>
    </form>
  );
}
