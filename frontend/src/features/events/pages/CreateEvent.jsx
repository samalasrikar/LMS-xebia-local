import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ChevronRight,
  Image,
  MapPin,
  Calendar as CalendarIcon,
  Info,
  Upload,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  ListChecks,
  AlertCircle,
} from "lucide-react";
import AppLayout from "@/app/layouts/AppLayout";
import eventService from "../services/eventService";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Textarea } from "@/shared/components/ui/textarea";
import { Calendar } from "@/shared/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/components/ui/popover";
import { ProtectedImage } from "@/features/courses/components/curriculum/ProtectedMedia";
import { Spinner } from "@/shared/components/ui/spinner";
import { format, parseISO, isValid } from "date-fns";
import { cn } from "@/lib/utils";
import { getApiErrorMessage } from "@/shared/utils/apiError";
import { FormTabs, FormTabPanel, FieldError } from "@/shared/components/form/FormTabs";
import FormActionBar from "@/shared/components/form/FormActionBar";
import UnsavedChangesDialog from "@/shared/components/form/UnsavedChangesDialog";
import useUnsavedChanges from "@/shared/hooks/useUnsavedChanges";
import useTabStepNavigation from "@/shared/hooks/useTabStepNavigation";

const EVENT_TABS = [
  { id: "basic", label: "Event Details", icon: Info },
  { id: "media", label: "Banner & Media", icon: Image },
  { id: "schedule", label: "Schedule & Deadlines", icon: CalendarIcon },
  { id: "agenda", label: "Day-by-Day Agenda", icon: ListChecks },
];

const getTabForField = (field) => {
  if (field === "title" || field === "description" || field === "location") return "basic";
  if (field === "banner") return "media";
  if (
    field === "registrationDeadline" ||
    field === "dateRange" ||
    field === "startTime" ||
    field === "endTime"
  ) {
    return "schedule";
  }
  if (field.startsWith("agenda")) return "agenda";
  return "basic";
};

export default function CreateEvent() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);

  const [activeTab, setActiveTab] = useState("basic");
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    imageUrl: "",
    location: "",
    registrationDeadline: "",
    timelineStart: "",
    timelineEnd: "",
  });
  const [timelineEntries, setTimelineEntries] = useState([]);

  const [dateRange, setDateRange] = useState({ from: undefined, to: undefined });
  const [registrationDeadlineDate, setRegistrationDeadlineDate] = useState(undefined);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");
  const [loading, setLoading] = useState(isEditMode);
  const [submitting, setSubmitting] = useState(false);

  const [imageFile, setImageFile] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");

  const submittingRef = useRef(false);
  const fileInputRef = useRef(null);

  const buildSnapshot = useCallback(
    () =>
      JSON.stringify({
        formData,
        timelineEntries,
        from: dateRange?.from ? format(dateRange.from, "yyyy-MM-dd") : "",
        to: dateRange?.to ? format(dateRange.to, "yyyy-MM-dd") : "",
        deadline: registrationDeadlineDate ? format(registrationDeadlineDate, "yyyy-MM-dd") : "",
        startTime,
        endTime,
        hasNewImage: Boolean(imageFile),
      }),
    [formData, timelineEntries, dateRange, registrationDeadlineDate, startTime, endTime, imageFile]
  );

  const [initialSnapshot, setInitialSnapshot] = useState(() =>
    JSON.stringify({
      formData: {
        title: "",
        description: "",
        imageUrl: "",
        location: "",
        registrationDeadline: "",
        timelineStart: "",
        timelineEnd: "",
      },
      timelineEntries: [],
      from: "",
      to: "",
      deadline: "",
      startTime: "09:00",
      endTime: "17:00",
      hasNewImage: false,
    })
  );

  useEffect(() => {
    if (!isEditMode) {
      setLoading(false);
      return;
    }

    let mounted = true;
    const fetchEvent = async () => {
      setLoading(true);
      try {
        const eventData = await eventService.getEventById(id);
        if (!mounted || !eventData) return;

        const nextFormData = {
          title: eventData.title || "",
          description: eventData.description || "",
          imageUrl: eventData.imageUrl || "",
          location: eventData.location || "",
          registrationDeadline: eventData.registrationDeadline
            ? eventData.registrationDeadline.split("T")[0]
            : "",
          timelineStart: eventData.timelineStart ? eventData.timelineStart.substring(0, 16) : "",
          timelineEnd: eventData.timelineEnd ? eventData.timelineEnd.substring(0, 16) : "",
        };

        let nextFrom;
        let nextTo;
        let nextStartTime = "09:00";
        let nextEndTime = "17:00";
        let nextDeadline;

        if (eventData.timelineStart) {
          const startD = parseISO(eventData.timelineStart);
          if (isValid(startD)) {
            nextFrom = startD;
            nextStartTime = `${String(startD.getHours()).padStart(2, "0")}:${String(
              startD.getMinutes()
            ).padStart(2, "0")}`;
          }
        }
        if (eventData.timelineEnd) {
          const endD = parseISO(eventData.timelineEnd);
          if (isValid(endD)) {
            nextTo = endD;
            nextEndTime = `${String(endD.getHours()).padStart(2, "0")}:${String(
              endD.getMinutes()
            ).padStart(2, "0")}`;
          }
        }
        if (eventData.registrationDeadline) {
          const deadD = parseISO(eventData.registrationDeadline);
          if (isValid(deadD)) {
            nextDeadline = deadD;
          }
        }

        const entries = eventData.timelineEntries || [];
        const sortedEntries = [...entries].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

        setFormData(nextFormData);
        setDateRange({ from: nextFrom, to: nextTo });
        setRegistrationDeadlineDate(nextDeadline);
        setStartTime(nextStartTime);
        setEndTime(nextEndTime);
        setTimelineEntries(sortedEntries);

        setInitialSnapshot(
          JSON.stringify({
            formData: nextFormData,
            timelineEntries: sortedEntries,
            from: nextFrom ? format(nextFrom, "yyyy-MM-dd") : "",
            to: nextTo ? format(nextTo, "yyyy-MM-dd") : "",
            deadline: nextDeadline ? format(nextDeadline, "yyyy-MM-dd") : "",
            startTime: nextStartTime,
            endTime: nextEndTime,
            hasNewImage: false,
          })
        );
      } catch (err) {
        if (mounted) {
          toast.error("Failed to load event details for editing.");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    fetchEvent();

    return () => {
      mounted = false;
    };
  }, [id, isEditMode]);

  const currentSnapshot = useMemo(() => buildSnapshot(), [buildSnapshot]);

  const isDirty = useMemo(
    () => !loading && currentSnapshot !== initialSnapshot,
    [loading, currentSnapshot, initialSnapshot]
  );

  const unsavedGuard = useUnsavedChanges({ isDirty });

  const clearFieldError = useCallback((field) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setSubmitError("");
  }, []);

  const addTimelineEntry = () => {
    const newDayNum = timelineEntries.length + 1;
    const formattedDay = `Day ${newDayNum < 10 ? `0${newDayNum}` : newDayNum}`;
    setTimelineEntries((prev) => [
      ...prev,
      { id: "", dayNumber: formattedDay, time: "09:00 AM", title: "", description: "" },
    ]);
  };

  const removeTimelineEntry = (index) => {
    setTimelineEntries((prev) => {
      const updated = prev.filter((_, idx) => idx !== index);
      return updated.map((item, idx) => {
        const newDayNum = idx + 1;
        return { ...item, dayNumber: `Day ${newDayNum < 10 ? `0${newDayNum}` : newDayNum}` };
      });
    });
  };

  const moveTimelineEntry = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= timelineEntries.length) return;

    setTimelineEntries((prev) => {
      const updated = [...prev];
      const temp = updated[index];
      updated[index] = updated[targetIndex];
      updated[targetIndex] = temp;
      return updated.map((item, idx) => {
        const newDayNum = idx + 1;
        return { ...item, dayNumber: `Day ${newDayNum < 10 ? `0${newDayNum}` : newDayNum}` };
      });
    });
  };

  const handleTimelineEntryChange = (index, field, value) => {
    setTimelineEntries((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
    clearFieldError(`agenda-${index}-${field}`);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    clearFieldError(name);
  };

  const handleFileChange = (file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      const msg = "File size exceeds the 5MB limit.";
      setUploadError(msg);
      toast.error(msg);
      return;
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      const msg = "Only JPEG, PNG, GIF, and WEBP image files are allowed.";
      setUploadError(msg);
      toast.error(msg);
      return;
    }

    setUploadError("");
    clearFieldError("banner");
    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") setDragActive(true);
    else if (e.type === "dragleave") setDragActive(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const validateAll = useCallback(() => {
    const errors = {};

    if (!formData.title.trim()) errors.title = "Event title is required.";
    if (!formData.description.trim()) errors.description = "Event description is required.";
    if (!formData.location.trim()) errors.location = "Event location or virtual link is required.";

    if (uploadError) errors.banner = uploadError;

    if (!registrationDeadlineDate) {
      errors.registrationDeadline = "Registration deadline is required.";
    }
    if (!dateRange || !dateRange.from || !dateRange.to) {
      errors.dateRange = "Event start and end dates are required.";
    }
    if (!startTime) errors.startTime = "Start time is required.";
    if (!endTime) errors.endTime = "End time is required.";

    if (dateRange?.from && dateRange?.to && startTime && endTime) {
      const timelineStartStr = `${format(dateRange.from, "yyyy-MM-dd")}T${startTime}`;
      const timelineEndStr = `${format(dateRange.to, "yyyy-MM-dd")}T${endTime}`;
      const startDateTime = new Date(timelineStartStr);
      const endDateTime = new Date(timelineEndStr);

      if (!isEditMode && startDateTime < new Date()) {
        errors.dateRange = "Event start date/time cannot be in the past.";
      } else if (startDateTime >= endDateTime) {
        errors.endTime = "Event end date/time must be after start date/time.";
      }

      if (registrationDeadlineDate) {
        const regDeadlineStr = format(registrationDeadlineDate, "yyyy-MM-dd");
        const deadlineDateTime = new Date(`${regDeadlineStr}T23:59:59`);
        if (deadlineDateTime > startDateTime) {
          errors.registrationDeadline =
            "Registration deadline cannot be after the event start date/time.";
        }
      }
    }

    timelineEntries.forEach((entry, idx) => {
      if (!entry.time?.trim()) errors[`agenda-${idx}-time`] = "Time slot is required.";
      if (!entry.title?.trim()) errors[`agenda-${idx}-title`] = "Session title is required.";
      if (!entry.description?.trim()) {
        errors[`agenda-${idx}-description`] = "Session description is required.";
      }
    });

    return errors;
  }, [
    formData,
    uploadError,
    registrationDeadlineDate,
    dateRange,
    startTime,
    endTime,
    isEditMode,
    timelineEntries,
  ]);

  const tabErrors = useMemo(() => {
    const counts = { basic: 0, media: 0, schedule: 0, agenda: 0 };
    Object.keys(fieldErrors).forEach((field) => {
      const tabId = getTabForField(field);
      counts[tabId] = (counts[tabId] || 0) + 1;
    });
    return counts;
  }, [fieldErrors]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current) return;

    const errors = validateAll();
    setFieldErrors(errors);
    setSubmitError("");

    const errorKeys = Object.keys(errors);
    if (errorKeys.length > 0) {
      const firstInvalidTab =
        EVENT_TABS.find((t) => errorKeys.some((f) => getTabForField(f) === t.id))?.id || "basic";
      setActiveTab(firstInvalidTab);
      const firstField = errorKeys.find((f) => getTabForField(f) === firstInvalidTab) || errorKeys[0];
      toast.error(errors[firstField]);
      setTimeout(() => {
        document.querySelector(`[data-field="${firstField}"]`)?.focus?.();
      }, 40);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    try {
      let finalImageUrl = formData.imageUrl;

      if (imageFile) {
        try {
          const uploadRes = await eventService.uploadImage(imageFile);
          finalImageUrl = uploadRes.url;
        } catch (uploadErr) {
          const errMsg = getApiErrorMessage(uploadErr, "Failed to upload banner image.");
          setUploadError(errMsg);
          setFieldErrors((prev) => ({ ...prev, banner: errMsg }));
          setActiveTab("media");
          toast.error(errMsg);
          submittingRef.current = false;
          setSubmitting(false);
          return;
        }
      }

      const timelineStartStr = `${format(dateRange.from, "yyyy-MM-dd")}T${startTime}`;
      const timelineEndStr = `${format(dateRange.to, "yyyy-MM-dd")}T${endTime}`;
      const regDeadlineStr = format(registrationDeadlineDate, "yyyy-MM-dd");

      const payload = {
        ...formData,
        imageUrl: finalImageUrl,
        registrationDeadline: `${regDeadlineStr}T23:59:59`,
        timelineStart: `${timelineStartStr}:00`,
        timelineEnd: `${timelineEndStr}:00`,
        timelineEntries,
        createdBy: "LMS Admin",
      };

      if (isEditMode) {
        await eventService.updateEvent(id, payload);
        toast.success("Event updated successfully!");
      } else {
        await eventService.createEvent(payload);
        toast.success("Event created successfully!");
      }

      setInitialSnapshot(currentSnapshot);
      unsavedGuard.allowNextNavigation();
      navigate("/admin/events");
    } catch (err) {
      const errMsg = getApiErrorMessage(
        err,
        `Failed to ${isEditMode ? "update" : "create"} event.`
      );
      setSubmitError(errMsg);
      toast.error(errMsg);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleCancel = () => {
    unsavedGuard.confirmNavigation(() => navigate("/admin/events"));
  };

  const { isFirstStep, isLastStep, goPrevious, goNext } = useTabStepNavigation({
    tabs: EVENT_TABS,
    activeTab,
    setActiveTab,
    validateAll,
    getTabForField,
    setFieldErrors,
    submitting,
  });

  const tabs = EVENT_TABS.map((t) => ({
    ...t,
    badge: t.id === "agenda" ? timelineEntries.length : undefined,
    errorCount: tabErrors[t.id] || 0,
    hasError: (tabErrors[t.id] || 0) > 0,
  }));

  return (
    <AppLayout>
      <div className="max-w-[1040px] mx-auto pb-12 space-y-5">
        {/* Compact Header & Breadcrumbs */}
        <div>
          <nav className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            <button
              type="button"
              onClick={handleCancel}
              className="hover:text-[#6C1D5F] cursor-pointer"
            >
              Events
            </button>
            <ChevronRight size={11} className="text-slate-300" />
            <span className="text-slate-700 font-bold">
              {isEditMode ? "Edit Event" : "Create Event"}
            </span>
          </nav>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            {isEditMode ? "Edit Event" : "Create New Event"}
          </h1>
          <p className="text-slate-400 text-xs mt-0.5">
            Configure your workshop, seminar, banner media, registration dates, and daily agenda.
          </p>
        </div>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-16 flex flex-col items-center justify-center text-slate-400">
            <Spinner className="w-7 h-7 text-[#6C1D5F] mb-3" />
            <p className="text-xs font-semibold">Loading event details...</p>
          </div>
        ) : (
          <form
            noValidate
            onSubmit={(e) => {
              if (!isLastStep) {
                e.preventDefault();
                goNext();
                return;
              }
              handleSubmit(e);
            }}
            className="space-y-4"
          >
            <FormTabs
              tabs={tabs}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              idPrefix="event"
              ariaLabel="Event form sections"
            />

            {submitError && (
              <div
                role="alert"
                className="px-4 py-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-center gap-2"
              >
                <AlertCircle size={15} />
                <span>{submitError}</span>
              </div>
            )}

            {/* Tab 1: Basic Details */}
            <FormTabPanel id="basic" activeTab={activeTab} idPrefix="event">
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4 text-left">
                <h3 className="text-[14px] font-bold text-slate-800 border-b border-slate-100 pb-3 flex items-center gap-2">
                  <Info size={15} className="text-[#6C1D5F]" /> Event Details
                </h3>

                <div className="space-y-1.5">
                  <Label htmlFor="eventTitle" className="text-xs font-semibold text-slate-600">
                    Event Title <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="eventTitle"
                    data-field="title"
                    name="title"
                    value={formData.title}
                    onChange={handleInputChange}
                    aria-invalid={Boolean(fieldErrors.title)}
                    className={cn(
                      "w-full h-10 px-3.5 rounded-lg border border-slate-200 bg-slate-50 text-[13px] focus:border-[#6C1D5F] focus:bg-white",
                      fieldErrors.title && "border-rose-400"
                    )}
                    placeholder="e.g. UX Design Masterclass 2026"
                  />
                  <FieldError message={fieldErrors.title} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="eventLocation" className="text-xs font-semibold text-slate-600">
                    Location <span className="text-rose-500">*</span>
                  </Label>
                  <div className="relative">
                    <MapPin size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <Input
                      id="eventLocation"
                      data-field="location"
                      name="location"
                      value={formData.location}
                      onChange={handleInputChange}
                      aria-invalid={Boolean(fieldErrors.location)}
                      className={cn(
                        "w-full h-10 pl-9 pr-3.5 rounded-lg border border-slate-200 bg-slate-50 text-[13px] focus:border-[#6C1D5F] focus:bg-white",
                        fieldErrors.location && "border-rose-400"
                      )}
                      placeholder="Online (Zoom/Teams) or Venue Address"
                    />
                  </div>
                  <FieldError message={fieldErrors.location} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="eventDesc" className="text-xs font-semibold text-slate-600">
                    Description <span className="text-rose-500">*</span>
                  </Label>
                  <Textarea
                    id="eventDesc"
                    data-field="description"
                    name="description"
                    value={formData.description}
                    onChange={handleInputChange}
                    aria-invalid={Boolean(fieldErrors.description)}
                    className={cn(
                      "w-full min-h-[120px] p-3.5 rounded-lg border border-slate-200 bg-slate-50 text-[13px] focus:border-[#6C1D5F] focus:bg-white resize-y",
                      fieldErrors.description && "border-rose-400"
                    )}
                    placeholder="Provide a detailed overview of what participants will learn..."
                  />
                  <FieldError message={fieldErrors.description} />
                </div>
              </div>
            </FormTabPanel>

            {/* Tab 2: Banner & Media */}
            <FormTabPanel id="media" activeTab={activeTab} idPrefix="event">
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4 text-left">
                <h3 className="text-[14px] font-bold text-slate-800 border-b border-slate-100 pb-3 flex items-center gap-2">
                  <Image size={15} className="text-[#6C1D5F]" /> Event Banner Image
                </h3>

                <div className="flex flex-col sm:flex-row gap-4 items-start">
                  <div className="w-full sm:w-56 h-36 rounded-xl bg-slate-50 border border-slate-200 flex flex-col items-center justify-center text-slate-400 overflow-hidden relative shrink-0">
                    {imagePreviewUrl ? (
                      <img
                        className="absolute inset-0 w-full h-full object-cover"
                        src={imagePreviewUrl}
                        alt="New Banner Preview"
                      />
                    ) : formData.imageUrl ? (
                      <ProtectedImage
                        className="absolute inset-0 w-full h-full object-cover"
                        src={formData.imageUrl}
                        alt="Existing Banner Preview"
                      />
                    ) : (
                      <>
                        <Image size={24} />
                        <span className="text-[11px] font-medium mt-1">Banner Preview</span>
                      </>
                    )}
                  </div>

                  <div className="flex-1 w-full space-y-2">
                    <div
                      data-field="banner"
                      onDragEnter={handleDrag}
                      onDragOver={handleDrag}
                      onDragLeave={handleDrag}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                      className={cn(
                        "relative w-full h-36 rounded-xl border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-all px-4 text-center",
                        dragActive
                          ? "border-[#6C1D5F] bg-[#6C1D5F]/5"
                          : "border-slate-200 bg-slate-50/50 hover:border-[#6C1D5F]"
                      )}
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        className="hidden"
                        accept="image/*"
                        onChange={(e) => {
                          if (e.target.files?.[0]) handleFileChange(e.target.files[0]);
                        }}
                      />
                      <Upload size={22} className={dragActive ? "text-[#6C1D5F]" : "text-slate-400"} />
                      <span className="text-xs font-bold text-slate-700 mt-2">
                        {imageFile ? imageFile.name : "Drag & drop banner image here, or click to browse"}
                      </span>
                      <span className="text-[11px] text-slate-400 mt-0.5">
                        JPEG, PNG, GIF, or WEBP (Max 5 MB)
                      </span>
                      {imageFile && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            setImageFile(null);
                            setImagePreviewUrl("");
                            setUploadError("");
                            clearFieldError("banner");
                          }}
                          className="absolute top-2 right-2 px-2 py-1 bg-white hover:bg-rose-50 text-rose-600 rounded text-[10.5px] font-bold border border-slate-200 cursor-pointer"
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                    <FieldError message={fieldErrors.banner || uploadError} />
                  </div>
                </div>
              </div>
            </FormTabPanel>

            {/* Tab 3: Schedule & Deadlines */}
            <FormTabPanel id="schedule" activeTab={activeTab} idPrefix="event">
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4 text-left">
                <h3 className="text-[14px] font-bold text-slate-800 border-b border-slate-100 pb-3 flex items-center gap-2">
                  <CalendarIcon size={15} className="text-[#6C1D5F]" /> Schedule & Registration Deadline
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-slate-600">
                      Deadline to Register <span className="text-rose-500">*</span>
                    </Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          data-field="registrationDeadline"
                          type="button"
                          variant="outline"
                          className={cn(
                            "w-full h-10 px-3.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 flex items-center justify-start gap-2 font-normal text-xs cursor-pointer",
                            !registrationDeadlineDate && "text-slate-400",
                            fieldErrors.registrationDeadline && "border-rose-400"
                          )}
                        >
                          <CalendarIcon size={15} className="text-slate-400 shrink-0" />
                          {registrationDeadlineDate
                            ? format(registrationDeadlineDate, "PPP")
                            : "Pick registration deadline"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0 bg-white border border-slate-200 shadow-md rounded-lg" align="start">
                        <Calendar
                          mode="single"
                          selected={registrationDeadlineDate}
                          onSelect={(d) => {
                            setRegistrationDeadlineDate(d);
                            clearFieldError("registrationDeadline");
                          }}
                          initialFocus
                          className="[--primary:#6C1D5F] [--primary-foreground:#ffffff] [--accent:rgba(108,29,95,0.1)] [--accent-foreground:#6C1D5F] rounded-md"
                        />
                      </PopoverContent>
                    </Popover>
                    <FieldError message={fieldErrors.registrationDeadline} />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-slate-600">
                      Event Date Range <span className="text-rose-500">*</span>
                    </Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          data-field="dateRange"
                          type="button"
                          variant="outline"
                          className={cn(
                            "w-full h-10 px-3.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 flex items-center justify-start gap-2 font-normal text-xs cursor-pointer",
                            (!dateRange || !dateRange.from) && "text-slate-400",
                            fieldErrors.dateRange && "border-rose-400"
                          )}
                        >
                          <CalendarIcon size={15} className="text-slate-400 shrink-0" />
                          {dateRange?.from ? (
                            dateRange.to ? (
                              <>
                                {format(dateRange.from, "LLL dd, yyyy")} –{" "}
                                {format(dateRange.to, "LLL dd, yyyy")}
                              </>
                            ) : (
                              format(dateRange.from, "LLL dd, yyyy")
                            )
                          ) : (
                            <span>Pick event start & end dates</span>
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0 bg-white border border-slate-200 shadow-md rounded-lg" align="start">
                        <Calendar
                          mode="range"
                          selected={dateRange}
                          onSelect={(range) => {
                            setDateRange(range);
                            clearFieldError("dateRange");
                            clearFieldError("endTime");
                            clearFieldError("registrationDeadline");
                          }}
                          numberOfMonths={2}
                          className="[--primary:#6C1D5F] [--primary-foreground:#ffffff] [--accent:rgba(108,29,95,0.1)] [--accent-foreground:#6C1D5F] rounded-md"
                        />
                      </PopoverContent>
                    </Popover>
                    <FieldError message={fieldErrors.dateRange} />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="eventStartTime" className="text-xs font-semibold text-slate-600">
                      Start Time <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="eventStartTime"
                      data-field="startTime"
                      type="time"
                      value={startTime}
                      onChange={(e) => {
                        setStartTime(e.target.value);
                        clearFieldError("startTime");
                        clearFieldError("endTime");
                      }}
                      className={cn(
                        "w-full h-10 px-3.5 rounded-lg border border-slate-200 bg-slate-50 focus:border-[#6C1D5F] focus:bg-white text-[13px]",
                        fieldErrors.startTime && "border-rose-400"
                      )}
                    />
                    <FieldError message={fieldErrors.startTime} />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="eventEndTime" className="text-xs font-semibold text-slate-600">
                      End Time <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="eventEndTime"
                      data-field="endTime"
                      type="time"
                      value={endTime}
                      onChange={(e) => {
                        setEndTime(e.target.value);
                        clearFieldError("endTime");
                      }}
                      className={cn(
                        "w-full h-10 px-3.5 rounded-lg border border-slate-200 bg-slate-50 focus:border-[#6C1D5F] focus:bg-white text-[13px]",
                        fieldErrors.endTime && "border-rose-400"
                      )}
                    />
                    <FieldError message={fieldErrors.endTime} />
                  </div>
                </div>
              </div>
            </FormTabPanel>

            {/* Tab 4: Day-by-Day Agenda */}
            <FormTabPanel id="agenda" activeTab={activeTab} idPrefix="event">
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4 text-left">
                <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-[14px] font-bold text-slate-800 flex items-center gap-2">
                      <ListChecks size={15} className="text-[#6C1D5F]" /> Detailed Timeline Schedule
                    </h3>
                    <p className="text-slate-400 text-[11px] mt-0.5">
                      Specify optional day-by-day session topics, slots, and activities.
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={addTimelineEntry}
                    className="flex items-center gap-1 px-3 py-1.5 bg-[#6C1D5F]/10 hover:bg-[#6C1D5F]/15 text-[#6C1D5F] rounded-lg font-bold text-xs cursor-pointer"
                    variant="ghost"
                    size="sm"
                  >
                    <Plus size={14} /> Add Day
                  </Button>
                </div>

                {timelineEntries.length === 0 ? (
                  <div className="py-8 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl bg-slate-50/40">
                    No agenda entries added yet. Click &quot;Add Day&quot; to build a multi-day schedule.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {timelineEntries.map((entry, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-xl bg-slate-50/70 border border-slate-200 space-y-3"
                      >
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-[#6C1D5F] bg-[#6C1D5F]/10 px-2.5 py-0.5 rounded">
                            {entry.dayNumber}
                          </span>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveTimelineEntry(idx, -1)}
                              variant="ghost"
                              size="icon-xs"
                              title="Move Up"
                            >
                              <ArrowUp size={14} />
                            </Button>
                            <Button
                              type="button"
                              disabled={idx === timelineEntries.length - 1}
                              onClick={() => moveTimelineEntry(idx, 1)}
                              variant="ghost"
                              size="icon-xs"
                              title="Move Down"
                            >
                              <ArrowDown size={14} />
                            </Button>
                            <Button
                              type="button"
                              onClick={() => removeTimelineEntry(idx)}
                              className="hover:bg-rose-100 hover:text-rose-600 text-slate-400 ml-1"
                              variant="ghost"
                              size="icon-xs"
                              title="Remove Day"
                            >
                              <Trash2 size={14} />
                            </Button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <span className="text-[11px] font-semibold text-slate-500">Time Slot *</span>
                            <Input
                              data-field={`agenda-${idx}-time`}
                              type="text"
                              value={entry.time}
                              onChange={(e) => handleTimelineEntryChange(idx, "time", e.target.value)}
                              placeholder="e.g. 09:00 AM"
                              className={cn(
                                "h-9 px-3 bg-white text-xs",
                                fieldErrors[`agenda-${idx}-time`] && "border-rose-400"
                              )}
                            />
                            <FieldError message={fieldErrors[`agenda-${idx}-time`]} />
                          </div>
                          <div className="md:col-span-2 space-y-1">
                            <span className="text-[11px] font-semibold text-slate-500">Session Title *</span>
                            <Input
                              data-field={`agenda-${idx}-title`}
                              type="text"
                              value={entry.title}
                              onChange={(e) => handleTimelineEntryChange(idx, "title", e.target.value)}
                              placeholder="e.g. Introduction & Fundamental Patterns"
                              className={cn(
                                "h-9 px-3 bg-white text-xs",
                                fieldErrors[`agenda-${idx}-title`] && "border-rose-400"
                              )}
                            />
                            <FieldError message={fieldErrors[`agenda-${idx}-title`]} />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-500">Session Description *</span>
                          <Textarea
                            data-field={`agenda-${idx}-description`}
                            value={entry.description}
                            onChange={(e) =>
                              handleTimelineEntryChange(idx, "description", e.target.value)
                            }
                            placeholder="Kickoff session introducing key concepts..."
                            className={cn(
                              "p-3 bg-white text-xs min-h-[64px] resize-none",
                              fieldErrors[`agenda-${idx}-description`] && "border-rose-400"
                            )}
                          />
                          <FieldError message={fieldErrors[`agenda-${idx}-description`]} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </FormTabPanel>

            <FormActionBar
              isDirty={isDirty}
              submitting={submitting}
              validationErrorCount={Object.keys(fieldErrors).length}
              statusText={
                isDirty
                  ? "Unsaved changes"
                  : isEditMode
                    ? "Editing existing event"
                    : "New event"
              }
              onCancel={handleCancel}
              onPrevious={isFirstStep ? undefined : goPrevious}
              onNext={isLastStep ? undefined : goNext}
              showSubmit={isLastStep}
              submitLabel={isEditMode ? "Save Changes" : "Create Event"}
              submittingLabel={isEditMode ? "Saving..." : "Creating..."}
            />
          </form>
        )}
      </div>

      <UnsavedChangesDialog
        open={unsavedGuard.showLeaveDialog}
        onKeepEditing={unsavedGuard.cancelLeave}
        onDiscard={unsavedGuard.proceedLeave}
      />
    </AppLayout>
  );
}
