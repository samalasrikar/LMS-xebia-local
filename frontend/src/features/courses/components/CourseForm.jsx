import React, { useRef } from "react";
import {
  Info,
  Bold,
  Italic,
  List,
  Link as LinkIcon,
  Plus,
  Trash2,
  CheckCircle,
  Film,
  FileText,
  Award,
  Send,
  CloudUpload,
  AlertCircle,
  Sparkles,
  Power,
  Star,
  Loader2,
  Video,
} from "lucide-react";
import { Label } from "@/shared/components/ui/label";
import { Input } from "@/shared/components/ui/input";
import { Button } from "@/shared/components/ui/button";
import { FormTabs, FormTabPanel, FieldError } from "@/shared/components/form/FormTabs";
import FormActionBar from "@/shared/components/form/FormActionBar";
import { ProtectedImage } from "@/features/courses/components/curriculum/ProtectedMedia";
import SafeMediaEmbed from "@/features/courses/components/curriculum/SafeMediaEmbed";
import { cn } from "@/lib/utils";

const TAB_CONFIG = [
  { id: "basic", label: "Basic Details", icon: Info },
  { id: "media", label: "Media & Highlights", icon: Film },
  { id: "description", label: "Description", icon: FileText },
  { id: "publishing", label: "Publishing", icon: Send },
];

export default function CourseForm({
  isEditMode,
  activeTab,
  setActiveTab,
  fieldErrors = {},
  tabErrors = {},
  submitError,
  isDirty,
  title,
  slug,
  setSlug,
  description,
  setDescription,
  curriculum,
  setCurriculum,
  difficulty,
  setDifficulty,
  durationNum,
  setDurationNum,
  durationUnit,
  setDurationUnit,
  categoryId,
  setCategoryId,
  thumbnail,
  setThumbnail,
  status,
  setStatus,
  active,
  setActive,
  featured,
  setFeatured,
  language,
  setLanguage,
  targetAudience,
  setTargetAudience,
  hasCertificate,
  setHasCertificate,
  currency,
  setCurrency,
  price,
  setPrice,
  courseCode,
  setCourseCode,
  teaserVideoUrl,
  setTeaserVideoUrl,
  takeaways,
  setTakeaways,
  prerequisites,
  setPrerequisites,
  categories,
  submitting,
  uploadingThumbnail = false,
  uploadingTeaserVideo = false,
  teaserVideoUploadProgress = 0,
  handleTitleChange,
  handleThumbnailFileChange,
  handleTeaserVideoFileChange,
  handleSaveCourse,
  handleSaveDraft,
  handlePublishNow,
  handleCancel,
  isFirstStep = false,
  isLastStep = true,
  goPrevious,
  goNext,
}) {
  const curriculumRef = useRef(null);

  const handleAddTakeaway = () => {
    setTakeaways([...takeaways, ""]);
  };

  const handleRemoveTakeaway = (index) => {
    const updated = takeaways.filter((_, idx) => idx !== index);
    setTakeaways(updated.length > 0 ? updated : [""]);
  };

  const handleTakeawayChange = (index, value) => {
    const updated = [...takeaways];
    updated[index] = value;
    setTakeaways(updated);
  };

  const insertFormatting = (prefix, suffix = "", fallbackText = "text") => {
    const el = curriculumRef.current;
    if (!el) return;
    const start = el.selectionStart ?? curriculum.length;
    const end = el.selectionEnd ?? curriculum.length;
    const selected = curriculum.slice(start, end) || fallbackText;
    const nextValue = `${curriculum.slice(0, start)}${prefix}${selected}${suffix}${curriculum.slice(end)}`;
    setCurriculum(nextValue);
    setTimeout(() => {
      el.focus();
      const cursorStart = start + prefix.length;
      const cursorEnd = cursorStart + selected.length;
      el.setSelectionRange(cursorStart, cursorEnd);
    }, 0);
  };

  const tabs = TAB_CONFIG.map((tab) => ({
    ...tab,
    errorCount: tabErrors[tab.id] || 0,
    hasError: (tabErrors[tab.id] || 0) > 0,
  }));

  const validationErrorCount = Object.keys(fieldErrors).length;
  const nonEmptyTakeaways = takeaways.filter((t) => t.trim().length > 0).length;

  return (
    <form noValidate onSubmit={handleSaveCourse} className="col-span-12 lg:col-span-8 space-y-4">
      <FormTabs
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        idPrefix="course"
        ariaLabel="Course form sections"
      />

      {submitError && (
        <div
          role="alert"
          className="px-4 py-3 bg-rose-50 border border-rose-200 rounded-xl text-[12.5px] font-semibold text-rose-700 flex items-center gap-2"
        >
          <AlertCircle size={15} className="shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* ─── TAB 1: Basic Details ─────────────────────────────────── */}
      <FormTabPanel id="basic" activeTab={activeTab} idPrefix="course">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4 text-left">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-[14px] font-bold text-slate-800 flex items-center gap-2">
              <Info size={16} className="text-[#6C1D5F]" /> General Information
            </h3>
            <span className="text-[11px] font-medium text-slate-400">Fields marked * are required</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="courseTitle" className="text-[12px] font-semibold text-slate-600">
                Course Title <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="courseTitle"
                data-field="title"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="e.g. Advanced Data Science with Python"
                aria-invalid={Boolean(fieldErrors.title)}
                className={cn(
                  "text-[13px] px-3.5 h-10",
                  fieldErrors.title && "border-rose-400 focus-visible:ring-rose-200"
                )}
              />
              <FieldError message={fieldErrors.title} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="courseCode" className="text-[12px] font-semibold text-slate-600">
                Course Code
              </Label>
              <Input
                id="courseCode"
                data-field="courseCode"
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                placeholder="e.g. DS-101"
                className="text-[13px] px-3.5 h-10"
              />
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="courseSlug" className="text-[12px] font-semibold text-slate-600">
                Slug
              </Label>
              <div
                className={cn(
                  "flex rounded-lg overflow-hidden border border-slate-200 focus-within:ring-1 focus-within:ring-[#6C1D5F]/40 focus-within:border-[#6C1D5F]",
                  fieldErrors.slug && "border-rose-400"
                )}
              >
                <span className="px-3 bg-slate-50 border-r border-slate-200 flex items-center text-[12px] text-slate-400 font-medium whitespace-nowrap select-none">
                  xebia-lms.com/courses/
                </span>
                <input
                  id="courseSlug"
                  data-field="slug"
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="flex-grow px-3 py-2 text-[13px] bg-white outline-none border-none font-mono"
                  placeholder="advanced-data-science"
                />
              </div>
              <FieldError message={fieldErrors.slug} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="courseCat" className="text-[12px] font-semibold text-slate-600">
                Category <span className="text-rose-500">*</span>
              </Label>
              <select
                id="courseCat"
                data-field="categoryId"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                aria-invalid={Boolean(fieldErrors.categoryId)}
                className={cn(
                  "w-full bg-slate-50 border border-slate-200 text-slate-700 text-[13px] font-medium rounded-lg px-3 cursor-pointer outline-none h-10 focus:border-[#6C1D5F]",
                  fieldErrors.categoryId && "border-rose-400 bg-rose-50/40"
                )}
              >
                <option value="">Select Category</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              <FieldError message={fieldErrors.categoryId} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="courseDiff" className="text-[12px] font-semibold text-slate-600">
                Difficulty Level
              </Label>
              <select
                id="courseDiff"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 text-slate-700 text-[13px] font-medium rounded-lg px-3 cursor-pointer outline-none h-10 focus:border-[#6C1D5F]"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
                <option value="Expert">Expert</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="courseLang" className="text-[12px] font-semibold text-slate-600">
                Language
              </Label>
              <select
                id="courseLang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 text-slate-700 text-[13px] font-medium rounded-lg px-3 cursor-pointer outline-none h-10 focus:border-[#6C1D5F]"
              >
                <option value="English">English</option>
                <option value="Spanish">Spanish</option>
                <option value="French">French</option>
                <option value="German">German</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="courseDurNum" className="text-[12px] font-semibold text-slate-600">
                Estimated Completion Time
              </Label>
              <div
                className={cn(
                  "flex border border-slate-200 rounded-lg overflow-hidden focus-within:ring-1 focus-within:ring-[#6C1D5F]/40 focus-within:border-[#6C1D5F]",
                  fieldErrors.durationNum && "border-rose-400"
                )}
              >
                <input
                  id="courseDurNum"
                  data-field="durationNum"
                  type="number"
                  min="0"
                  value={durationNum}
                  onChange={(e) => setDurationNum(e.target.value)}
                  className="flex-grow px-3 py-2 text-[13px] bg-white outline-none border-none w-full"
                  placeholder="40"
                />
                <select
                  value={durationUnit}
                  onChange={(e) => setDurationUnit(e.target.value)}
                  aria-label="Duration unit"
                  className="bg-slate-50 border-l border-slate-200 text-slate-600 text-[12px] font-medium px-2.5 cursor-pointer outline-none"
                >
                  <option value="Hours">Hours</option>
                  <option value="Days">Days</option>
                  <option value="Weeks">Weeks</option>
                </select>
              </div>
              <FieldError message={fieldErrors.durationNum} />
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <Label htmlFor="courseAudience" className="text-[12px] font-semibold text-slate-600">
                Target Audience
              </Label>
              <Input
                id="courseAudience"
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                placeholder="e.g. Aspiring data scientists, software engineers pivoting to AI..."
                className="text-[13px] px-3.5 h-10"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="coursePrice" className="text-[12px] font-semibold text-slate-600">
                Course Price
              </Label>
              <div
                className={cn(
                  "flex border border-slate-200 rounded-lg overflow-hidden focus-within:ring-1 focus-within:ring-[#6C1D5F]/40 focus-within:border-[#6C1D5F]",
                  fieldErrors.price && "border-rose-400"
                )}
              >
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  aria-label="Currency"
                  className="bg-slate-50 border-r border-slate-200 text-slate-600 text-[12px] font-medium px-2.5 cursor-pointer outline-none w-28"
                >
                  <option value="USD ($)">USD ($)</option>
                  <option value="EUR (€)">EUR (€)</option>
                  <option value="GBP (£)">GBP (£)</option>
                  <option value="INR (₹)">INR (₹)</option>
                </select>
                <input
                  id="coursePrice"
                  data-field="price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="flex-grow px-3 py-2 text-[13px] bg-white outline-none border-none w-full"
                  placeholder="0.00"
                />
              </div>
              <FieldError message={fieldErrors.price} />
            </div>

            <div className="flex items-center gap-3 md:pt-6 pl-1">
              <button
                type="button"
                id="cert_toggle"
                role="switch"
                aria-checked={hasCertificate}
                onClick={() => setHasCertificate(!hasCertificate)}
                className={cn(
                  "relative w-10 h-6 rounded-full transition-colors cursor-pointer shrink-0",
                  hasCertificate ? "bg-[#6C1D5F]" : "bg-slate-200"
                )}
              >
                <span
                  className={cn(
                    "absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform shadow-xs",
                    hasCertificate ? "translate-x-4" : "translate-x-0"
                  )}
                />
              </button>
              <label
                htmlFor="cert_toggle"
                onClick={() => setHasCertificate(!hasCertificate)}
                className="text-[12.5px] font-semibold text-slate-600 cursor-pointer flex items-center gap-1.5 select-none"
              >
                <Award size={14} className="text-[#6C1D5F]" /> Certificate of Completion
              </label>
            </div>
          </div>
        </div>
      </FormTabPanel>

      {/* ─── TAB 2: Media & Highlights ───────────────────────────── */}
      <FormTabPanel id="media" activeTab={activeTab} idPrefix="course">
        <div className="space-y-4">
          {/* Media Assets */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4 text-left">
            <h3 className="text-[14px] font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-3">
              <Film size={16} className="text-[#6C1D5F]" /> Media Assets
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              {/* Thumbnail uploader */}
              <div className="space-y-1.5">
                <Label htmlFor="courseThumbUpload" className="text-[12px] font-semibold text-slate-600">
                  Thumbnail Image
                </Label>
                <label
                  htmlFor="courseThumbUpload"
                  className="relative w-full h-36 rounded-xl overflow-hidden border border-dashed border-slate-200 flex flex-col items-center justify-center bg-slate-50 hover:bg-slate-100/60 hover:border-[#6C1D5F]/50 transition-all cursor-pointer"
                >
                  {uploadingThumbnail ? (
                    <div className="flex flex-col items-center text-center p-3 text-[#6C1D5F]">
                      <Loader2 size={22} className="animate-spin mb-1.5" />
                      <span className="text-[12px] font-bold">Uploading thumbnail...</span>
                    </div>
                  ) : thumbnail ? (
                    <>
                      <ProtectedImage src={thumbnail} className="absolute inset-0 w-full h-full object-cover" alt="Course thumbnail" />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setThumbnail("");
                        }}
                        className="absolute top-2 right-2 p-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg z-10 shadow-sm cursor-pointer"
                        title="Remove image"
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  ) : (
                    <div className="flex flex-col items-center text-center p-3">
                      <CloudUpload size={22} className="text-[#6C1D5F] mb-1.5" />
                      <span className="text-[12px] font-bold text-slate-600">Click to upload thumbnail</span>
                      <span className="text-[10px] text-slate-400 mt-0.5 uppercase tracking-wider">16:9 PNG, JPG, GIF, WebP</span>
                    </div>
                  )}
                </label>
                <input
                  type="file"
                  id="courseThumbUpload"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  className="hidden"
                  onChange={handleThumbnailFileChange}
                  disabled={uploadingThumbnail}
                />
                <Input
                  type="text"
                  data-field="thumbnail"
                  value={thumbnail}
                  onChange={(e) => setThumbnail(e.target.value)}
                  placeholder="Or paste direct image URL (https://...)"
                  aria-invalid={Boolean(fieldErrors.thumbnail)}
                  className={cn(
                    "text-[12.5px] h-9",
                    fieldErrors.thumbnail && "border-rose-400"
                  )}
                />
                <FieldError message={fieldErrors.thumbnail} />
              </div>

              {/* Teaser Video */}
              <div className="space-y-2">
                <Label htmlFor="teaserVideoUrl" className="text-[12px] font-semibold text-slate-600">
                  Preview Video (URL or Upload)
                </Label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-3 flex items-center text-slate-400 pointer-events-none">
                    <LinkIcon size={14} />
                  </span>
                  <Input
                    id="teaserVideoUrl"
                    data-field="teaserVideoUrl"
                    type="text"
                    value={teaserVideoUrl}
                    onChange={(e) => setTeaserVideoUrl(e.target.value)}
                    placeholder="https://youtube.com/watch?v=... or upload video"
                    aria-invalid={Boolean(fieldErrors.teaserVideoUrl)}
                    className={cn(
                      "text-[13px] pl-9 pr-3.5 h-10",
                      fieldErrors.teaserVideoUrl && "border-rose-400"
                    )}
                  />
                </div>
                {handleTeaserVideoFileChange && (
                  <div>
                    <input
                      type="file"
                      id="courseTeaserVideoUpload"
                      accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/ogg,video/x-matroska,video/*"
                      className="hidden"
                      onChange={handleTeaserVideoFileChange}
                      disabled={uploadingTeaserVideo}
                    />
                    <label
                      htmlFor="courseTeaserVideoUpload"
                      className={cn(
                        "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11.5px] font-semibold text-slate-700 cursor-pointer transition-colors",
                        uploadingTeaserVideo && "opacity-70 pointer-events-none"
                      )}
                    >
                      {uploadingTeaserVideo ? (
                        <>
                          <Loader2 size={13} className="animate-spin text-[#6C1D5F]" />
                          <span>
                            Uploading video{teaserVideoUploadProgress > 0 ? ` (${teaserVideoUploadProgress}%)` : "..."}
                          </span>
                        </>
                      ) : (
                        <>
                          <Video size={13} className="text-[#6C1D5F]" />
                          <span>Upload Preview Video (Max 200MB)</span>
                        </>
                      )}
                    </label>
                  </div>
                )}
                {teaserVideoUrl && !fieldErrors.teaserVideoUrl && (
                  <div className="relative aspect-video rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
                    <SafeMediaEmbed url={teaserVideoUrl} title="Course preview video" />
                  </div>
                )}
                <FieldError message={fieldErrors.teaserVideoUrl} />
                <p className="text-[11px] text-slate-400 leading-relaxed pt-0.5">
                  Optional teaser video shown to prospective learners on the course overview page.
                </p>
              </div>
            </div>
          </div>

          {/* Course Highlights */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4 text-left">
            <h3 className="text-[14px] font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-3">
              <CheckCircle size={16} className="text-[#6C1D5F]" /> Course Highlights
            </h3>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[12px] font-semibold text-slate-600">
                  Key Takeaways (What learners will gain)
                </Label>
                <button
                  type="button"
                  onClick={handleAddTakeaway}
                  className="text-xs text-[#6C1D5F] hover:text-[#4A1E47] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={14} /> Add Highlight
                </button>
              </div>

              <div className="space-y-2">
                {takeaways.map((takeaway, idx) => (
                  <div key={idx} className="flex gap-2 items-center">
                    <Input
                      value={takeaway}
                      onChange={(e) => handleTakeawayChange(idx, e.target.value)}
                      placeholder="e.g. Master React state management and Hooks"
                      className="text-[13px] px-3.5 h-9 flex-grow"
                    />
                    {takeaways.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveTakeaway(idx)}
                        className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                        title="Remove highlight"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="h-px bg-slate-100" />

            <div className="space-y-1.5">
              <Label htmlFor="prerequisites" className="text-[12px] font-semibold text-slate-600">
                Prerequisites
              </Label>
              <textarea
                id="prerequisites"
                value={prerequisites}
                onChange={(e) => setPrerequisites(e.target.value)}
                placeholder="e.g. Basic knowledge of JavaScript, HTML, and CSS..."
                className="w-full rounded-lg border border-slate-200 focus:border-[#6C1D5F] focus:ring-1 focus:ring-[#6C1D5F]/20 bg-slate-50/50 p-3 text-[13px] outline-none transition-all resize-none min-h-[76px]"
                rows={2}
              />
            </div>
          </div>
        </div>
      </FormTabPanel>

      {/* ─── TAB 3: Description ───────────────────────────────────── */}
      <FormTabPanel id="description" activeTab={activeTab} idPrefix="course">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4 text-left">
          <h3 className="text-[14px] font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-3">
            <FileText size={16} className="text-[#6C1D5F]" /> Course Description
          </h3>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="shortDesc" className="text-[12px] font-semibold text-slate-600">
                Short Description
              </Label>
              <span className="text-[11px] text-slate-400 font-medium">
                {description.length} / 1000 characters
              </span>
            </div>
            <textarea
              id="shortDesc"
              data-field="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly explain what learners will achieve... (appears in course catalog cards)"
              aria-invalid={Boolean(fieldErrors.description)}
              className={cn(
                "w-full rounded-lg border border-slate-200 focus:border-[#6C1D5F] focus:ring-1 focus:ring-[#6C1D5F]/20 bg-slate-50/50 p-3 text-[13px] outline-none transition-all resize-none min-h-[86px]",
                fieldErrors.description && "border-rose-400"
              )}
              rows={3}
            />
            <FieldError message={fieldErrors.description} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fullDesc" className="text-[12px] font-semibold text-slate-600">
              Full Description & Overview
            </Label>
            <div className="border border-slate-200 rounded-lg overflow-hidden focus-within:ring-1 focus-within:ring-[#6C1D5F]/40 focus-within:border-[#6C1D5F]">
              <div className="bg-slate-50 px-2.5 py-1.5 border-b border-slate-100 flex items-center gap-1">
                <button
                  type="button"
                  title="Bold"
                  onClick={() => insertFormatting("**", "**", "bold text")}
                  className="p-1.5 hover:bg-slate-200/70 rounded text-slate-600 cursor-pointer"
                >
                  <Bold size={14} />
                </button>
                <button
                  type="button"
                  title="Italic"
                  onClick={() => insertFormatting("*", "*", "italic text")}
                  className="p-1.5 hover:bg-slate-200/70 rounded text-slate-600 cursor-pointer"
                >
                  <Italic size={14} />
                </button>
                <button
                  type="button"
                  title="Bullet list"
                  onClick={() => insertFormatting("\n- ", "", "List item")}
                  className="p-1.5 hover:bg-slate-200/70 rounded text-slate-600 cursor-pointer"
                >
                  <List size={14} />
                </button>
                <button
                  type="button"
                  title="Insert link"
                  onClick={() => insertFormatting("[", "](https://)", "link text")}
                  className="p-1.5 hover:bg-slate-200/70 rounded text-slate-600 cursor-pointer"
                >
                  <LinkIcon size={14} />
                </button>
              </div>
              <textarea
                ref={curriculumRef}
                id="fullDesc"
                data-field="curriculum"
                value={curriculum}
                onChange={(e) => setCurriculum(e.target.value)}
                placeholder="Detailed course overview, outcomes, syllabus summary, and target projects..."
                className="w-full px-3.5 py-3 border-none focus:ring-0 outline-none resize-y min-h-[190px] text-[13px] bg-white"
                rows={7}
              />
            </div>
          </div>
        </div>
      </FormTabPanel>

      {/* ─── TAB 4: Publishing ────────────────────────────────────── */}
      <FormTabPanel id="publishing" activeTab={activeTab} idPrefix="course">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-5 text-left">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-[14px] font-bold text-slate-800 flex items-center gap-2">
              <Send size={16} className="text-[#6C1D5F]" /> Publishing & Visibility
            </h3>
            <span
              className={cn(
                "px-2.5 py-0.5 rounded-full text-[11px] font-bold border",
                status === "Published"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : status === "Draft"
                    ? "bg-amber-50 text-amber-700 border-amber-200"
                    : "bg-slate-100 text-slate-600 border-slate-200"
              )}
            >
              {status}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="courseStatus" className="text-[12px] font-semibold text-slate-600">
                Course Status
              </Label>
              <select
                id="courseStatus"
                data-field="status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 text-slate-700 text-[13px] font-medium rounded-lg px-3 cursor-pointer outline-none h-10 focus:border-[#6C1D5F]"
              >
                <option value="Published">Published</option>
                <option value="Draft">Draft</option>
                <option value="Archived">Archived</option>
              </select>
            </div>

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between p-3 rounded-lg border border-slate-200/80 bg-slate-50/50">
                <div className="flex items-center gap-2.5">
                  <Power size={15} className="text-[#6C1D5F] shrink-0" />
                  <div>
                    <p className="text-[12.5px] font-semibold text-slate-800">Active Course</p>
                    <p className="text-[11px] text-slate-400">Visible in student portal when published</p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={active}
                  aria-label="Toggle active status"
                  onClick={() => setActive(!active)}
                  className={cn(
                    "relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0",
                    active ? "bg-[#6C1D5F]" : "bg-slate-300"
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform",
                      active ? "translate-x-5" : "translate-x-0"
                    )}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg border border-slate-200/80 bg-slate-50/50">
                <div className="flex items-center gap-2.5">
                  <Star size={15} className="text-amber-500 shrink-0" />
                  <div>
                    <p className="text-[12.5px] font-semibold text-slate-800">Featured Course</p>
                    <p className="text-[11px] text-slate-400">Highlight in Featured catalog tab</p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={featured}
                  aria-label="Toggle featured status"
                  onClick={() => setFeatured(!featured)}
                  className={cn(
                    "relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0",
                    featured ? "bg-[#6C1D5F]" : "bg-slate-300"
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform",
                      featured ? "translate-x-5" : "translate-x-0"
                    )}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Readiness summary */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-2.5">
            <h4 className="text-[12px] font-bold text-slate-700 flex items-center gap-1.5">
              <Sparkles size={14} className="text-[#6C1D5F]" /> Section Summary
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px]">
              <button
                type="button"
                onClick={() => setActiveTab("basic")}
                className="flex items-center justify-between px-3 py-2 rounded-md bg-white border border-slate-200/80 hover:border-[#6C1D5F]/40 text-left cursor-pointer"
              >
                <span className="font-medium text-slate-700">Basic Details</span>
                <span className={cn("font-semibold", title.trim() && categoryId ? "text-emerald-600" : "text-amber-600")}>
                  {title.trim() && categoryId ? "Complete" : "Required fields missing"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("media")}
                className="flex items-center justify-between px-3 py-2 rounded-md bg-white border border-slate-200/80 hover:border-[#6C1D5F]/40 text-left cursor-pointer"
              >
                <span className="font-medium text-slate-700">Media & Highlights</span>
                <span className="font-medium text-slate-500">
                  {nonEmptyTakeaways} takeaway{nonEmptyTakeaways === 1 ? "" : "s"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("description")}
                className="flex items-center justify-between px-3 py-2 rounded-md bg-white border border-slate-200/80 hover:border-[#6C1D5F]/40 text-left cursor-pointer"
              >
                <span className="font-medium text-slate-700">Description</span>
                <span className="font-medium text-slate-500">
                  {description.trim() || curriculum.trim() ? "Added" : "Optional"}
                </span>
              </button>
              <div className="flex items-center justify-between px-3 py-2 rounded-md bg-white border border-slate-200/80">
                <span className="font-medium text-slate-700">Visibility</span>
                <span className="font-semibold text-[#6C1D5F]">
                  {status} · {active ? "Active" : "Inactive"}
                </span>
              </div>
            </div>
          </div>

          {/* Dedicated publishing action (kept distinct from ordinary saving) */}
          {status !== "Published" && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-[#6C1D5F]/20 bg-[#6C1D5F]/[0.04]">
              <div>
                <p className="text-[13px] font-bold text-[#6C1D5F]">Ready to publish?</p>
                <p className="text-[11.5px] text-slate-500">
                  Publishing makes this course live according to its Active visibility flag.
                </p>
              </div>
              <Button
                type="button"
                onClick={handlePublishNow}
                disabled={submitting}
                className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-[12.5px] font-bold px-4 h-9 shrink-0 cursor-pointer"
              >
                <Send size={13} className="mr-1.5" />
                {isEditMode ? "Publish Changes" : "Publish Course"}
              </Button>
            </div>
          )}
        </div>
      </FormTabPanel>

      {/* Consistent Bottom Action Bar */}
      <FormActionBar
        isDirty={isDirty}
        submitting={submitting}
        validationErrorCount={validationErrorCount}
        statusText={
          isDirty
            ? "Unsaved changes"
            : isEditMode
              ? `Editing course · Status: ${status}`
              : "New course"
        }
        onCancel={handleCancel}
        onPrevious={isFirstStep ? undefined : goPrevious}
        onNext={isLastStep ? undefined : goNext}
        showSubmit={isLastStep}
        onSaveDraft={handleSaveDraft}
        draftLabel="Save Draft"
        submitLabel={isEditMode ? "Save Changes" : "Create Course"}
        submittingLabel={isEditMode ? "Saving..." : "Creating..."}
      />
    </form>
  );
}
