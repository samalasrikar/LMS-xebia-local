import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import categoryService from "@/features/categories/services/categoryService";
import courseService from "@/features/courses/services/courseService";
import { formatUpdatedLabel } from "@/shared/utils/courseFormatters";
import { publishDataSync, subscribeDataSync } from "@/shared/utils/dataSync";

export default function useCategories() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterText, setFilterText] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState("add"); // "add" | "edit" | "view"
  const [selectedCatDbId, setSelectedCatDbId] = useState(null);

  // Form fields
  const [newCatName, setNewCatName] = useState("");
  const [newCatDesc, setNewCatDesc] = useState("");
  const [newCatImageFile, setNewCatImageFile] = useState(null);
  const [newCatImagePreview, setNewCatImagePreview] = useState("");
  const [newCatStatus, setNewCatStatus] = useState("Active");
  const [newCatEmoji, setNewCatEmoji] = useState("");
  const [newCatAccentColor, setNewCatAccentColor] = useState("");
  const [newCatTags, setNewCatTags] = useState([]);
  const [featured, setNewCatFeatured] = useState(false);
  const [newCatLongDesc, setNewCatLongDesc] = useState("");
  const [newCatPublishState, setNewCatPublishState] = useState("Published");
  const [newCatSlug, setNewCatSlug] = useState("");
  const [newCatParentCat, setNewCatParentCat] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = useState(null); // { dbId, name }
  const [deleting, setDeleting] = useState(false);

  const fetchCategories = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const [categoriesData, coursesData] = await Promise.all([
        categoryService.getAllCategories(),
        courseService.getAllCourses(),
      ]);
      const coursesList = coursesData || [];

      if (categoriesData && categoriesData.length > 0) {
        const mapped = categoriesData.map((cat) => {
          const catCourses = coursesList.filter((c) => Number(c.categoryId) === Number(cat.id));
          const learners = catCourses.reduce((sum, c) => sum + (c.learners || 0), 0);
          return {
            id: `CAT-${1000 + cat.id}`,
            dbId: cat.id,
            name: cat.name,
            description: cat.description || "No description provided.",
            courses: catCourses.length,
            learners,
            status: cat.status || "Active",
            created: formatUpdatedLabel(cat.updatedAt || cat.createdAt),
            image: cat.image || null,
            emoji: cat.emoji || "",
            accentColor: cat.accentColor || "",
            tags: cat.tags || [],
            featured: cat.featured || false,
            longDesc: cat.longDesc || "",
            publishState: cat.publishState || "Published",
            slug: cat.slug || "",
            parentCat: cat.parentCat || "",
          };
        });
        setCategories(mapped);
      } else {
        setCategories([]);
      }
    } catch (err) {
      console.error("Failed to fetch categories:", err);
      if (!silent) {
        setCategories([]);
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchCategories();
    return subscribeDataSync(["categories", "courses", "curriculum"], () => {
      fetchCategories({ silent: true });
    });
  }, [fetchCategories]);

  const resetForm = () => {
    setNewCatName("");
    setNewCatDesc("");
    setNewCatImageFile(null);
    setNewCatImagePreview("");
    setNewCatStatus("Active");
    setNewCatEmoji("");
    setNewCatAccentColor("");
    setNewCatTags([]);
    setNewCatFeatured(false);
    setNewCatLongDesc("");
    setNewCatPublishState("Published");
    setNewCatSlug("");
    setNewCatParentCat("");
    setErrorMsg("");
  };

  const handleImageFileChange = (file) => {
    setNewCatImageFile(file);
    setNewCatImagePreview(URL.createObjectURL(file));
  };

  const openAdd = () => {
    resetForm();
    setModalMode("add");
    setShowModal(true);
  };

  const openView = (cat) => {
    navigate(`/categories/${cat.dbId}`);
  };

  const openEdit = (cat) => {
    navigate(`/categories/${cat.dbId}/edit`);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (modalMode === "view") {
      setShowModal(false);
      return;
    }
    if (!newCatName.trim()) {
      setErrorMsg("Category name is required.");
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      const formData = new FormData();
      formData.append("name", newCatName.trim());
      formData.append("description", newCatDesc.trim());
      formData.append("status", newCatStatus);
      if (newCatImageFile) {
        formData.append("image", newCatImageFile);
      }
      formData.append("emoji", newCatEmoji || "");
      formData.append("accentColor", newCatAccentColor || "");
      if (newCatTags && newCatTags.length > 0) {
        newCatTags.forEach(tag => formData.append("tags", tag));
      } else {
        formData.append("tags", "");
      }
      formData.append("featured", featured);
      formData.append("longDesc", newCatLongDesc || "");
      formData.append("publishState", newCatPublishState);
      formData.append("slug", newCatSlug || "");
      formData.append("parentCat", newCatParentCat || "");

      if (modalMode === "add") {
        await categoryService.createCategory(formData);
      } else if (modalMode === "edit") {
        await categoryService.updateCategory(selectedCatDbId, formData);
      }
      resetForm();
      setShowModal(false);
      await fetchCategories();
      publishDataSync(["categories", "courses"]);
    } catch (err) {
      console.error(`Failed to ${modalMode} category:`, err);
      const serverMsg = err.response?.data?.message;
      setErrorMsg(
        serverMsg || "Error processing category. Please check your connection or unique name."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const requestDelete = (cat) => {
    setDeleteTarget({ dbId: cat.dbId, name: cat.name });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await categoryService.deleteCategory(deleteTarget.dbId);
      setDeleteTarget(null);
      await fetchCategories();
      publishDataSync(["categories", "courses"]);
    } catch (err) {
      console.error("Failed to delete category:", err);
    } finally {
      setDeleting(false);
    }
  };

  const filteredCategories = categories
    .filter((cat) =>
      cat.name.toLowerCase().includes(filterText.toLowerCase())
    )
    .filter((cat) => statusFilter === "All" || cat.status === statusFilter);

  return {
    categories,
    loading,
    filterText,
    setFilterText,
    statusFilter,
    setStatusFilter,
    showModal,
    setShowModal,
    modalMode,
    setModalMode,
    selectedCatDbId,
    newCatName,
    setNewCatName,
    newCatDesc,
    setNewCatDesc,
    newCatImageFile,
    newCatImagePreview,
    newCatStatus,
    setNewCatStatus,
    newCatEmoji,
    setNewCatEmoji,
    newCatAccentColor,
    setNewCatAccentColor,
    newCatTags,
    setNewCatTags,
    newCatFeatured: featured,
    setNewCatFeatured,
    newCatLongDesc,
    setNewCatLongDesc,
    newCatPublishState,
    setNewCatPublishState,
    newCatSlug,
    setNewCatSlug,
    newCatParentCat,
    setNewCatParentCat,
    submitting,
    errorMsg,
    deleteTarget,
    setDeleteTarget,
    deleting,
    fetchCategories,
    resetForm,
    handleImageFileChange,
    openAdd,
    openView,
    openEdit,
    handleFormSubmit,
    requestDelete,
    confirmDelete,
    filteredCategories,
  };
}
