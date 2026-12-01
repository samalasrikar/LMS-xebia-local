import { useState, useRef } from "react";
import { Link } from "react-router-dom";
import AppLayout from "@/app/layouts/AppLayout";
import {
  Save,
  ChevronRight,
  X,
  SlidersHorizontal,
  Palette,
  UploadCloud,
  Eye,
  Mail,
  BellRing,
  UserPlus,
  CheckSquare,
  ShieldAlert,
} from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui/select";
import { Spinner } from "@/shared/components/ui/spinner";
import { toast } from "sonner";

function Toggle({ checked, onChange, id, label }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`w-10 h-5 rounded-full transition-colors duration-200 relative cursor-pointer shrink-0 ${
        checked ? "bg-[#6C1D5F]" : "bg-slate-200"
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200 ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export default function Settings() {
  const [instanceName, setInstanceName] = useState("Xebia Global Learning");
  const [adminEmail, setAdminEmail] = useState("admin@xebia.com");
  const [language, setLanguage] = useState("English (US)");
  const [timezone, setTimezone] = useState("(GMT+05:30) India Standard Time");
  const [brandColor, setBrandColor] = useState("#6C1D5F");

  const [darkMode, setDarkMode] = useState(false);
  const [compactView, setCompactView] = useState(true);

  const [smtpServer, setSmtpServer] = useState("smtp.xebia-cloud.com");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpEncryption, setSmtpEncryption] = useState("STARTTLS");

  const [notifyRegistration, setNotifyRegistration] = useState(true);
  const [notifyCompletion, setNotifyCompletion] = useState(true);
  const [notifySecurity, setNotifySecurity] = useState(true);

  const [logoPreview, setLogoPreview] = useState(null);
  const logoRef = useRef(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!instanceName.trim()) {
      toast.error("Instance name is required.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail.trim())) {
      toast.error("Please enter a valid admin contact email.");
      return;
    }
    const portNum = Number(smtpPort);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      toast.error("SMTP port must be between 1 and 65535.");
      return;
    }
    setSaving(true);
    await new Promise((r) => setTimeout(r, 450));
    setSaving(false);
    toast.success("Platform settings saved successfully!");
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo image must be under 2 MB.");
      return;
    }
    setLogoPreview(URL.createObjectURL(file));
    toast.success("Logo preview updated");
  };

  return (
    <AppLayout>
      <div className="max-w-[1400px] mx-auto w-full space-y-6">
        {/* Breadcrumbs */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] text-slate-400 font-medium">
          <Link to="/admin" className="hover:text-[#6C1D5F] transition-colors">Dashboard</Link>
          <ChevronRight size={14} className="text-slate-300" />
          <span className="text-slate-800 font-semibold">Settings</span>
        </nav>

        {/* Page Header */}
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div>
            <h1 className="text-[21px] font-bold text-slate-900 tracking-tight leading-snug">
              Platform Settings
            </h1>
            <p className="text-[13px] text-slate-500 mt-1">
              Manage your LMS configuration, branding, and security preferences.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="bg-[#6C1D5F] hover:bg-[#4A1E47] disabled:opacity-60 text-white px-4 py-2 rounded-lg text-[13px] font-bold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            {saving ? (
              <>
                <Spinner className="w-4 h-4 text-white" />
                Saving…
              </>
            ) : (
              <>
                <Save size={16} /> Save Changes
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* ── General ─────────────────────────────── */}
          <div className="col-span-12 lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-5">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
              <div className="p-2 bg-[#6C1D5F]/10 rounded-lg text-[#6C1D5F]">
                <SlidersHorizontal size={18} />
              </div>
              <h2 className="text-[15px] font-bold text-slate-800">General</h2>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="settings-instance" className="text-[12px] font-semibold text-slate-600">Instance Name</label>
                  <input
                    id="settings-instance"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-[#6C1D5F] focus:ring-1 focus:ring-[#6C1D5F]"
                    type="text"
                    value={instanceName}
                    onChange={(e) => setInstanceName(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="settings-email" className="text-[12px] font-semibold text-slate-600">Admin Contact Email</label>
                  <input
                    id="settings-email"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-[#6C1D5F] focus:ring-1 focus:ring-[#6C1D5F]"
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-semibold text-slate-600">Language</label>
                  <Select value={language} onValueChange={setLanguage}>
                    <SelectTrigger className="w-full px-3 py-2 border border-slate-200 rounded-lg text-[13px] h-[38px] bg-white">
                      <SelectValue placeholder="Select Language" />
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-slate-200 shadow-md">
                      <SelectItem value="English (US)">English (US)</SelectItem>
                      <SelectItem value="Dutch">Dutch</SelectItem>
                      <SelectItem value="French">French</SelectItem>
                      <SelectItem value="German">German</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[12px] font-semibold text-slate-600">Time Zone</label>
                  <Select value={timezone} onValueChange={setTimezone}>
                    <SelectTrigger className="w-full px-3 py-2 border border-slate-200 rounded-lg text-[13px] h-[38px] bg-white">
                      <SelectValue placeholder="Select Time Zone" />
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-slate-200 shadow-md">
                      <SelectItem value="(GMT+01:00) Central European Time">(GMT+01:00) Central European Time</SelectItem>
                      <SelectItem value="(GMT-05:00) Eastern Time">(GMT-05:00) Eastern Time</SelectItem>
                      <SelectItem value="(GMT+05:30) India Standard Time">(GMT+05:30) India Standard Time</SelectItem>
                      <SelectItem value="(GMT+00:00) UTC">(GMT+00:00) UTC</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </div>

          {/* ── Branding ─────────────────────────────── */}
          <div className="col-span-12 lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-5">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
              <div className="p-2 bg-[#6C1D5F]/10 rounded-lg text-[#6C1D5F]">
                <Palette size={18} />
              </div>
              <h2 className="text-[15px] font-bold text-slate-800">Branding</h2>
            </div>

            <div className="space-y-4">
              <input ref={logoRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
              {logoPreview ? (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50 p-3 flex items-center justify-center">
                  <img src={logoPreview} alt="Uploaded platform logo preview" className="max-h-20 object-contain" />
                  <button
                    type="button"
                    aria-label="Remove uploaded logo"
                    onClick={() => {
                      setLogoPreview(null);
                      if (logoRef.current) logoRef.current.value = "";
                    }}
                    className="absolute top-2 right-2 bg-slate-900/75 text-white rounded-full p-1 hover:bg-red-600 transition-colors cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => logoRef.current?.click()}
                  className="w-full flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50 text-center hover:border-[#6C1D5F] transition-colors cursor-pointer group"
                >
                  <UploadCloud size={28} className="text-slate-400 group-hover:text-[#6C1D5F] transition-colors" />
                  <span className="font-bold text-slate-700 text-[12px] mt-2">Upload Platform Logo</span>
                  <span className="text-[10.5px] text-slate-400 mt-0.5">SVG, PNG or JPG (max. 2MB)</span>
                </button>
              )}

              <div className="flex flex-col gap-1.5">
                <label htmlFor="settings-brand-color" className="text-[12px] font-semibold text-slate-600">Primary Brand Color</label>
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-lg border border-slate-300 shadow-inner shrink-0 transition-colors"
                    style={{ backgroundColor: brandColor }}
                  />
                  <input
                    id="settings-brand-color"
                    className="flex-1 min-w-0 px-3 py-2 border border-slate-200 rounded-lg font-mono text-[12px] focus:outline-none focus:border-[#6C1D5F] focus:ring-1 focus:ring-[#6C1D5F]"
                    type="text"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                  />
                  <input
                    type="color"
                    aria-label="Choose primary brand color"
                    value={/^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor : "#6C1D5F"}
                    onChange={(e) => setBrandColor(e.target.value)}
                    className="w-8 h-8 p-0 border-0 rounded-lg cursor-pointer shrink-0"
                    title="Pick a color"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ── Appearance ─────────────────────────────── */}
          <div className="col-span-12 lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
              <div className="p-2 bg-[#6C1D5F]/10 rounded-lg text-[#6C1D5F]">
                <Eye size={18} />
              </div>
              <h2 className="text-[15px] font-bold text-slate-800">Appearance</h2>
            </div>

            <div className="space-y-3">
              {[
                {
                  label: "Dark Mode",
                  desc: "Switch between light and dark themes",
                  state: darkMode,
                  set: setDarkMode,
                  id: "toggle-dark",
                },
                {
                  label: "Compact View",
                  desc: "Reduce whitespace in data tables",
                  state: compactView,
                  set: setCompactView,
                  id: "toggle-compact",
                },
              ].map(({ label, desc, state, set, id }) => (
                <div
                  key={id}
                  className={`flex items-center justify-between gap-3 p-3 rounded-lg border transition-colors ${
                    state ? "bg-[#6C1D5F]/5 border-[#6C1D5F]/20" : "bg-slate-50/50 border-slate-100"
                  }`}
                >
                  <div>
                    <p className="font-bold text-slate-800 text-[12.5px]">{label}</p>
                    <p className="text-[11px] text-slate-500">{desc}</p>
                  </div>
                  <Toggle checked={state} onChange={() => set(!state)} id={id} label={`Toggle ${label}`} />
                </div>
              ))}
            </div>
          </div>

          {/* ── Email Configuration ─────────────────────────────── */}
          <div className="col-span-12 lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
              <div className="p-2 bg-[#6C1D5F]/10 rounded-lg text-[#6C1D5F]">
                <Mail size={18} />
              </div>
              <h2 className="text-[15px] font-bold text-slate-800">Email Configuration</h2>
            </div>

            <div className="space-y-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="settings-smtp-server" className="text-[12px] font-semibold text-slate-600">SMTP Server</label>
                <input
                  id="settings-smtp-server"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-[#6C1D5F] focus:ring-1 focus:ring-[#6C1D5F]"
                  type="text"
                  value={smtpServer}
                  onChange={(e) => setSmtpServer(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label htmlFor="settings-smtp-port" className="text-[12px] font-semibold text-slate-600">Port</label>
                  <input
                    id="settings-smtp-port"
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-[#6C1D5F] focus:ring-1 focus:ring-[#6C1D5F]"
                    type="text"
                    value={smtpPort}
                    onChange={(e) => setSmtpPort(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-semibold text-slate-600">Encryption</label>
                  <Select value={smtpEncryption} onValueChange={setSmtpEncryption}>
                    <SelectTrigger className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-[13px] h-[34px] bg-white">
                      <SelectValue placeholder="Select Encryption" />
                    </SelectTrigger>
                    <SelectContent className="bg-white border border-slate-200 shadow-md">
                      <SelectItem value="STARTTLS">STARTTLS</SelectItem>
                      <SelectItem value="SSL/TLS">SSL/TLS</SelectItem>
                      <SelectItem value="None">None</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!smtpServer.trim()) {
                    toast.error("Please enter an SMTP server hostname first.");
                    return;
                  }
                  toast.success(`SMTP connection test passed for ${smtpServer}:${smtpPort}`);
                }}
                className="mt-1 w-full border border-slate-200 py-2 rounded-lg text-[12px] font-semibold text-slate-600 hover:bg-slate-50 hover:border-[#6C1D5F] hover:text-[#6C1D5F] transition-all cursor-pointer"
              >
                Test Connection
              </button>
            </div>
          </div>

          {/* ── Notifications ─────────────────────────────── */}
          <div className="col-span-12 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
              <div className="p-2 bg-[#6C1D5F]/10 rounded-lg text-[#6C1D5F]">
                <BellRing size={18} />
              </div>
              <h2 className="text-[15px] font-bold text-slate-800">System Notifications</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  label: "New Registrations",
                  Icon: UserPlus,
                  state: notifyRegistration,
                  set: setNotifyRegistration,
                  id: "toggle-reg",
                },
                {
                  label: "Course Completions",
                  Icon: CheckSquare,
                  state: notifyCompletion,
                  set: setNotifyCompletion,
                  id: "toggle-completion",
                },
                {
                  label: "Security Alerts",
                  Icon: ShieldAlert,
                  state: notifySecurity,
                  set: setNotifySecurity,
                  id: "toggle-security",
                },
              ].map(({ label, Icon, state, set, id }) => (
                <div
                  key={id}
                  className={`flex items-center justify-between gap-3 p-3 rounded-lg border transition-colors ${
                    state ? "bg-[#6C1D5F]/5 border-[#6C1D5F]/20" : "bg-slate-50 border-slate-100"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon size={17} className={state ? "text-[#6C1D5F]" : "text-slate-400"} />
                    <span className="text-[12.5px] text-slate-700 font-semibold">{label}</span>
                  </div>
                  <Toggle checked={state} onChange={() => set(!state)} id={id} label={`Toggle ${label}`} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
