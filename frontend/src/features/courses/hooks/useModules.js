import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import moduleService from "@/features/courses/services/moduleService";
import subModuleService from "@/features/courses/services/subModuleService";
import { publishDataSync, subscribeDataSync } from "@/shared/utils/dataSync";
import { useCoursesQuery } from "@/shared/hooks/usePortalQueries";

export default function useModules() {
  const navigate = useNavigate();
  const location = useLocation();
  const coursesQuery = useCoursesQuery();
  const courses = useMemo(
    () => (Array.isArray(coursesQuery.data) ? coursesQuery.data : []),
    [coursesQuery.data]
  );
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const selectedCourseIdRef = useRef("");
  const submittingModuleRef = useRef(false);
  const submittingSubModuleRef = useRef(false);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);

  // Curriculum Data
  const [modules, setModules] = useState([]);
  const [submodules, setSubmodules] = useState([]);
  const [activeModuleId, setActiveModuleId] = useState(null);
  const activeModuleIdRef = useRef(null);

  // Content Library confirmation dialog
  const [cbDialogTarget, setCbDialogTarget] = useState(null); // { subModuleId?, label }

  // Modals state
  const [isModuleModalOpen, setIsModuleModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState(null);
  const [moduleTitle, setModuleTitle] = useState("");
  const [moduleDescription, setModuleDescription] = useState("");

  const [isSubModuleModalOpen, setIsSubModuleModalOpen] = useState(false);
  const [editingSubModule, setEditingSubModule] = useState(null);
  const [subModuleTitle, setSubModuleTitle] = useState("");
  const [subModuleDescription, setSubModuleDescription] = useState("");

  useEffect(() => {
    selectedCourseIdRef.current = selectedCourseId;
  }, [selectedCourseId]);

  useEffect(() => {
    activeModuleIdRef.current = activeModuleId;
  }, [activeModuleId]);

  const syncSelectionFromCourses = useCallback(
    (courseList, { preserveSelection = false } = {}) => {
      const stateCourseId = location.state?.courseId || location.state?.selectedCourseId || location.state?.id;
      const searchParams = new URLSearchParams(location.search);
      const queryCourseId = searchParams.get("courseId") || searchParams.get("id");
      const currentSelected = selectedCourseIdRef.current;
      const hasCurrentSelected =
        preserveSelection &&
        currentSelected &&
        courseList.some((c) => String(c.id) === String(currentSelected));
      const targetCourseId = hasCurrentSelected
        ? currentSelected
        : stateCourseId || queryCourseId;

      if (targetCourseId) {
        const idStr = String(targetCourseId);
        setSelectedCourseId(idStr);
        selectedCourseIdRef.current = idStr;
        loadCurriculum(idStr);
      } else {
        setSelectedCourseId("");
        selectedCourseIdRef.current = "";
        loadCurriculum("");
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [location.search, location.state]
  );

  useEffect(() => {
    if (coursesQuery.data === undefined) return;
    syncSelectionFromCourses(courses, { preserveSelection: Boolean(selectedCourseIdRef.current) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courses]);

  useEffect(() => {
    return subscribeDataSync(["courses", "curriculum"], () => {
      coursesQuery.refetch();
      loadCurriculum(selectedCourseIdRef.current);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  async function loadCourses({ preserveSelection = false } = {}) {
    try {
      const result = await coursesQuery.refetch();
      const courseList = Array.isArray(result.data) ? result.data : courses;
      syncSelectionFromCourses(courseList, { preserveSelection });
    } catch (err) {
      console.error(err);
      showToast("Failed to load courses.", "error");
    }
  }

  async function loadCurriculum(courseId) {
    const targetCourseId = courseId !== undefined ? courseId : selectedCourseId;
    if (!targetCourseId) {
      setModules([]);
      setSubmodules([]);
      setActiveModuleId(null);
      return;
    }
    setLoading(true);
    try {
      const [allModules, allSubModules] = await Promise.all([
        moduleService.getAllModules(),
        subModuleService.getAllSubModules(),
      ]);

      // Filter modules for selected course
      const filteredModules = allModules.filter(
        (m) => m.courseId === Number(targetCourseId)
      );
      setModules(filteredModules);
      setSubmodules(allSubModules);

      if (filteredModules.length > 0) {
        const currentActiveMod = activeModuleIdRef.current;
        if (currentActiveMod && filteredModules.some((m) => m.id === currentActiveMod)) {
          setActiveModuleId(currentActiveMod);
        } else {
          setActiveModuleId(filteredModules[0].id);
          activeModuleIdRef.current = filteredModules[0].id;
        }
      } else {
        setActiveModuleId(null);
        activeModuleIdRef.current = null;
      }
    } catch (err) {
      console.error(err);
      showToast("Failed to load curriculum data.", "error");
    } finally {
      setLoading(false);
    }
  }

  const handleCourseSelect = (val) => {
    setSelectedCourseId(val);
    selectedCourseIdRef.current = val;
    loadCurriculum(val);
  };

  const activeModule = modules.find((m) => m.id === activeModuleId);
  const activeSubModules = submodules.filter((sm) => sm.moduleId === activeModuleId);

  // Module Actions
  const handleOpenModuleModal = (mod = null) => {
    if (mod) {
      setEditingModule(mod);
      setModuleTitle(mod.title);
      setModuleDescription(mod.description || "");
    } else {
      setEditingModule(null);
      setModuleTitle("");
      setModuleDescription("");
    }
    setIsModuleModalOpen(true);
  };

  const handleSaveModule = async (e) => {
    e.preventDefault();
    if (submittingModuleRef.current) return;
    const trimmedTitle = moduleTitle.trim();
    if (!trimmedTitle) {
      showToast("Module title is required.", "error");
      return;
    }
    if (trimmedTitle.length > 200) {
      showToast("Module title must be 200 characters or less.", "error");
      return;
    }
    if (moduleDescription.trim().length > 1000) {
      showToast("Module description must be 1000 characters or less.", "error");
      return;
    }

    submittingModuleRef.current = true;
    try {
      const payload = {
        title: trimmedTitle,
        description: moduleDescription.trim(),
        courseId: Number(selectedCourseId),
      };

      if (editingModule) {
        await moduleService.updateModule(editingModule.id, payload);
        showToast("Module updated successfully.", "success");
      } else {
        const newMod = await moduleService.createModule(payload);
        showToast("Module created successfully.", "success");
        setActiveModuleId(newMod.id);
        activeModuleIdRef.current = newMod.id;
      }
      setIsModuleModalOpen(false);
      await loadCurriculum();
      publishDataSync(["courses", "curriculum"]);
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || "Failed to save module.", "error");
    } finally {
      submittingModuleRef.current = false;
    }
  };

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const handleDeleteModule = (id) => {
    setDeleteTarget({ type: "module", id, label: "this module and all its submodules" });
  };

  // SubModule Actions
  const handleOpenSubModuleModal = (subMod = null) => {
    if (subMod && typeof subMod === "object" && !subMod.nativeEvent && subMod.title !== undefined) {
      setEditingSubModule(subMod);
      setSubModuleTitle(subMod.title);
      setSubModuleDescription(subMod.description || "");
    } else {
      setEditingSubModule(null);
      setSubModuleTitle("");
      setSubModuleDescription("");
    }
    setIsSubModuleModalOpen(true);
  };

  const handleSaveSubModule = async (e) => {
    e.preventDefault();
    if (submittingSubModuleRef.current) return;
    const trimmedTitle = subModuleTitle.trim();
    if (!trimmedTitle) {
      showToast("Submodule title is required.", "error");
      return;
    }
    if (!activeModuleId) {
      showToast("Please select a module first.", "error");
      return;
    }
    if (trimmedTitle.length > 200) {
      showToast("Submodule title must be 200 characters or less.", "error");
      return;
    }
    if (subModuleDescription.trim().length > 1000) {
      showToast("Submodule description must be 1000 characters or less.", "error");
      return;
    }

    submittingSubModuleRef.current = true;
    try {
      const payload = {
        title: trimmedTitle,
        description: subModuleDescription.trim(),
        moduleId: activeModuleId,
      };

      if (editingSubModule) {
        await subModuleService.updateSubModule(editingSubModule.id, payload);
        showToast("Submodule updated successfully.", "success");
      } else {
        await subModuleService.createSubModule(payload);
        showToast("Submodule created successfully.", "success");
      }
      setIsSubModuleModalOpen(false);
      await loadCurriculum();
      publishDataSync(["courses", "curriculum"]);
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || "Failed to save submodule.", "error");
    } finally {
      submittingSubModuleRef.current = false;
    }
  };

  const handleDeleteSubModule = (id) => {
    setDeleteTarget({ type: "submodule", id, label: "this submodule" });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === "module") {
        await moduleService.deleteModule(deleteTarget.id);
        showToast("Module deleted successfully.", "success");
        if (activeModuleId === deleteTarget.id) {
          setActiveModuleId(null);
        }
      } else {
        await subModuleService.deleteSubModule(deleteTarget.id);
        showToast("Submodule deleted successfully.", "success");
      }
      setDeleteTarget(null);
      await loadCurriculum();
      publishDataSync(["courses", "curriculum"]);
    } catch (err) {
      console.error(err);
      showToast(`Failed to delete ${deleteTarget.type}.`, "error");
    } finally {
      setDeleting(false);
    }
  };

  // Content Library navigation
  const openContentLibraryDialog = (subModuleId = null, label = null) => {
    setCbDialogTarget({ subModuleId, label });
  };

  const handleConfirmOpenContentLibrary = () => {
    if (!selectedCourseId) return;
    // Navigate to the curriculum builder for this course
    // Pass state so CurriculumBuilder can pre-select the right module/submodule
    navigate(`/courses/${selectedCourseId}/curriculum`, {
      state: {
        fromModuleManagement: true,
        preselectedModuleId: activeModuleId,
        preselectedSubModuleId: cbDialogTarget?.subModuleId ?? null,
      },
    });
    setCbDialogTarget(null);
  };

  return {
    navigate,
    courses,
    selectedCourseId,
    setSelectedCourseId: handleCourseSelect,
    loading,
    toast,
    setToast,
    modules,
    submodules,
    activeModuleId,
    setActiveModuleId,
    cbDialogTarget,
    setCbDialogTarget,
    isModuleModalOpen,
    setIsModuleModalOpen,
    editingModule,
    moduleTitle,
    setModuleTitle,
    moduleDescription,
    setModuleDescription,
    isSubModuleModalOpen,
    setIsSubModuleModalOpen,
    editingSubModule,
    subModuleTitle,
    setSubModuleTitle,
    subModuleDescription,
    setSubModuleDescription,
    activeModule,
    activeSubModules,
    handleOpenModuleModal,
    handleSaveModule,
    handleDeleteModule,
    handleOpenSubModuleModal,
    handleSaveSubModule,
    handleDeleteSubModule,
    deleteTarget,
    setDeleteTarget,
    deleting,
    confirmDelete,
    openContentLibraryDialog,
    handleConfirmOpenContentLibrary,
    loadCurriculum,
    loadCourses,
  };
}
