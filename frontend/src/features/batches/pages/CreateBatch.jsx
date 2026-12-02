import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ChevronRight,
  Search,
  X,
  Info,
  Sliders,
  Users,
  Calendar as CalendarIcon,
  Send,
} from "lucide-react";
import AppLayout from "@/app/layouts/AppLayout";
import batchService from "../services/batchService";
import assignmentService from "@/features/assessments/assignments/services/assignmentService";
import { Calendar } from "@/shared/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/components/ui/popover";
import { format, parseISO } from "date-fns";
import { cn } from "@/lib/utils";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Card, CardContent } from "@/shared/components/ui/card";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { Spinner } from "@/shared/components/ui/spinner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import { FormTabs, FormTabPanel, FieldError } from "@/shared/components/form/FormTabs";
import FormActionBar from "@/shared/components/form/FormActionBar";
import UnsavedChangesDialog from "@/shared/components/form/UnsavedChangesDialog";
import useUnsavedChanges from "@/shared/hooks/useUnsavedChanges";

const BATCH_TABS = [
  { id: "basic", label: "Basic Details", icon: Info },
  { id: "capacity", label: "Capacity & Settings", icon: Sliders },
  { id: "enrollment", label: "Enrollment", icon: Users },
];

const FIELD_TO_TAB = {
  batchName: "basic",
  selectedCourse: "basic",
  startDate: "basic",
  endDate: "basic",
  capacity: "capacity",
  minEnrollment: "capacity",
};

const EMPTY_SNAPSHOT = JSON.stringify({
  batchName: "",
  selectedCourse: "",
  startDate: "",
  endDate: "",
  timezone: "(GMT+05:30) Mumbai, Kolkata",
  capacity: "",
  minEnrollment: "",
  instructor: "",
  batchStatus: "Active",
  selectedStudentIds: [],
});

export default function CreateBatch() {
  const navigate = useNavigate();
  const { id: editId } = useParams();
  const isEdit = Boolean(editId);

  const [activeTab, setActiveTab] = useState("basic");
  const [courses, setCourses] = useState([]);
  const [students, setStudents] = useState([]);
  const [loadingBatch, setLoadingBatch] = useState(isEdit);

  // Form state
  const [batchName, setBatchName] = useState("");
  const [selectedCourse, setSelectedCourse] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [timezone, setTimezone] = useState("(GMT+05:30) Mumbai, Kolkata");
  const [capacity, setCapacity] = useState("");
  const [minEnrollment, setMinEnrollment] = useState("");
  const [instructor, setInstructor] = useState("");
  const [batchStatus, setBatchStatus] = useState("Active");

  // Students
  const [studentSearch, setStudentSearch] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const submittingRef = useRef(false);
  const [initialSnapshot, setInitialSnapshot] = useState(EMPTY_SNAPSHOT);

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        batchName,
        selectedCourse,
        startDate,
        endDate,
        timezone,
        capacity,
        minEnrollment,
        instructor,
        batchStatus,
        selectedStudentIds,
      }),
    [
      batchName,
      selectedCourse,
      startDate,
      endDate,
      timezone,
      capacity,
      minEnrollment,
      instructor,
      batchStatus,
      selectedStudentIds,
    ]
  );

  useEffect(() => {
    let mounted = true;
    assignmentService
      .getCourses()
      .then((data) => {
        if (mounted) setCourses(data || []);
      })
      .catch(() => {
        if (mounted) setCourses([]);
      });

    assignmentService
      .getStudents()
      .then((data) => {
        if (mounted) setStudents(data || []);
      })
      .catch(() => {
        if (mounted) setStudents([]);
      });

    if (isEdit) {
      setLoadingBatch(true);
      batchService
        .getBatchById(editId)
        .then((batch) => {
          if (!mounted) return;
          if (batch) {
            const loaded = {
              batchName: batch.name || "",
              selectedCourse: batch.course || "",
              startDate: batch.startDate || "",
              endDate: batch.endDate || "",
              timezone: batch.timezone || "(GMT+05:30) Mumbai, Kolkata",
              capacity: batch.capacity?.toString() || "",
              minEnrollment: batch.minEnrollment?.toString() || "",
              instructor: batch.instructor || "",
              batchStatus: batch.status || "Active",
              selectedStudentIds: batch.studentIds || [],
            };
            setBatchName(loaded.batchName);
            setSelectedCourse(loaded.selectedCourse);
            setStartDate(loaded.startDate);
            setEndDate(loaded.endDate);
            setTimezone(loaded.timezone);
            setCapacity(loaded.capacity);
            setMinEnrollment(loaded.minEnrollment);
            setInstructor(loaded.instructor);
            setBatchStatus(loaded.batchStatus);
            setSelectedStudentIds(loaded.selectedStudentIds);
            setInitialSnapshot(JSON.stringify(loaded));
          }
        })
        .catch(() => {
          if (mounted) toast.error("Failed to load batch details.");
        })
        .finally(() => {
          if (mounted) setLoadingBatch(false);
        });
    } else {
      setInitialSnapshot(EMPTY_SNAPSHOT);
      setLoadingBatch(false);
    }

    return () => {
      mounted = false;
    };
  }, [isEdit, editId]);

  const isDirty = useMemo(
    () => !loadingBatch && currentSnapshot !== initialSnapshot,
    [loadingBatch, currentSnapshot, initialSnapshot]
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

  const availableStudents = useMemo(
    () =>
      students.filter(
        (s) =>
          !selectedStudentIds.includes(s.id) &&
          (s.name?.toLowerCase().includes(studentSearch.toLowerCase()) ||
            String(s.id || "")
              .toLowerCase()
              .includes(studentSearch.toLowerCase()))
      ),
    [students, selectedStudentIds, studentSearch]
  );

  const selectedStudents = useMemo(
    () => students.filter((s) => selectedStudentIds.includes(s.id)),
    [students, selectedStudentIds]
  );

  const toggleSelect = (id) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const removeStudent = (id) => {
    setSelectedStudentIds((prev) => prev.filter((s) => s !== id));
  };

  const validateAll = useCallback(() => {
    const errors = {};
    if (!batchName.trim()) {
      errors.batchName = "Batch Name is required.";
    }
    if (!selectedCourse) {
      errors.selectedCourse = "Please select a course.";
    }
    if (!startDate) {
      errors.startDate = "Start date is required.";
    }
    if (!endDate) {
      errors.endDate = "End date is required.";
    } else if (startDate && endDate < startDate) {
      errors.endDate = "End date must be on or after the start date.";
    }

    if (capacity !== "" && (Number.isNaN(Number(capacity)) || Number(capacity) < 1)) {
      errors.capacity = "Student limit must be at least 1.";
    }
    if (
      minEnrollment !== "" &&
      (Number.isNaN(Number(minEnrollment)) || Number(minEnrollment) < 0)
    ) {
      errors.minEnrollment = "Min enrollment cannot be negative.";
    }
    if (
      capacity !== "" &&
      minEnrollment !== "" &&
      Number(minEnrollment) > Number(capacity)
    ) {
      errors.minEnrollment = "Min enrollment cannot exceed student limit.";
    }

    return errors;
  }, [batchName, selectedCourse, startDate, endDate, capacity, minEnrollment]);

  const tabErrors = useMemo(() => {
    const counts = { basic: 0, capacity: 0, enrollment: 0 };
    Object.keys(fieldErrors).forEach((field) => {
      const tabId = FIELD_TO_TAB[field] || "basic";
      counts[tabId] = (counts[tabId] || 0) + 1;
    });
    return counts;
  }, [fieldErrors]);

  const submitBatch = async (statusOverride) => {
    if (submittingRef.current) return;

    const errors = validateAll();
    setFieldErrors(errors);
    setSubmitError("");

    const errorKeys = Object.keys(errors);
    if (errorKeys.length > 0) {
      const firstInvalidTab =
        BATCH_TABS.find((t) => errorKeys.some((f) => FIELD_TO_TAB[f] === t.id))?.id || "basic";
      setActiveTab(firstInvalidTab);
      const firstField = errorKeys.find((f) => FIELD_TO_TAB[f] === firstInvalidTab) || errorKeys[0];
      toast.error(errors[firstField]);
      setTimeout(() => {
        document.querySelector(`[data-field="${firstField}"]`)?.focus?.();
      }, 40);
      return;
    }

    const effectiveStatus = statusOverride || batchStatus || "Active";
    submittingRef.current = true;
    setIsSaving(true);

    const payload = {
      name: batchName.trim(),
      course: selectedCourse,
      startDate,
      endDate,
      timezone,
      capacity: parseInt(capacity, 10) || 50,
      minEnrollment: parseInt(minEnrollment, 10) || 10,
      instructor,
      enrolled: selectedStudentIds.length,
      studentIds: selectedStudentIds,
      status: effectiveStatus,
    };

    try {
      if (isEdit) {
        await batchService.updateBatch(editId, payload);
      } else {
        await batchService.createBatch(payload);
      }

      setInitialSnapshot(currentSnapshot);
      unsavedGuard.allowNextNavigation();
      toast.success(
        effectiveStatus === "Upcoming"
          ? "Batch draft saved."
          : isEdit
            ? "Batch updated successfully."
            : "Batch created successfully."
      );
      navigate("/trainer/batches");
    } catch {
      const msg = "Failed to save batch. Please try again.";
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      submittingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    submitBatch(null);
  };

  const handleCancel = () => {
    unsavedGuard.confirmNavigation(() => navigate("/trainer/batches"));
  };

  const initials = (name) =>
    String(name || "")
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);

  const tabs = BATCH_TABS.map((t) => ({
    ...t,
    badge: t.id === "enrollment" ? selectedStudentIds.length : undefined,
    errorCount: tabErrors[t.id] || 0,
    hasError: (tabErrors[t.id] || 0) > 0,
  }));

  return (
    <AppLayout>
      <div className="space-y-5 max-w-6xl pb-12" style={{ fontFamily: "'Geist', sans-serif" }}>
        {/* Breadcrumb + Compact Header */}
        <div>
          <nav className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            <button
              type="button"
              onClick={handleCancel}
              className="hover:text-[#6C1D5F] transition-colors cursor-pointer"
            >
              Batches
            </button>
            <ChevronRight size={11} className="text-slate-300" />
            <span className="text-slate-700 font-bold">
              {isEdit ? "Edit Batch" : "Create Batch"}
            </span>
          </nav>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            {isEdit ? "Edit Batch" : "Create New Batch"}
          </h1>
          <p className="text-slate-400 text-xs mt-0.5">
            Configure academic schedule, capacity settings, and enrolled learners.
          </p>
        </div>

        {loadingBatch ? (
          <div className="bg-white border border-slate-200 rounded-xl p-16 flex flex-col items-center justify-center text-slate-400">
            <Spinner className="w-7 h-7 text-[#6C1D5F] mb-3" />
            <p className="text-xs font-semibold">Loading batch data...</p>
          </div>
        ) : (
          <div className="grid grid-cols-12 gap-5 items-start">
            {/* Left Tabbed Form */}
            <form
              noValidate
              onSubmit={handleFormSubmit}
              className="col-span-12 lg:col-span-8 space-y-4"
            >
              <FormTabs
                tabs={tabs}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                idPrefix="batch"
                ariaLabel="Batch form sections"
              />

              {submitError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2"
                >
                  <Info size={14} />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Tab 1: Basic Details */}
              <FormTabPanel id="basic" activeTab={activeTab} idPrefix="batch">
                <Card className="bg-white border border-slate-200 shadow-xs p-5 text-left">
                  <h3 className="text-[14px] font-bold text-slate-800 border-b border-slate-100 pb-3 mb-4 flex items-center gap-2">
                    <Info size={15} className="text-[#6C1D5F]" /> Basic Information
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                        Batch Name <span className="text-rose-500">*</span>
                      </label>
                      <Input
                        data-field="batchName"
                        type="text"
                        aria-invalid={Boolean(fieldErrors.batchName)}
                        className={cn(
                          "w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-[13px] text-slate-800 focus:border-[#6C1D5F] focus:bg-white h-10 font-medium",
                          fieldErrors.batchName && "border-rose-400"
                        )}
                        placeholder="e.g., B-2024-Q3 Advanced Cloud Architect"
                        value={batchName}
                        onChange={(e) => {
                          setBatchName(e.target.value);
                          clearFieldError("batchName");
                        }}
                      />
                      <FieldError message={fieldErrors.batchName} />
                    </div>

                    <div>
                      <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                        Course Selection <span className="text-rose-500">*</span>
                      </label>
                      <Select
                        value={selectedCourse}
                        onValueChange={(val) => {
                          setSelectedCourse(val);
                          clearFieldError("selectedCourse");
                        }}
                      >
                        <SelectTrigger
                          data-field="selectedCourse"
                          aria-invalid={Boolean(fieldErrors.selectedCourse)}
                          className={cn(
                            "w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-[13px] text-slate-700 h-10 font-medium",
                            fieldErrors.selectedCourse && "border-rose-400"
                          )}
                        >
                          <SelectValue placeholder="Select a Course" />
                        </SelectTrigger>
                        <SelectContent>
                          {courses.map((c) => (
                            <SelectItem key={c.id} value={c.title}>
                              {c.title}
                            </SelectItem>
                          ))}
                          <SelectItem value="Cloud Native Engineering">
                            Cloud Native Engineering
                          </SelectItem>
                          <SelectItem value="Data Engineering Masters">
                            Data Engineering Masters
                          </SelectItem>
                          <SelectItem value="Full-stack JavaScript">
                            Full-stack JavaScript
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <FieldError message={fieldErrors.selectedCourse} />
                    </div>

                    <div>
                      <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                        Time Zone
                      </label>
                      <Select value={timezone} onValueChange={setTimezone}>
                        <SelectTrigger className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-[13px] text-slate-700 h-10 font-medium">
                          <SelectValue placeholder="Select Time Zone" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="(GMT+05:30) Mumbai, Kolkata">
                            (GMT+05:30) Mumbai, Kolkata
                          </SelectItem>
                          <SelectItem value="(GMT+00:00) London, Lisbon">
                            (GMT+00:00) London, Lisbon
                          </SelectItem>
                          <SelectItem value="(GMT-05:00) New York, Toronto">
                            (GMT-05:00) New York, Toronto
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex flex-col">
                      <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                        Start Date <span className="text-rose-500">*</span>
                      </label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            data-field="startDate"
                            variant="outline"
                            type="button"
                            className={cn(
                              "w-full justify-start text-left font-normal border border-slate-200 bg-slate-50 hover:bg-slate-100/50 rounded-lg text-slate-700 text-xs h-10 px-3.5 cursor-pointer",
                              !startDate && "text-muted-foreground",
                              fieldErrors.startDate && "border-rose-400"
                            )}
                          >
                            <CalendarIcon className="mr-2 h-4 w-4 text-slate-400" />
                            {startDate ? format(parseISO(startDate), "PPP") : <span>Pick start date</span>}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0 bg-white border border-slate-200 shadow-md" align="start">
                          <Calendar
                            mode="single"
                            selected={startDate ? parseISO(startDate) : undefined}
                            onSelect={(date) => {
                              setStartDate(date ? format(date, "yyyy-MM-dd") : "");
                              clearFieldError("startDate");
                              clearFieldError("endDate");
                            }}
                            initialFocus
                            className="[--primary:#6C1D5F] [--primary-foreground:#ffffff] [--accent:rgba(108,29,95,0.1)] [--accent-foreground:#6C1D5F]"
                          />
                        </PopoverContent>
                      </Popover>
                      <FieldError message={fieldErrors.startDate} />
                    </div>

                    <div className="flex flex-col">
                      <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                        End Date <span className="text-rose-500">*</span>
                      </label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            data-field="endDate"
                            variant="outline"
                            type="button"
                            className={cn(
                              "w-full justify-start text-left font-normal border border-slate-200 bg-slate-50 hover:bg-slate-100/50 rounded-lg text-slate-700 text-xs h-10 px-3.5 cursor-pointer",
                              !endDate && "text-muted-foreground",
                              fieldErrors.endDate && "border-rose-400"
                            )}
                          >
                            <CalendarIcon className="mr-2 h-4 w-4 text-slate-400" />
                            {endDate ? format(parseISO(endDate), "PPP") : <span>Pick end date</span>}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0 bg-white border border-slate-200 shadow-md" align="start">
                          <Calendar
                            mode="single"
                            selected={endDate ? parseISO(endDate) : undefined}
                            onSelect={(date) => {
                              setEndDate(date ? format(date, "yyyy-MM-dd") : "");
                              clearFieldError("endDate");
                            }}
                            initialFocus
                            className="[--primary:#6C1D5F] [--primary-foreground:#ffffff] [--accent:rgba(108,29,95,0.1)] [--accent-foreground:#6C1D5F]"
                          />
                        </PopoverContent>
                      </Popover>
                      <FieldError message={fieldErrors.endDate} />
                    </div>
                  </div>
                </Card>
              </FormTabPanel>

              {/* Tab 2: Capacity & Settings */}
              <FormTabPanel id="capacity" activeTab={activeTab} idPrefix="batch">
                <Card className="bg-white border border-slate-200 shadow-xs p-5 text-left space-y-4">
                  <h3 className="text-[14px] font-bold text-slate-800 border-b border-slate-100 pb-3 flex items-center gap-2">
                    <Sliders size={15} className="text-[#6C1D5F]" /> Capacity & Settings
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                        Student Limit
                      </label>
                      <Input
                        data-field="capacity"
                        type="number"
                        min="1"
                        className={cn(
                          "w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-[13px] text-slate-700 focus:border-[#6C1D5F] focus:bg-white h-10",
                          fieldErrors.capacity && "border-rose-400"
                        )}
                        placeholder="50"
                        value={capacity}
                        onChange={(e) => {
                          setCapacity(e.target.value);
                          clearFieldError("capacity");
                          clearFieldError("minEnrollment");
                        }}
                      />
                      <FieldError message={fieldErrors.capacity} />
                    </div>

                    <div>
                      <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                        Min Enrollment
                      </label>
                      <Input
                        data-field="minEnrollment"
                        type="number"
                        min="0"
                        className={cn(
                          "w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-[13px] text-slate-700 focus:border-[#6C1D5F] focus:bg-white h-10",
                          fieldErrors.minEnrollment && "border-rose-400"
                        )}
                        placeholder="10"
                        value={minEnrollment}
                        onChange={(e) => {
                          setMinEnrollment(e.target.value);
                          clearFieldError("minEnrollment");
                        }}
                      />
                      <FieldError message={fieldErrors.minEnrollment} />
                    </div>

                    <div>
                      <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                        Instructor
                      </label>
                      <Select value={instructor} onValueChange={setInstructor}>
                        <SelectTrigger className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-[13px] text-slate-700 h-10 font-medium">
                          <SelectValue placeholder="Select Instructor" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Dr. Elena Richards">Dr. Elena Richards</SelectItem>
                          <SelectItem value="Prof. Marcus Thorne">Prof. Marcus Thorne</SelectItem>
                          <SelectItem value="Sarah Jenkins">Sarah Jenkins</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                        Batch Status
                      </label>
                      <Select value={batchStatus} onValueChange={setBatchStatus}>
                        <SelectTrigger className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-[13px] text-slate-700 h-10 font-medium">
                          <SelectValue placeholder="Select Status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Active">Active</SelectItem>
                          <SelectItem value="Upcoming">Upcoming (Draft)</SelectItem>
                          <SelectItem value="Completed">Completed</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {batchStatus !== "Active" && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-[#6C1D5F]/20 bg-[#6C1D5F]/[0.04]">
                      <div>
                        <p className="text-[12.5px] font-bold text-[#6C1D5F]">Activate Cohort?</p>
                        <p className="text-[11px] text-slate-500">
                          Activate immediately instead of keeping this batch in {batchStatus}.
                        </p>
                      </div>
                      <Button
                        type="button"
                        disabled={isSaving}
                        onClick={() => {
                          setBatchStatus("Active");
                          submitBatch("Active");
                        }}
                        className="bg-[#6C1D5F] hover:bg-[#4A1E47] text-white text-xs font-bold h-8 px-3.5 cursor-pointer shrink-0"
                      >
                        <Send size={12} className="mr-1.5" /> Activate Now
                      </Button>
                    </div>
                  )}
                </Card>
              </FormTabPanel>

              {/* Tab 3: Enrollment */}
              <FormTabPanel id="enrollment" activeTab={activeTab} idPrefix="batch">
                <Card className="bg-white border border-slate-200 shadow-xs p-5 text-left space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h3 className="text-[14px] font-bold text-slate-800 flex items-center gap-2">
                      <Users size={15} className="text-[#6C1D5F]" /> Learner Enrollment
                    </h3>
                    <span className="text-xs font-bold text-[#6C1D5F]">
                      {selectedStudentIds.length} Selected
                    </span>
                  </div>

                  <div className="relative">
                    <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 z-10" />
                    <Input
                      type="text"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-4 text-xs font-medium text-slate-700 focus:border-[#6C1D5F] focus:bg-white h-9"
                      placeholder="Search by name or student ID..."
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 h-60">
                    <div className="border border-slate-200 rounded-lg overflow-hidden flex flex-col">
                      <div className="bg-slate-50 px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 shrink-0">
                        Available Learners ({availableStudents.length})
                      </div>
                      <div className="flex-1 overflow-y-auto p-1">
                        {availableStudents.length === 0 ? (
                          <div className="flex items-center justify-center h-full text-xs text-slate-400">
                            No matching learners available
                          </div>
                        ) : (
                          availableStudents.map((s) => (
                            <div
                              key={s.id}
                              onClick={() => toggleSelect(s.id)}
                              className="flex items-center gap-2.5 p-2 hover:bg-slate-50 transition-colors cursor-pointer rounded-md"
                            >
                              <Checkbox
                                checked={selectedStudentIds.includes(s.id)}
                                onCheckedChange={() => toggleSelect(s.id)}
                              />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-slate-700 truncate">{s.name}</p>
                                <p className="text-[10px] text-slate-400 truncate">ID: {s.id}</p>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-lg overflow-hidden flex flex-col">
                      <div className="bg-slate-50 px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 flex items-center justify-between shrink-0">
                        <span>Enrolled Learners ({selectedStudents.length})</span>
                        {selectedStudentIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedStudentIds([])}
                            className="text-[#6C1D5F] hover:underline font-bold text-[10px] cursor-pointer"
                          >
                            Clear All
                          </button>
                        )}
                      </div>
                      <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
                        {selectedStudents.length === 0 ? (
                          <div className="flex items-center justify-center h-full text-xs text-slate-400">
                            No learners selected
                          </div>
                        ) : (
                          selectedStudents.map((s) => (
                            <div
                              key={s.id}
                              className="flex items-center justify-between p-2 bg-[#6C1D5F]/5 rounded-md border border-[#6C1D5F]/15"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="w-6 h-6 rounded-full bg-[#6C1D5F]/15 text-[#6C1D5F] flex items-center justify-center text-[9px] font-bold shrink-0">
                                  {initials(s.name)}
                                </div>
                                <span className="text-xs font-semibold text-slate-700 truncate">
                                  {s.name}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeStudent(s.id)}
                                aria-label={`Remove ${s.name}`}
                                className="text-slate-400 hover:text-rose-500 cursor-pointer shrink-0 p-1"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </Card>
              </FormTabPanel>

              <FormActionBar
                isDirty={isDirty}
                submitting={isSaving}
                validationErrorCount={Object.keys(fieldErrors).length}
                statusText={
                  isDirty
                    ? "Unsaved changes"
                    : isEdit
                      ? `Editing batch · Status: ${batchStatus}`
                      : "New batch"
                }
                onCancel={handleCancel}
                onSaveDraft={() => submitBatch("Upcoming")}
                draftLabel="Save Draft"
                submitLabel={isEdit ? "Save Changes" : "Create Batch"}
                submittingLabel={isEdit ? "Saving..." : "Creating..."}
              />
            </form>

            {/* Right: Live Batch Summary Sidebar */}
            <div className="col-span-12 lg:col-span-4 lg:sticky lg:top-20 space-y-4">
              <Card className="bg-white border border-slate-200 shadow-xs overflow-hidden">
                <div className="bg-[#6C1D5F] px-5 py-3.5">
                  <h3 className="text-white font-bold text-sm">Batch Summary</h3>
                </div>
                <CardContent className="p-4 space-y-3.5 text-left">
                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-slate-400 font-semibold">Batch Name</span>
                      <span className="font-bold text-slate-700 text-right truncate">
                        {batchName || "—"}
                      </span>
                    </div>
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-slate-400 font-semibold">Course</span>
                      <span className="font-bold text-slate-700 text-right truncate">
                        {selectedCourse || "—"}
                      </span>
                    </div>
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-slate-400 font-semibold">Enrollment</span>
                      <span className="font-bold text-slate-700">
                        {selectedStudentIds.length} / {capacity || "50"} Learners
                      </span>
                    </div>
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-slate-400 font-semibold">Schedule</span>
                      <span className="font-bold text-slate-700">
                        {startDate && endDate ? `${startDate} – ${endDate}` : "—"}
                      </span>
                    </div>
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-slate-400 font-semibold">Status</span>
                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#6C1D5F]/10 text-[#6C1D5F]">
                        {batchStatus}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 flex gap-2">
                    <Info size={14} className="text-[#6C1D5F] shrink-0 mt-0.5" />
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Switch freely between Basic Details, Capacity, and Enrollment before saving.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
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
