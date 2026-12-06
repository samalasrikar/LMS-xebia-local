import { useState, useMemo, useCallback, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import contentService from "@/features/content-library/services/contentService";
import subModuleService from "@/features/courses/services/subModuleService";
import moduleService from "@/features/courses/services/moduleService";
import { publishDataSync } from "@/shared/utils/dataSync";
import { queryKeys } from "@/shared/lib/queryClient";
import { useAuthScope, useCoursesQuery } from "@/shared/hooks/usePortalQueries";

export default function useContentLibrary() {
  const scope = useAuthScope();
  const [toast, setToast] = useState(null);

  // Filter States
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState("All");
  const [selectedModuleId, setSelectedModuleId] = useState("All");
  const [selectedCourseId, setSelectedCourseId] = useState("All");

  // Selection States
  const [selected, setSelected] = useState(new Set());

  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingContent, setEditingContent] = useState(null);
  const [contentTitle, setContentTitle] = useState("");
  const [contentBody, setContentBody] = useState("");
  const [contentType, setContentType] = useState("text"); // text, video, pdf
  const [videoUrl, setVideoUrl] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [targetSubModuleId, setTargetSubModuleId] = useState("");

  const coursesQuery = useCoursesQuery();
  const libraryQuery = useQuery({
    queryKey: queryKeys.contentLibrary(scope),
    queryFn: async ({ signal }) => {
      const [contentsData, submodulesData, modulesData] = await Promise.all([
        contentService.getAllContents({ signal }),
        subModuleService.getAllSubModules({ signal }),
        moduleService.getAllModules({ signal }),
      ]);
      return {
        contents: Array.isArray(contentsData) ? contentsData : [],
        submodules: Array.isArray(submodulesData) ? submodulesData : [],
        modules: Array.isArray(modulesData) ? modulesData : [],
      };
    },
  });

  const contents = useMemo(
    () => libraryQuery.data?.contents || [],
    [libraryQuery.data]
  );
  const submodules = useMemo(
    () => libraryQuery.data?.submodules || [],
    [libraryQuery.data]
  );
  const modules = useMemo(
    () => libraryQuery.data?.modules || [],
    [libraryQuery.data]
  );
  const courses = useMemo(
    () => (Array.isArray(coursesQuery.data) ? coursesQuery.data : []),
    [coursesQuery.data]
  );

  useEffect(() => {
    if (!targetSubModuleId && submodules.length > 0) {
      setTargetSubModuleId(String(submodules[0].id));
    }
  }, [submodules, targetSubModuleId]);

  const loading = libraryQuery.isPending && libraryQuery.data === undefined;
  const isError = libraryQuery.isError && libraryQuery.data === undefined;
  const isRefreshing = (libraryQuery.isFetching || coursesQuery.isFetching) && !loading;

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const loadData = useCallback(async () => {
    await Promise.all([libraryQuery.refetch(), coursesQuery.refetch()]);
  }, [libraryQuery, coursesQuery]);

  // Helper: Get item type
  const getContentItemType = (item) => {
    if (item.videoUrl && item.videoUrl.trim().length > 0) return "Video";
    if (item.pdfUrl && item.pdfUrl.trim().length > 0) return "PDF";
    return "Text";
  };

  // Filtering Logic
  const filteredContents = contents.filter((item) => {
    const type = getContentItemType(item);
    const subMod = submodules.find((sm) => sm.id === item.subModuleId);
    
    const matchesSearch = 
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.content && item.content.toLowerCase().includes(searchQuery.toLowerCase()));
    
    const matchesType = selectedType === "All" || type === selectedType;
    
    const matchesModule = 
      selectedModuleId === "All" || 
      (subMod && String(subMod.moduleId) === selectedModuleId);

    const matchesCourse = 
      selectedCourseId === "All" ||
      (subMod && (() => {
        const parentMod = modules.find((m) => m.id === subMod.moduleId);
        return parentMod && String(parentMod.courseId) === selectedCourseId;
      })());

    return matchesSearch && matchesType && matchesModule && matchesCourse;
  });

  // Selection handlers
  const handleToggleSelect = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleToggleAll = () => {
    if (selected.size === filteredContents.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filteredContents.map((c) => c.id)));
    }
  };



  // Action: Add / Edit Open
  const handleOpenModal = (item = null) => {
    if (item) {
      setEditingContent(item);
      setContentTitle(item.title);
      setContentBody(item.content || "");
      const type = getContentItemType(item);
      setContentType(type.toLowerCase());
      setVideoUrl(item.videoUrl || "");
      setPdfUrl(item.pdfUrl || "");
      setTargetSubModuleId(String(item.subModuleId));
    } else {
      setEditingContent(null);
      setContentTitle("");
      setContentBody("");
      setContentType("text");
      setVideoUrl("");
      setPdfUrl("");
      if (submodules.length > 0) {
        setTargetSubModuleId(String(submodules[0].id));
      }
    }
    setIsModalOpen(true);
  };

  // Action: Save Form
  const handleSubmitForm = async (e) => {
    if (e) e.preventDefault();
    if (!contentTitle.trim()) {
      showToast("Content title is required.", "error");
      return;
    }
    if (!targetSubModuleId) {
      showToast("Please assign a submodule.", "error");
      return;
    }

    const payload = {
      title: contentTitle.trim(),
      subModuleId: Number(targetSubModuleId),
      content: contentType === "text" ? contentBody.trim() : "",
      videoUrl: contentType === "video" ? videoUrl.trim() : "",
      pdfUrl: contentType === "pdf" ? pdfUrl.trim() : "",
    };

    try {
      if (editingContent) {
        await contentService.updateContent(editingContent.id, payload);
        showToast("Content updated successfully.");
      } else {
        await contentService.createContent(payload);
        showToast("Content created successfully.");
      }
      setIsModalOpen(false);
      await loadData();
      publishDataSync(["courses", "curriculum"]);
    } catch (err) {
      console.error(err);
      showToast("Failed to save content.", "error");
    }
  };

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Action: Delete Single
  const handleDeleteSingle = (id) => {
    setDeleteTarget({ type: "single", id, label: "this content item" });
  };

  // Action: Delete Bulk
  const handleDeleteBulk = () => {
    if (selected.size === 0) return;
    setDeleteTarget({ type: "bulk", label: `${selected.size} selected items` });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === "single") {
        await contentService.deleteContent(deleteTarget.id);
        showToast("Content item deleted.");
        setSelected((prev) => {
          const next = new Set(prev);
          next.delete(deleteTarget.id);
          return next;
        });
      } else {
        await Promise.all(
          Array.from(selected).map((id) => contentService.deleteContent(id))
        );
        showToast(`${selected.size} items deleted.`);
        setSelected(new Set());
      }
      setDeleteTarget(null);
      await loadData();
      publishDataSync(["courses", "curriculum"]);
    } catch (err) {
      console.error(err);
      showToast("Failed to delete content.", "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleCourseChange = (val) => {
    setSelectedCourseId(val);
    setSelectedModuleId("All");
  };

  return {
    contents,
    submodules,
    modules,
    courses,
    loading,
    isError,
    isRefreshing,
    toast,
    setToast,
    searchQuery,
    setSearchQuery,
    selectedType,
    setSelectedType,
    selectedModuleId,
    setSelectedModuleId,
    selectedCourseId,
    setSelectedCourseId: handleCourseChange,
    selected,
    setSelected,
    isModalOpen,
    setIsModalOpen,
    editingContent,
    contentTitle,
    setContentTitle,
    contentBody,
    setContentBody,
    contentType,
    setContentType,
    videoUrl,
    setVideoUrl,
    pdfUrl,
    setPdfUrl,
    targetSubModuleId,
    setTargetSubModuleId,
    getContentItemType,
    filteredContents,
    handleToggleSelect,
    handleToggleAll,
    handleOpenModal,
    handleSubmitForm,
    handleDeleteSingle,
    handleDeleteBulk,
    deleteTarget,
    setDeleteTarget,
    deleting,
    confirmDelete,
    loadData,
  };
}
