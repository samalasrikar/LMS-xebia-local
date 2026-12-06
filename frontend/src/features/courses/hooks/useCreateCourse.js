import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import courseService from "@/features/courses/services/courseService";
import categoryService from "@/features/categories/services/categoryService";
import contentService from "@/features/content-library/services/contentService";
import { publishDataSync } from "@/shared/utils/dataSync";
import { getApiErrorMessage } from "@/shared/utils/apiError";
import useUnsavedChanges from "@/shared/hooks/useUnsavedChanges";
import useTabStepNavigation from "@/shared/hooks/useTabStepNavigation";

export const COURSE_TABS = [
  { id: "basic", label: "Basic Details" },
  { id: "media", label: "Media & Highlights" },
  { id: "description", label: "Description" },
  { id: "publishing", label: "Publishing" },
];

export const generateSlug = (val) =>
  String(val || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9 -]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");

const INITIAL_SNAPSHOT = JSON.stringify({
  title: "",
  slug: "",
  description: "",
  curriculum: "",
  difficulty: "Beginner",
  durationNum: "40",
  durationUnit: "Hours",
  categoryId: "",
  thumbnail: "",
  status: "Published",
  active: true,
  featured: false,
  language: "English",
  targetAudience: "",
  hasCertificate: false,
  currency: "USD ($)",
  price: "0.00",
  courseCode: "",
  teaserVideoUrl: "",
  takeaways: [""],
  prerequisites: "",
});

const FIELD_TO_TAB = {
  title: "basic",
  courseCode: "basic",
  slug: "basic",
  categoryId: "basic",
  durationNum: "basic",
  price: "basic",
  thumbnail: "media",
  teaserVideoUrl: "media",
  description: "description",
  curriculum: "description",
  status: "publishing",
};

const isValidHttpUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

export default function useCreateCourse() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);

  // Tab & validation states
  const [activeTab, setActiveTab] = useState("basic");
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [loadError, setLoadError] = useState("");

  // Form states
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [description, setDescription] = useState("");
  const [curriculum, setCurriculum] = useState("");
  const [difficulty, setDifficulty] = useState("Beginner");
  const [durationNum, setDurationNum] = useState("40");
  const [durationUnit, setDurationUnit] = useState("Hours");
  const [categoryId, setCategoryId] = useState("");
  const [thumbnail, setThumbnail] = useState("");
  const [status, setStatus] = useState("Published");
  const [active, setActive] = useState(true);
  const [featured, setFeatured] = useState(false);

  const [language, setLanguage] = useState("English");
  const [targetAudience, setTargetAudience] = useState("");
  const [hasCertificate, setHasCertificate] = useState(false);
  const [currency, setCurrency] = useState("USD ($)");
  const [price, setPrice] = useState("0.00");

  const [courseCode, setCourseCode] = useState("");
  const [teaserVideoUrl, setTeaserVideoUrl] = useState("");
  const [takeaways, setTakeaways] = useState([""]);
  const [prerequisites, setPrerequisites] = useState("");

  // UI / API states
  const [categories, setCategories] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingThumbnail, setUploadingThumbnail] = useState(false);
  const [uploadingTeaserVideo, setUploadingTeaserVideo] = useState(false);
  const [teaserVideoUploadProgress, setTeaserVideoUploadProgress] = useState(0);
  const [loadingCourse, setLoadingCourse] = useState(isEditMode);
  const submittingRef = useRef(false);
  const [initialSnapshot, setInitialSnapshot] = useState(INITIAL_SNAPSHOT);

  const buildSnapshot = useCallback(
    (overrides = {}) =>
      JSON.stringify({
        title,
        slug,
        description,
        curriculum,
        difficulty,
        durationNum,
        durationUnit,
        categoryId,
        thumbnail,
        status,
        active,
        featured,
        language,
        targetAudience,
        hasCertificate,
        currency,
        price,
        courseCode,
        teaserVideoUrl,
        takeaways,
        prerequisites,
        ...overrides,
      }),
    [
      title,
      slug,
      description,
      curriculum,
      difficulty,
      durationNum,
      durationUnit,
      categoryId,
      thumbnail,
      status,
      active,
      featured,
      language,
      targetAudience,
      hasCertificate,
      currency,
      price,
      courseCode,
      teaserVideoUrl,
      takeaways,
      prerequisites,
    ]
  );

  useEffect(() => {
    let mounted = true;

    async function fetchData() {
      try {
        const data = await categoryService.getAllCategories();
        if (mounted && data) setCategories(data);
      } catch (err) {
        console.error("Failed to load categories:", err);
      }

      if (isEditMode) {
        setLoadingCourse(true);
        setLoadError("");
        try {
          const course = await courseService.getCourseById(id);
          if (!mounted) return;
          if (course) {
            const parsedTitle = course.title || "";
            const parsedSlug = course.slug || generateSlug(parsedTitle);
            let parsedDurNum = "40";
            let parsedDurUnit = "Hours";
            if (course.duration) {
              const numMatch = course.duration.match(/^\d+/);
              const unitMatch = course.duration.match(/[a-zA-Z]+/);
              if (numMatch) parsedDurNum = numMatch[0];
              if (unitMatch) {
                const unit = unitMatch[0].toLowerCase();
                if (unit.startsWith("hour")) parsedDurUnit = "Hours";
                else if (unit.startsWith("day")) parsedDurUnit = "Days";
                else if (unit.startsWith("week")) parsedDurUnit = "Weeks";
              }
            }
            const parsedCatId = course.categoryId ? String(course.categoryId) : "";
            const parsedDesc = course.description || "";
            const parsedCurriculum = course.curriculum || "";
            const parsedDifficulty = course.difficulty || "Beginner";
            const parsedThumbnail = course.thumbnail || "";
            const parsedStatus = course.status || "Published";
            const parsedActive = course.active !== false;
            const parsedFeatured = Boolean(course.featured);
            const parsedLanguage = course.language || "English";
            const parsedAudience = course.targetAudience || "";
            const parsedHasCert = Boolean(course.hasCertificate);
            const parsedCurrency = course.currency || "USD ($)";
            const parsedPrice = course.price ?? "0.00";
            const parsedCode = course.courseCode || "";
            const parsedVideo = course.teaserVideoUrl || "";
            const parsedTakeaways =
              course.takeaways && course.takeaways.length > 0 ? course.takeaways : [""];
            const parsedPrereq = course.prerequisites || "";

            setTitle(parsedTitle);
            setSlug(parsedSlug);
            setSlugManuallyEdited(Boolean(course.slug));
            setDescription(parsedDesc);
            setCurriculum(parsedCurriculum);
            setDifficulty(parsedDifficulty);
            setDurationNum(parsedDurNum);
            setDurationUnit(parsedDurUnit);
            setCategoryId(parsedCatId);
            setThumbnail(parsedThumbnail);
            setStatus(parsedStatus);
            setActive(parsedActive);
            setFeatured(parsedFeatured);
            setLanguage(parsedLanguage);
            setTargetAudience(parsedAudience);
            setHasCertificate(parsedHasCert);
            setCurrency(parsedCurrency);
            setPrice(parsedPrice);
            setCourseCode(parsedCode);
            setTeaserVideoUrl(parsedVideo);
            setTakeaways(parsedTakeaways);
            setPrerequisites(parsedPrereq);

            setInitialSnapshot(
              JSON.stringify({
                title: parsedTitle,
                slug: parsedSlug,
                description: parsedDesc,
                curriculum: parsedCurriculum,
                difficulty: parsedDifficulty,
                durationNum: parsedDurNum,
                durationUnit: parsedDurUnit,
                categoryId: parsedCatId,
                thumbnail: parsedThumbnail,
                status: parsedStatus,
                active: parsedActive,
                featured: parsedFeatured,
                language: parsedLanguage,
                targetAudience: parsedAudience,
                hasCertificate: parsedHasCert,
                currency: parsedCurrency,
                price: parsedPrice,
                courseCode: parsedCode,
                teaserVideoUrl: parsedVideo,
                takeaways: parsedTakeaways,
                prerequisites: parsedPrereq,
              })
            );
          } else {
            setLoadError("Course not found.");
          }
        } catch (err) {
          console.error("Failed to load course:", err);
          if (mounted) {
            setLoadError(getApiErrorMessage(err, "Failed to load course data."));
          }
        } finally {
          if (mounted) setLoadingCourse(false);
        }
      } else {
        setInitialSnapshot(INITIAL_SNAPSHOT);
        setLoadingCourse(false);
      }
    }

    fetchData();
    return () => {
      mounted = false;
    };
  }, [id, isEditMode]);

  const isDirty = useMemo(
    () => !loadingCourse && buildSnapshot() !== initialSnapshot,
    [loadingCourse, buildSnapshot, initialSnapshot]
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

  const handleTitleChange = (val) => {
    setTitle(val);
    clearFieldError("title");
    if (!slugManuallyEdited) {
      setSlug(generateSlug(val));
      clearFieldError("slug");
    }
  };

  const handleSlugChange = (val) => {
    setSlugManuallyEdited(true);
    setSlug(val);
    clearFieldError("slug");
  };

  const handleThumbnailFileChange = async (e) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFieldErrors((prev) => ({
        ...prev,
        thumbnail: "Thumbnail image must be smaller than 5 MB.",
      }));
      input.value = "";
      return;
    }

    const allowedImageTypes = ["image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp"];
    if (file.type && !allowedImageTypes.includes(file.type.toLowerCase())) {
      setFieldErrors((prev) => ({
        ...prev,
        thumbnail: "Only JPEG, PNG, GIF, and WEBP images are supported.",
      }));
      input.value = "";
      return;
    }

    setUploadingThumbnail(true);
    try {
      const result = await contentService.uploadFile(file, { category: "image" });
      setThumbnail(result.url);
      clearFieldError("thumbnail");
      toast.success("Thumbnail uploaded!");
    } catch (err) {
      const msg = getApiErrorMessage(err, "Failed to upload thumbnail image.");
      setFieldErrors((prev) => ({ ...prev, thumbnail: msg }));
      toast.error(msg);
    } finally {
      setUploadingThumbnail(false);
      input.value = "";
    }
  };

  const handleTeaserVideoFileChange = async (e) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 200 * 1024 * 1024) {
      setFieldErrors((prev) => ({
        ...prev,
        teaserVideoUrl: "Preview video must be smaller than 200 MB.",
      }));
      input.value = "";
      return;
    }

    setUploadingTeaserVideo(true);
    setTeaserVideoUploadProgress(0);
    try {
      const result = await contentService.uploadFile(file, {
        category: "video",
        onProgress: setTeaserVideoUploadProgress,
      });
      setTeaserVideoUrl(result.url);
      clearFieldError("teaserVideoUrl");
      toast.success("Preview video uploaded!");
    } catch (err) {
      const msg = getApiErrorMessage(err, "Failed to upload preview video.");
      setFieldErrors((prev) => ({ ...prev, teaserVideoUrl: msg }));
      toast.error(msg);
    } finally {
      setUploadingTeaserVideo(false);
      setTeaserVideoUploadProgress(0);
      input.value = "";
    }
  };

  const getCombinedDuration = () => `${durationNum || "0"} ${durationUnit}`;

  const validateAll = useCallback(() => {
    const errors = {};

    if (!title.trim()) {
      errors.title = "Course title is required.";
    } else if (title.trim().length > 200) {
      errors.title = "Course title must be 200 characters or less.";
    }

    if (!categoryId) {
      errors.categoryId = "Please select a category.";
    }

    if (slug.trim() && !/^[a-z0-9-]+$/.test(slug.trim())) {
      errors.slug = "Slug can only contain lowercase letters, numbers, and hyphens.";
    }

    if (durationNum !== "" && (Number.isNaN(Number(durationNum)) || Number(durationNum) < 0)) {
      errors.durationNum = "Estimated time must be zero or a positive number.";
    }

    if (price !== "" && (Number.isNaN(Number(price)) || Number(price) < 0)) {
      errors.price = "Price cannot be negative.";
    }

    const trimmedThumb = thumbnail.trim();
    if (
      trimmedThumb &&
      !trimmedThumb.startsWith("data:image/") &&
      !trimmedThumb.startsWith("/uploads/") &&
      !isValidHttpUrl(trimmedThumb)
    ) {
      errors.thumbnail = "Enter a valid image URL (https://...) or upload an image file.";
    }

    const trimmedVideo = teaserVideoUrl.trim();
    if (
      trimmedVideo &&
      !trimmedVideo.startsWith("/uploads/") &&
      !isValidHttpUrl(trimmedVideo)
    ) {
      errors.teaserVideoUrl = "Enter a valid preview video URL (https://...) or upload a video file.";
    }

    if (description.trim().length > 1000) {
      errors.description = "Short description must be 1000 characters or less.";
    }

    return errors;
  }, [title, categoryId, slug, durationNum, price, thumbnail, teaserVideoUrl, description]);

  const tabErrors = useMemo(() => {
    const counts = { basic: 0, media: 0, description: 0, publishing: 0 };
    Object.keys(fieldErrors).forEach((field) => {
      const tabId = FIELD_TO_TAB[field] || "basic";
      counts[tabId] = (counts[tabId] || 0) + 1;
    });
    return counts;
  }, [fieldErrors]);

  const { isFirstStep, isLastStep, goPrevious, goNext } = useTabStepNavigation({
    tabs: COURSE_TABS,
    activeTab,
    setActiveTab,
    validateAll,
    getTabForField: (field) => FIELD_TO_TAB[field] || "basic",
    setFieldErrors,
    submitting,
  });

  const prepareCourseData = (statusVal) => ({
    title: title.trim(),
    description: description.trim(),
    curriculum: curriculum.trim(),
    difficulty,
    duration: getCombinedDuration(),
    thumbnail:
      thumbnail.trim() ||
      "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=60",
    categoryId: Number(categoryId),
    status: statusVal,
    active,
    featured,
    slug: slug.trim(),
    language,
    targetAudience: targetAudience.trim(),
    hasCertificate,
    currency,
    price: price === "" ? "0.00" : String(price),
    courseCode: courseCode.trim(),
    teaserVideoUrl: teaserVideoUrl.trim(),
    takeaways: takeaways.map((t) => t.trim()).filter(Boolean),
    prerequisites: prerequisites.trim(),
  });

  const submitCourseWithStatus = async (statusOverride) => {
    if (submittingRef.current) return;

    const errors = validateAll();
    setFieldErrors(errors);
    setSubmitError("");

    const errorKeys = Object.keys(errors);
    if (errorKeys.length > 0) {
      const firstInvalidTab =
        COURSE_TABS.find((t) => errorKeys.some((field) => FIELD_TO_TAB[field] === t.id))?.id || "basic";
      setActiveTab(firstInvalidTab);
      const firstField = errorKeys.find((field) => FIELD_TO_TAB[field] === firstInvalidTab) || errorKeys[0];
      toast.error(errors[firstField]);
      setTimeout(() => {
        const el = document.querySelector(`[data-field="${firstField}"]`);
        el?.focus?.();
      }, 40);
      return;
    }

    const effectiveStatus = statusOverride || status || "Published";

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const courseData = prepareCourseData(effectiveStatus);
      if (isEditMode) {
        await courseService.updateCourse(id, courseData);
      } else {
        await courseService.createCourse(courseData);
      }

      setInitialSnapshot(buildSnapshot({ status: effectiveStatus }));
      unsavedGuard.allowNextNavigation();
      publishDataSync(["courses", "curriculum", "categories"]);

      const actionLabel =
        effectiveStatus === "Draft"
          ? "Course draft saved."
          : isEditMode
            ? "Course changes saved."
            : "Course created successfully.";
      toast.success(actionLabel);
      navigate("/courses");
    } catch (err) {
      console.error(`Failed to ${isEditMode ? "update" : "create"} course:`, err);
      const msg = getApiErrorMessage(
        err,
        `Failed to ${isEditMode ? "update" : "create"} course. Please try again.`
      );
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSaveCourse = (e) => {
    if (e) {
      e.preventDefault();
      if (!isLastStep) {
        goNext();
        return;
      }
    }
    submitCourseWithStatus(null);
  };

  const handleSaveDraft = (e) => {
    if (e) e.preventDefault();
    submitCourseWithStatus("Draft");
  };

  const handlePublishNow = (e) => {
    if (e) e.preventDefault();
    setStatus("Published");
    submitCourseWithStatus("Published");
  };

  const handleCancel = () => {
    unsavedGuard.confirmNavigation(() => navigate("/courses"));
  };

  const activeCategoryName =
    categories.find((cat) => String(cat.dbId || cat.id) === String(categoryId))?.name ||
    "Select Category";

  return {
    isEditMode,
    activeTab,
    setActiveTab,
    fieldErrors,
    tabErrors,
    clearFieldError,
    submitError,
    loadError,
    isDirty,
    unsavedGuard,
    title,
    slug,
    setSlug: handleSlugChange,
    description,
    setDescription: (val) => {
      setDescription(val);
      clearFieldError("description");
    },
    curriculum,
    setCurriculum: (val) => {
      setCurriculum(val);
      clearFieldError("curriculum");
    },
    difficulty,
    setDifficulty,
    durationNum,
    setDurationNum: (val) => {
      setDurationNum(val);
      clearFieldError("durationNum");
    },
    durationUnit,
    setDurationUnit,
    categoryId,
    setCategoryId: (val) => {
      setCategoryId(val);
      clearFieldError("categoryId");
    },
    thumbnail,
    setThumbnail: (val) => {
      setThumbnail(val);
      clearFieldError("thumbnail");
    },
    status,
    setStatus: (val) => {
      setStatus(val);
      clearFieldError("status");
    },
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
    setPrice: (val) => {
      setPrice(val);
      clearFieldError("price");
    },
    courseCode,
    setCourseCode: (val) => {
      setCourseCode(val);
      clearFieldError("courseCode");
    },
    teaserVideoUrl,
    setTeaserVideoUrl: (val) => {
      setTeaserVideoUrl(val);
      clearFieldError("teaserVideoUrl");
    },
    takeaways,
    setTakeaways,
    prerequisites,
    setPrerequisites,
    categories,
    submitting,
    uploadingThumbnail,
    uploadingTeaserVideo,
    teaserVideoUploadProgress,
    loadingCourse,
    handleTitleChange,
    handleThumbnailFileChange,
    handleTeaserVideoFileChange,
    handleSaveCourse,
    handleSaveDraft,
    handlePublishNow,
    handleCancel,
    isFirstStep,
    isLastStep,
    goPrevious,
    goNext,
    activeCategoryName,
    getCombinedDuration,
  };
}
