import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { toast } from "sonner";
import categoryService from "@/features/categories/services/categoryService";
import { publishDataSync } from "@/shared/utils/dataSync";
import { getApiErrorMessage } from "@/shared/utils/apiError";
import useUnsavedChanges from "@/shared/hooks/useUnsavedChanges";
import useTabStepNavigation from "@/shared/hooks/useTabStepNavigation";

export const CATEGORY_TABS = [
  { id: "basic", label: "Basic Info" },
  { id: "branding", label: "Branding" },
  { id: "description", label: "Description" },
  { id: "publishing", label: "Publishing" },
];

const INITIAL_FORM = {
  name: "",
  slug: "",
  parentCat: "",
  emoji: "",
  accentColor: "",
  hexInput: "",
  shortDesc: "",
  longDesc: "",
  status: "Published",
  visibleCatalog: true,
  featured: false,
  allowEnroll: true,
  showNav: false,
  tags: [],
};

const FIELD_TO_TAB = {
  name: "basic",
  slug: "basic",
  parentCat: "basic",
  emoji: "branding",
  accentColor: "branding",
  hexInput: "branding",
  shortDesc: "description",
  longDesc: "description",
  status: "publishing",
};

const toSlug = (val) =>
  String(val || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-");

export default function useCreateCategory() {
  const navigate = useNavigate();
  const { id } = useParams();
  const location = useLocation();
  const searchId = new URLSearchParams(location.search).get("id");
  const categoryId = id || searchId;
  const isEditMode = Boolean(categoryId);

  const [activeTab, setActiveTab] = useState("basic");
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(isEditMode);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);

  const [form, setForm] = useState(INITIAL_FORM);
  const submittingRef = useRef(false);
  const [initialSnapshot, setInitialSnapshot] = useState(
    JSON.stringify({ form: INITIAL_FORM, hasImage: false, preview: "" })
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    if (!categoryId) {
      setInitialSnapshot(
        JSON.stringify({
          form: INITIAL_FORM,
          hasImage: false,
          preview: "",
        })
      );
      setLoading(false);
      return;
    }

    let mounted = true;
    async function loadCategory() {
      setLoading(true);
      setError("");
      setNotFound(false);
      try {
        const cat = await categoryService.getCategoryById(categoryId);
        if (!mounted) return;
        if (cat) {
          const nextForm = {
            name: cat.name || "",
            slug: cat.slug || toSlug(cat.name || ""),
            parentCat: cat.parentCat || "",
            emoji: cat.emoji || "",
            accentColor: cat.accentColor || "",
            hexInput: cat.accentColor || "",
            shortDesc: cat.description || "",
            longDesc: cat.longDesc || "",
            status: cat.publishState || "Published",
            visibleCatalog: cat.visibleCatalog !== false,
            featured: Boolean(cat.featured),
            allowEnroll: cat.allowEnroll !== false,
            showNav: Boolean(cat.showNav),
            tags: cat.tags || [],
          };
          let previewUrl = "";
          if (cat.image) {
            const isBase64 = cat.image.startsWith("data:image/") || !cat.image.includes("/");
            previewUrl =
              isBase64 && !cat.image.startsWith("data:image/")
                ? `data:image/png;base64,${cat.image}`
                : cat.image;
          }

          setForm(nextForm);
          setSlugManuallyEdited(Boolean(cat.slug));
          setImagePreview(previewUrl);
          setImageFile(null);
          setInitialSnapshot(
            JSON.stringify({
              form: nextForm,
              hasImage: false,
              preview: previewUrl,
            })
          );
        } else {
          setNotFound(true);
        }
      } catch (err) {
        console.error("Error loading category:", err);
        if (mounted) {
          setError("Category not found.");
          setNotFound(true);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadCategory();
    return () => {
      mounted = false;
    };
  }, [categoryId]);

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        form,
        hasImage: Boolean(imageFile),
        preview: imagePreview,
      }),
    [form, imageFile, imagePreview]
  );

  const isDirty = useMemo(
    () => !loading && !notFound && currentSnapshot !== initialSnapshot,
    [loading, notFound, currentSnapshot, initialSnapshot]
  );

  const unsavedGuard = useUnsavedChanges({ isDirty });

  const clearFieldError = useCallback((field) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setError("");
  }, []);

  const update = useCallback(
    (field, value) => {
      setForm((prev) => {
        const next = { ...prev, [field]: value };
        if (field === "name" && !slugManuallyEdited) {
          next.slug = toSlug(value);
        }
        return next;
      });
      if (field === "slug") setSlugManuallyEdited(true);
      clearFieldError(field);
      if (field === "name") clearFieldError("slug");
    },
    [slugManuallyEdited, clearFieldError]
  );

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        toast.error("Cover image must be 2 MB or smaller.");
        return;
      }
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const removeTag = (tag) =>
    update(
      "tags",
      form.tags.filter((t) => t !== tag)
    );

  const validateAll = useCallback(() => {
    const errors = {};
    if (!form.name.trim()) {
      errors.name = "Category name is required.";
    } else if (form.name.trim().length > 60) {
      errors.name = "Category name must be 60 characters or less.";
    }

    if (form.slug.trim() && !/^[a-z0-9-]+$/.test(form.slug.trim())) {
      errors.slug = "URL slug can only contain lowercase letters, numbers, and hyphens.";
    }

    if (form.hexInput.trim() && !/^#[0-9a-fA-F]{6}$/.test(form.hexInput.trim())) {
      errors.hexInput = "Enter a valid 6-digit hex color (e.g. #6C1D5F).";
    }

    if (form.shortDesc.length > 160) {
      errors.shortDesc = "Short description must be 160 characters or less.";
    }

    return errors;
  }, [form]);

  const tabErrors = useMemo(() => {
    const counts = { basic: 0, branding: 0, description: 0, publishing: 0 };
    Object.keys(fieldErrors).forEach((field) => {
      const tabId = FIELD_TO_TAB[field] || "basic";
      counts[tabId] = (counts[tabId] || 0) + 1;
    });
    return counts;
  }, [fieldErrors]);

  const { isFirstStep, isLastStep, goPrevious, goNext } = useTabStepNavigation({
    tabs: CATEGORY_TABS,
    activeTab,
    setActiveTab,
    validateAll,
    getTabForField: (field) => FIELD_TO_TAB[field] || "basic",
    setFieldErrors,
    submitting,
  });

  const handleSubmit = async (publishStateOverride) => {
    if (submittingRef.current) return;

    const errors = validateAll();
    setFieldErrors(errors);
    setError("");

    const errorKeys = Object.keys(errors);
    if (errorKeys.length > 0) {
      const firstInvalidTab =
        CATEGORY_TABS.find((t) => errorKeys.some((f) => FIELD_TO_TAB[f] === t.id))?.id || "basic";
      setActiveTab(firstInvalidTab);
      const firstField = errorKeys.find((f) => FIELD_TO_TAB[f] === firstInvalidTab) || errorKeys[0];
      toast.error(errors[firstField]);
      setTimeout(() => {
        document.querySelector(`[data-field="${firstField}"]`)?.focus?.();
      }, 40);
      return;
    }

    const effectivePublishState =
      typeof publishStateOverride === "string" && publishStateOverride.trim()
        ? publishStateOverride
        : form.status;

    submittingRef.current = true;
    setSubmitting(true);

    try {
      const fd = new FormData();
      fd.append("name", form.name.trim());
      fd.append("description", form.shortDesc);
      fd.append("publishState", effectivePublishState);
      fd.append("status", effectivePublishState === "Published" ? "Active" : "Inactive");
      if (imageFile) {
        fd.append("image", imageFile);
      }
      fd.append("slug", form.slug || "");
      fd.append("parentCat", form.parentCat || "");
      fd.append("emoji", form.emoji || "");
      fd.append("accentColor", form.accentColor || "");
      fd.append("longDesc", form.longDesc || "");
      fd.append("visibleCatalog", form.visibleCatalog);
      fd.append("featured", form.featured);
      fd.append("allowEnroll", form.allowEnroll);
      fd.append("showNav", form.showNav);
      if (form.tags && form.tags.length > 0) {
        form.tags.forEach((tag) => fd.append("tags", tag));
      } else {
        fd.append("tags", "");
      }

      if (categoryId) {
        await categoryService.updateCategory(categoryId, fd);
      } else {
        await categoryService.createCategory(fd);
      }

      const nextSavedForm = { ...form, status: effectivePublishState };
      setInitialSnapshot(
        JSON.stringify({
          form: nextSavedForm,
          hasImage: false,
          preview: imagePreview,
        })
      );
      unsavedGuard.allowNextNavigation();
      publishDataSync(["categories", "courses"]);

      toast.success(
        effectivePublishState === "Draft"
          ? "Category draft saved."
          : isEditMode
            ? "Category changes saved."
            : "Category created successfully."
      );
      navigate("/categories");
    } catch (err) {
      const msg = getApiErrorMessage(
        err,
        `Failed to ${categoryId ? "update" : "create"} category.`
      );
      setError(msg);
      toast.error(msg);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleCancel = () => {
    unsavedGuard.confirmNavigation(() => navigate("/categories"));
  };

  return {
    activeTab,
    setActiveTab,
    submitting,
    loading,
    notFound,
    isEditMode,
    error,
    setError,
    fieldErrors,
    tabErrors,
    isDirty,
    unsavedGuard,
    imageFile,
    setImageFile,
    imagePreview,
    setImagePreview,
    handleImageChange,
    form,
    setForm,
    update,
    removeTag,
    handleSubmit,
    handleCancel,
    isFirstStep,
    isLastStep,
    goPrevious,
    goNext,
  };
}
