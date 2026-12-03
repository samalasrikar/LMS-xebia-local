import React, { useState, useRef } from "react";
import {
  Info,
  Palette,
  AlignLeft,
  Send,
  X,
  Link,
  List,
  Code,
  Upload,
  Image as ImageIcon,
} from "lucide-react";
import IconPicker from "@/shared/components/IconPicker";
import CategoryIcon from "@/shared/components/CategoryIcon";
import { Button } from "@/shared/components/ui/button";
import { FormTabs, FormTabPanel, FieldError } from "@/shared/components/form/FormTabs";
import { cn } from "@/lib/utils";
import { ProtectedImage } from "@/features/courses/components/curriculum/ProtectedMedia";

const PRESET_COLORS = [
  "#6C1D5F",
  "#6366f1",
  "#22c55e",
  "#7c3aed",
  "#f59e0b",
  "#2563eb",
  "#0891b2",
  "#e11d48",
  "#d97706",
];

const EMOJIS = [
  "GraduationCap",
  "BookOpen",
  "Laptop",
  "Database",
  "Cpu",
  "Briefcase",
  "Palette",
  "Award",
  "Settings",
  "Activity",
];

const TAB_CONFIG = [
  { id: "basic", label: "Basic Info", icon: Info },
  { id: "branding", label: "Branding", icon: Palette },
  { id: "description", label: "Description", icon: AlignLeft },
  { id: "publishing", label: "Publishing", icon: Send },
];

export default function CategoryForm({
  activeTab,
  setActiveTab,
  fieldErrors = {},
  tabErrors = {},
  isEditMode,
  submitting,
  onPublishNow,
  form,
  update,
  removeTag,
  imagePreview,
  handleImageChange,
  setImageFile,
  setImagePreview,
}) {
  const [showPicker, setShowPicker] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const longDescRef = useRef(null);
  const fileInputRef = useRef(null);

  const descPct = Math.min(100, Math.round((form.shortDesc.length / 160) * 100));
  const descBarCls =
    descPct >= 80 ? "bg-emerald-500" : descPct >= 50 ? "bg-amber-500" : "bg-slate-300";

  const handleTagKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const val = tagInput.trim().replace(/,/g, "");
      if (val && !form.tags.includes(val)) {
        update("tags", [...form.tags, val]);
      }
      setTagInput("");
    } else if (e.key === "Backspace" && !tagInput && form.tags.length > 0) {
      removeTag(form.tags[form.tags.length - 1]);
    }
  };

  const insertLongDescFormatting = (prefix, suffix = "", fallback = "text") => {
    const el = longDescRef.current;
    if (!el) return;
    const start = el.selectionStart ?? form.longDesc.length;
    const end = el.selectionEnd ?? form.longDesc.length;
    const selected = form.longDesc.slice(start, end) || fallback;
    update(
      "longDesc",
      `${form.longDesc.slice(0, start)}${prefix}${selected}${suffix}${form.longDesc.slice(end)}`
    );
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }, 0);
  };

  const tabs = TAB_CONFIG.map((tab) => ({
    ...tab,
    errorCount: tabErrors[tab.id] || 0,
    hasError: (tabErrors[tab.id] || 0) > 0,
  }));

  return (
    <div className="space-y-4">
      <FormTabs
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        idPrefix="category"
        ariaLabel="Category form sections"
      />

      {/* ─── TAB 1: Basic Info ────────────────────────────────────── */}
      <FormTabPanel id="basic" activeTab={activeTab} idPrefix="category">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4 text-left">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-[14px] font-bold text-slate-800 flex items-center gap-2">
              <Info size={16} className="text-[#6C1D5F]" /> Basic Information
            </h3>
            <span className="text-[11px] font-medium text-slate-400">Fields marked * are required</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FieldRow label="Category Name" required hint={`${form.name.length} / 60`}>
              <input
                data-field="name"
                className={cn(
                  "field-input w-full",
                  fieldErrors.name && "border-rose-400 focus:border-rose-500"
                )}
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                placeholder="e.g. Cloud & DevOps"
                aria-invalid={Boolean(fieldErrors.name)}
              />
              <FieldError message={fieldErrors.name} />
            </FieldRow>

            <FieldRow label="Parent Category" hint="Optional grouping for nested taxonomy">
              <select
                data-field="parentCat"
                className="field-select w-full"
                value={form.parentCat}
                onChange={(e) => update("parentCat", e.target.value)}
              >
                <option value="">None (Top-level)</option>
                <option value="Engineering">Engineering</option>
                <option value="Design">Design</option>
                <option value="Business">Business</option>
                <option value="Data Science">Data Science</option>
              </select>
            </FieldRow>

            <div className="md:col-span-2">
              <FieldRow label="URL Slug" hint="Used in category catalog URLs">
                <div
                  className={cn(
                    "flex items-center rounded-lg overflow-hidden border border-slate-200 bg-white focus-within:border-[#6C1D5F]",
                    fieldErrors.slug && "border-rose-400"
                  )}
                >
                  <span className="px-3 py-2 bg-slate-50 border-r border-slate-200 text-[12px] text-slate-400 font-medium whitespace-nowrap select-none">
                    xebia.com/categories/
                  </span>
                  <input
                    data-field="slug"
                    type="text"
                    value={form.slug}
                    onChange={(e) => update("slug", e.target.value)}
                    placeholder="cloud-devops"
                    className="flex-1 px-3 py-2 text-[13px] font-mono text-[#6C1D5F] outline-none border-none bg-transparent"
                  />
                </div>
                <FieldError message={fieldErrors.slug} />
              </FieldRow>
            </div>
          </div>
        </div>
      </FormTabPanel>

      {/* ─── TAB 2: Branding ──────────────────────────────────────── */}
      <FormTabPanel id="branding" activeTab={activeTab} idPrefix="category">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-5 text-left">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-[14px] font-bold text-slate-800 flex items-center gap-2">
              <Palette size={16} className="text-[#6C1D5F]" /> Visual Identity & Cover
            </h3>
          </div>

          <FieldRow label="Category Icon">
            <div className="flex items-center gap-3 relative flex-wrap sm:flex-nowrap">
              <button
                type="button"
                onClick={() => setShowPicker(!showPicker)}
                className="w-14 h-14 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 flex items-center justify-center cursor-pointer hover:border-[#6C1D5F] hover:bg-slate-100 transition-colors shrink-0 text-[#6C1D5F]"
                aria-label="Open icon picker"
              >
                <CategoryIcon name={form.emoji || "Folder"} size={24} />
              </button>
              <div>
                <div className="text-[11.5px] font-semibold text-slate-600 mb-1.5">Quick pick</div>
                <div className="flex gap-1.5 flex-wrap items-center">
                  {EMOJIS.map((emojiName) => (
                    <button
                      key={emojiName}
                      type="button"
                      onClick={() => update("emoji", emojiName)}
                      aria-label={`Select ${emojiName} icon`}
                      className={cn(
                        "w-8 h-8 rounded-md border flex items-center justify-center transition-all cursor-pointer",
                        form.emoji === emojiName
                          ? "border-[#6C1D5F] bg-[#6C1D5F]/10 text-[#6C1D5F]"
                          : "border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-300 hover:text-slate-800"
                      )}
                    >
                      <CategoryIcon name={emojiName} size={15} />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowPicker(!showPicker)}
                    className="px-2.5 py-1 text-[12px] font-medium text-slate-600 border border-slate-200 rounded-md bg-white hover:bg-slate-50 cursor-pointer"
                  >
                    Browse all
                  </button>
                </div>
              </div>
              {showPicker && (
                <div className="absolute z-50 top-16 left-0 shadow-2xl">
                  <IconPicker
                    onSelect={(val) => {
                      update("emoji", val);
                      setShowPicker(false);
                    }}
                    onClose={() => setShowPicker(false)}
                  />
                </div>
              )}
            </div>
          </FieldRow>

          <FieldRow label="Accent Color" hint="Used for category card accent stripe and icon highlights.">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex gap-2 flex-wrap">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Select color ${c}`}
                    onClick={() => {
                      update("accentColor", c);
                      update("hexInput", c);
                    }}
                    className={cn(
                      "w-7 h-7 rounded-md cursor-pointer border-2 transition-all shrink-0",
                      form.accentColor === c ? "border-slate-900 scale-105" : "border-transparent"
                    )}
                    style={{ background: c }}
                  />
                ))}
              </div>
              <div className="w-px h-6 bg-slate-200" />
              <div className="flex items-center gap-2">
                <div
                  className="w-8 h-8 rounded-md border border-slate-200 shrink-0"
                  style={{ background: form.accentColor || "#6C1D5F" }}
                />
                <input
                  data-field="hexInput"
                  value={form.hexInput}
                  onChange={(e) => {
                    update("hexInput", e.target.value);
                    if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) {
                      update("accentColor", e.target.value);
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.hexInput)}
                  className={cn(
                    "w-28 bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-[12px] font-mono text-slate-700 outline-none focus:border-[#6C1D5F]",
                    fieldErrors.hexInput && "border-rose-400"
                  )}
                  placeholder="#6C1D5F"
                />
              </div>
            </div>
            <FieldError message={fieldErrors.hexInput} />
          </FieldRow>

          <FieldRow label="Cover Image">
            <input
              ref={fileInputRef}
              type="file"
              id="category-image-upload"
              accept="image/*"
              className="hidden"
              onChange={handleImageChange}
            />
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-200 rounded-lg p-5 text-center cursor-pointer hover:border-[#6C1D5F] transition-colors bg-slate-50 relative"
            >
              {imagePreview ? (
                <div className="flex flex-col items-center">
                  <ProtectedImage src={imagePreview} className="max-h-32 object-contain rounded mb-2" alt="Category cover preview" />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setImageFile(null);
                      setImagePreview("");
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 rounded border border-rose-200 cursor-pointer"
                  >
                    Remove Image
                  </button>
                </div>
              ) : (
                <>
                  <ImageIcon size={26} className="text-slate-300 mx-auto mb-1.5" />
                  <div className="text-[12.5px] font-semibold text-slate-700 mb-0.5">
                    Click to upload cover image
                  </div>
                  <div className="text-[11px] text-slate-400 mb-2.5">
                    PNG, JPG, WebP — max 2 MB
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] font-medium text-slate-600 border border-slate-200 rounded-md bg-white">
                    <Upload size={12} /> Choose File
                  </span>
                </>
              )}
            </div>
          </FieldRow>
        </div>
      </FormTabPanel>

      {/* ─── TAB 3: Description ───────────────────────────────────── */}
      <FormTabPanel id="description" activeTab={activeTab} idPrefix="category">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4 text-left">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-[14px] font-bold text-slate-800 flex items-center gap-2">
              <AlignLeft size={16} className="text-[#6C1D5F]" /> Category Descriptions
            </h3>
          </div>

          <FieldRow label="Short Description" hint="Displayed on category cards. Max 160 characters.">
            <textarea
              data-field="shortDesc"
              className={cn(
                "field-input w-full min-h-[76px] resize-none leading-relaxed",
                fieldErrors.shortDesc && "border-rose-400"
              )}
              value={form.shortDesc}
              onChange={(e) => update("shortDesc", e.target.value)}
              placeholder="Briefly describe what this category covers..."
              maxLength={160}
            />
            <div className="flex items-center justify-between mt-1.5">
              <div className="h-1.5 flex-1 bg-slate-100 rounded-full overflow-hidden mr-4">
                <div className={`h-full rounded-full ${descBarCls}`} style={{ width: `${descPct}%` }} />
              </div>
              <span className="text-[11px] text-slate-400 shrink-0">{form.shortDesc.length} / 160</span>
            </div>
            <FieldError message={fieldErrors.shortDesc} />
          </FieldRow>

          <FieldRow label="Long Description">
            <div className="border border-slate-200 rounded-lg overflow-hidden focus-within:border-[#6C1D5F]">
              <div className="flex items-center gap-1 px-2 py-1.5 bg-slate-50 border-b border-slate-200">
                <button
                  type="button"
                  onClick={() => insertLongDescFormatting("**", "**", "bold")}
                  className="w-7 h-7 flex items-center justify-center rounded hover:bg-slate-200 text-slate-600 font-bold text-[13px] cursor-pointer"
                  title="Bold"
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => insertLongDescFormatting("*", "*", "italic")}
                  className="w-7 h-7 flex items-center justify-center rounded hover:bg-slate-200 text-slate-600 italic text-[13px] cursor-pointer"
                  title="Italic"
                >
                  I
                </button>
                <div className="w-px h-4 bg-slate-200 mx-1" />
                <button
                  type="button"
                  onClick={() => insertLongDescFormatting("[", "](https://)", "link")}
                  className="w-7 h-7 flex items-center justify-center rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
                  title="Insert link"
                >
                  <Link size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => insertLongDescFormatting("\n- ", "", "item")}
                  className="w-7 h-7 flex items-center justify-center rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
                  title="Bullet list"
                >
                  <List size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => insertLongDescFormatting("`", "`", "code")}
                  className="w-7 h-7 flex items-center justify-center rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
                  title="Inline code"
                >
                  <Code size={13} />
                </button>
              </div>
              <textarea
                ref={longDescRef}
                data-field="longDesc"
                className="w-full px-3 py-2.5 text-[13px] text-slate-700 leading-relaxed outline-none min-h-[140px] resize-y border-none"
                value={form.longDesc}
                onChange={(e) => update("longDesc", e.target.value)}
                placeholder="Write a detailed overview for learners browsing this category..."
              />
            </div>
            <div className="text-right text-[11px] text-slate-400 mt-1">{form.longDesc.length} chars</div>
          </FieldRow>
        </div>
      </FormTabPanel>

      {/* ─── TAB 4: Publishing ────────────────────────────────────── */}
      <FormTabPanel id="publishing" activeTab={activeTab} idPrefix="category">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4 text-left">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-[14px] font-bold text-slate-800 flex items-center gap-2">
              <Send size={16} className="text-[#6C1D5F]" /> Publishing, Visibility & Tags
            </h3>
          </div>

          <FieldRow label="Publication Status">
            <select
              data-field="status"
              className="field-select max-w-[260px]"
              value={form.status}
              onChange={(e) => update("status", e.target.value)}
            >
              <option value="Draft">Draft</option>
              <option value="Published">Published</option>
              <option value="Archived">Archived</option>
              <option value="Scheduled">Scheduled</option>
            </select>
          </FieldRow>

          <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
            {[
              { field: "visibleCatalog", label: "Visible in Catalog", desc: "Show this category on the course catalog page" },
              { field: "featured", label: "Featured Category", desc: "Highlight this category in featured sections" },
              { field: "allowEnroll", label: "Allow Enrollment", desc: "Learners can enroll in courses under this category" },
              { field: "showNav", label: "Show in Navigation", desc: "Display in learner navigation menus" },
            ].map((sw) => (
              <div key={sw.field} className="flex items-center justify-between py-3 gap-4">
                <div>
                  <div className="text-[13px] font-semibold text-slate-800">{sw.label}</div>
                  <div className="text-[11.5px] text-slate-400 mt-0.5">{sw.desc}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form[sw.field]}
                  aria-label={sw.label}
                  onClick={() => update(sw.field, !form[sw.field])}
                  className={cn(
                    "w-10 h-[22px] rounded-full relative cursor-pointer shrink-0 transition-colors",
                    form[sw.field] ? "bg-[#6C1D5F]" : "bg-slate-200"
                  )}
                >
                  <span
                    className={cn(
                      "w-[18px] h-[18px] rounded-full bg-white absolute top-[2px] shadow-xs transition-all",
                      form[sw.field] ? "left-[20px]" : "left-[2px]"
                    )}
                  />
                </button>
              </div>
            ))}
          </div>

          <FieldRow label="Tags" hint="Press Enter or comma to add operational category tags">
            <div className="flex flex-wrap gap-1.5 items-center bg-white border border-slate-200 rounded-md px-3 py-2 min-h-[40px] focus-within:border-[#6C1D5F]">
              {form.tags.map((tag) => (
                <span
                  key={tag}
                  className="flex items-center gap-1 bg-[#6C1D5F]/10 text-[#6C1D5F] border border-[#6C1D5F]/20 rounded-full px-2.5 py-0.5 text-[12px] font-medium"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => removeTag(tag)}
                    className="text-[#6C1D5F]/70 ml-0.5 hover:text-[#6C1D5F] cursor-pointer"
                    aria-label={`Remove tag ${tag}`}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
              <input
                className="border-none outline-none text-[12.5px] text-slate-700 bg-transparent min-w-[100px] flex-1"
                placeholder="Add tag..."
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={handleTagKeyDown}
              />
            </div>
          </FieldRow>

          {form.status !== "Published" && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-[#6C1D5F]/20 bg-[#6C1D5F]/[0.04]">
              <div>
                <p className="text-[13px] font-bold text-[#6C1D5F]">Publish Category?</p>
                <p className="text-[11.5px] text-slate-500">
                  Sets publication status to Published and marks the category Active.
                </p>
              </div>
              <Button
                type="button"
                onClick={onPublishNow}
                disabled={submitting}
                className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-[12.5px] font-bold px-4 h-9 shrink-0 cursor-pointer"
              >
                <Send size={13} className="mr-1.5" />
                {isEditMode ? "Publish Changes" : "Publish Category"}
              </Button>
            </div>
          )}
        </div>
      </FormTabPanel>
    </div>
  );
}

function FieldRow({ label, required, hint, children }) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label className="block text-[12px] font-semibold text-slate-600">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      {children}
      {hint && <div className="text-[11px] text-slate-400">{hint}</div>}
    </div>
  );
}
