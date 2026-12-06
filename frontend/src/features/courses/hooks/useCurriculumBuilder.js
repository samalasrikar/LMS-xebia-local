import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import courseService from "@/features/courses/services/courseService";
import moduleService from "@/features/courses/services/moduleService";
import subModuleService from "@/features/courses/services/subModuleService";
import contentService from "@/features/content-library/services/contentService";
import categoryService from "@/features/categories/services/categoryService";
import { useAuth } from "@/features/auth/context/AuthContext";
import { publishDataSync, subscribeDataSync } from "@/shared/utils/dataSync";

export default function useCurriculumBuilder() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, refreshUser } = useAuth();
  const isTrainerMode = location.pathname.startsWith("/trainer") || user?.role === "trainer";
  const isAdmin = user?.role === "admin" && !location.pathname.startsWith("/trainer");
  const canEdit = isAdmin || Boolean(user?.canEditCourseContent);
  const storageSuffix = useMemo(() => {
    const uid = user?.userId || user?.id || "anon";
    const role = user?.role || (isTrainerMode ? "trainer" : "admin");
    return `${role}_${uid}`;
  }, [user?.userId, user?.id, user?.role, isTrainerMode]);
  const loadedStorageKey = `curriculum_builder_loaded_course_ids_${storageSuffix}`;
  const activeStorageKey = `curriculum_builder_active_course_id_${storageSuffix}`;

  /* ── Navigation state from Module Management ── */
  const navState = location.state ?? {};
  const { fromModuleManagement, preselectedModuleId, preselectedSubModuleId } = navState;

  /* ── Course & Curriculum ── */
  const [loadingCourse, setLoadingCourse] = useState(!!id);
  const [loadingCurriculum, setLoadingCurriculum] = useState(!!id);
  const [accessDenied, setAccessDenied] = useState(false);

  /* ── Multi-Course State ── */
  const [loadedCourses, setLoadedCourses] = useState([]);
  const [activeCourseId, setActiveCourseId] = useState(null);

  const changeLoadedCourses = useCallback((val) => {
    setLoadedCourses(prev => {
      const nextCourses = typeof val === "function" ? val(prev) : val;
      if (nextCourses && nextCourses.length > 0) {
        const ids = nextCourses.map(c => c.id);
        localStorage.setItem(loadedStorageKey, JSON.stringify(ids));
      } else {
        localStorage.removeItem(loadedStorageKey);
      }
      return nextCourses;
    });
  }, [loadedStorageKey]);

  const changeActiveCourseId = useCallback((val) => {
    setActiveCourseId(prev => {
      const nextId = typeof val === "function" ? val(prev) : val;
      if (nextId !== null && nextId !== undefined) {
        localStorage.setItem(activeStorageKey, String(nextId));
      } else {
        localStorage.removeItem(activeStorageKey);
      }
      return nextId;
    });
  }, [activeStorageKey]);

  const course = loadedCourses.find(c => c.id === activeCourseId) || null;
  const modules = course?.modules || [];
  const [expandedCourses, setExpandedCourses] = useState({});
  const [targetCourseId, setTargetCourseId] = useState(null);

  /* ── UI State ── */
  const [expandedModules, setExpandedModules] = useState({});
  const [activeSubModule, setActiveSubModule] = useState(null);
  const [activeBlock, setActiveBlock] = useState(null);
  const [editingBlock, setEditingBlock] = useState(null);
  const [treeSearch, setTreeSearch] = useState("");
  const [showNavBanner, setShowNavBanner] = useState(!!fromModuleManagement);
  const [saveStatus, setSaveStatus] = useState("saved"); // "saved" | "saving" | "unsaved"
  const [subModuleStatuses, setSubModuleStatuses] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("lms-submodule-statuses")) || {};
    } catch {
      return {};
    }
  });

  const toggleSubModuleStatus = (subModuleId) => {
    setSubModuleStatuses(prev => {
      const nextStatus = prev[subModuleId] === "Published" ? "Draft" : "Published";
      const next = { ...prev, [subModuleId]: nextStatus };
      localStorage.setItem("lms-submodule-statuses", JSON.stringify(next));
      showToast(`Sub-module status changed to ${nextStatus}!`);
      return next;
    });
  };
  const [activeRightTab, setActiveRightTab] = useState("submodule"); // "submodule" | "block"
  const [selectedBlockType, setSelectedBlockType] = useState(null);
  const [blockPickerOpen, setBlockPickerOpen] = useState(false);
  const [blockSearch, setBlockSearch] = useState("");
  const [blockConfigOpen, setBlockConfigOpen] = useState(false);
  const [blockConfigType, setBlockConfigType] = useState("video");

  /* ── Block Extra Fields ── */
  const [headingText, setHeadingText] = useState("");
  const [quoteText, setQuoteText] = useState("");
  const [dividerStyle, setDividerStyle] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const [imageCaption, setImageCaption] = useState("");
  const [codeContent, setCodeContent] = useState("");
  const [codeLanguage, setCodeLanguage] = useState("");
  const [downloadUrl, setDownloadUrl] = useState("");
  const [downloadDisplayName, setDownloadDisplayName] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkText, setLinkText] = useState("");
  const [tableData, setTableData] = useState({
    headers: ["Column 1", "Column 2"],
    rows: [["", ""]],
  });

  /* ── Shared Course Warning State ── */
  const [sharedConfirm, setSharedConfirm] = useState({
    open: false,
    title: "",
    description: "",
    confirming: false,
  });
  const pendingSharedActionRef = useRef(null);

  /* ── Notification ── */
  const [toast, setToast] = useState(null);
  const showToast = useCallback((msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  /* ── Module modal ── */
  const [isModuleModalOpen, setIsModuleModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState(null);
  const [moduleTitle, setModuleTitle] = useState("");
  const [moduleDescription, setModuleDescription] = useState("");
  const [submittingModule, setSubmittingModule] = useState(false);

  /* ── SubModule dialog ── */
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingSubModule, setEditingSubModule] = useState(null);
  const [parentModuleId, setParentModuleId] = useState(null);
  const [subModuleTitle, setSubModuleTitle] = useState("");
  const [subModuleDescription, setSubModuleDescription] = useState("");
  const [contentType, setContentType] = useState("video");
  const [videoUrl, setVideoUrl] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [textContent, setTextContent] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [submittingSubModule, setSubmittingSubModule] = useState(false);
  const [videoUrlError, setVideoUrlError] = useState("");
  const [showVideoPreview, setShowVideoPreview] = useState(false);

  const videoInputRef = useRef(null);
  const pdfInputRef = useRef(null);

  /* ── Delete ── */
  const [deleteTarget, setDeleteTarget] = useState(null);

  /* ── Course Selector Dialog ── */
  const [courseDialogOpen, setCourseDialogOpen] = useState(false);
  const [allCourses, setAllCourses] = useState([]);
  const [loadingAllCourses, setLoadingAllCourses] = useState(false);
  const [courseSearch, setCourseSearch] = useState("");
  const [courseDialogTab, setCourseDialogTab] = useState("select"); // "select" | "create"
  const [newCourseTitle, setNewCourseTitle] = useState("");
  const [newCourseDescription, setNewCourseDescription] = useState("");
  const [newCourseCategory, setNewCourseCategory] = useState("");
  const [creatingCourse, setCreatingCourse] = useState(false);
  const [expandedSubModules, setExpandedSubModules] = useState({});

  const loadAllCourses = async () => {
    setLoadingAllCourses(true);
    try {
      const data = await courseService.getAllCourses();
      setAllCourses(data || []);
    } catch (err) {
      console.error(err);
      showToast("Could not load courses.", "error");
    } finally {
      setLoadingAllCourses(false);
    }
  };

  const openCourseDialog = (tab = "select") => {
    if (tab === "create") {
      if (!isAdmin) return;
      setCourseDialogOpen(false);
      navigate("/courses/create");
      return;
    }
    setCourseSearch("");
    setCourseDialogTab("select");
    setNewCourseTitle("");
    setNewCourseDescription("");
    setNewCourseCategory("");
    setCourseDialogOpen(true);
    loadAllCourses();
  };

  const handleSelectCourse = async (selectedCourse) => {
    setCourseDialogOpen(false);

    // Prevent duplicate courses from being added
    const alreadyExists = loadedCourses.some(c => c.id === selectedCourse.id);
    if (alreadyExists) {
      // Focus and expand that course instead of adding it again
      changeActiveCourseId(selectedCourse.id);
      setExpandedCourses(prev => ({ ...prev, [selectedCourse.id]: true }));

      const existingCourse = loadedCourses.find(c => c.id === selectedCourse.id);
      if (existingCourse && existingCourse.modules?.[0]?.subModules?.[0]) {
        setActiveSubModule(existingCourse.modules[0].subModules[0]);
      }
      showToast(`Switched to "${selectedCourse.title}"`);
      return;
    }

    setLoadingCurriculum(true);
    try {
      const courseModules = await loadCurriculumForCourse(selectedCourse.id);
      const newCourseObj = {
        ...selectedCourse,
        modules: courseModules,
      };

      changeLoadedCourses(prev => [...prev, newCourseObj]);
      changeActiveCourseId(selectedCourse.id);
      setExpandedCourses(prev => ({ ...prev, [selectedCourse.id]: true }));

      const expandMap = {};
      courseModules.forEach(m => { expandMap[m.id] = true; });
      setExpandedModules(prev => ({ ...expandMap, ...prev }));

      if (courseModules[0]?.subModules?.[0]) {
        setActiveSubModule(courseModules[0].subModules[0]);
      }
      showToast(`Course "${selectedCourse.title}" loaded!`);
    } catch (err) {
      console.error(err);
      showToast("Failed to load selected course curriculum.", "error");
    } finally {
      setLoadingCurriculum(false);
    }
  };

  const handleCreateAndSelectCourse = async (e) => {
    e.preventDefault();
    if (!newCourseTitle.trim()) { showToast("Course title is required.", "error"); return; }
    if (!newCourseCategory.trim()) { showToast("Category is required.", "error"); return; }
    setCreatingCourse(true);
    try {
      // 1. Fetch categories to check if the entered category exists
      const categories = await categoryService.getAllCategories();
      let matchedCategory = categories?.find(
        c => c.name.toLowerCase() === newCourseCategory.trim().toLowerCase()
      );

      let targetCategoryId;
      if (matchedCategory) {
        targetCategoryId = matchedCategory.id;
      } else {
        // 2. Create the category if it doesn't exist
        const fd = new FormData();
        fd.append("name", newCourseCategory.trim());
        fd.append("description", `Automatically created category for course ${newCourseTitle.trim()}`);
        fd.append("publishState", "Published");
        fd.append("status", "Active");

        const slug = newCourseCategory.trim().toLowerCase()
          .replace(/[^a-z0-9 ]/g, '')
          .replace(/\s+/g, '-');
        fd.append("slug", slug);

        const newCat = await categoryService.createCategory(fd);
        targetCategoryId = newCat.id;
      }

      // 3. Create the course with the resolved categoryId
      const created = await courseService.createCourse({
        title: newCourseTitle.trim(),
        description: newCourseDescription.trim(),
        categoryId: targetCategoryId,
        status: "Draft",
      });
      showToast("Course created!");
      setCourseDialogOpen(false);
      publishDataSync(["courses", "curriculum", "categories"]);
      await handleSelectCourse(created);
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || "Failed to create course.", "error");
    } finally {
      setCreatingCourse(false);
    }
  };

  const toggleSubModuleExpand = (subId) =>
    setExpandedSubModules(p => ({ ...p, [subId]: !p[subId] }));

  /* ── Quiz & Assignment State ── */
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [assignmentInstructions, setAssignmentInstructions] = useState("");
  const [assignmentDueDate, setAssignmentDueDate] = useState("");
  const [assignmentSubmissionType, setAssignmentSubmissionType] = useState("file");
  const [assignmentMaxScore, setAssignmentMaxScore] = useState(100);

  /* ── Load Modules for Course Helper ── */
  const loadCurriculumForCourse = async (courseId) => {
    const courseModules = await moduleService.getModulesByCourseId(courseId);
    const sortedModules = [...(courseModules || [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    
    return Promise.all(sortedModules.map(async (mod) => {
      const subModules = await subModuleService.getSubModulesByModuleId(mod.id);
      const sortedSubModules = [...(subModules || [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      
      const mappedSubModules = await Promise.all(sortedSubModules.map(async (sm) => {
        const blocks = await contentService.getContentsBySubModuleId(sm.id);
        const sortedBlocks = [...(blocks || [])].sort(
          (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || (a.id ?? 0) - (b.id ?? 0)
        );
        return {
          ...sm,
          blocks: sortedBlocks,
          content: sortedBlocks[0] || null
        };
      }));
      
      return {
        ...mod,
        subModules: mappedSubModules
      };
    }));
  };

  const reloadAllLoadedCourses = async (coursesListToReload = loadedCourses) => {
    setLoadingCurriculum(true);
    try {
      const updatedCourses = await Promise.all(
        coursesListToReload.map(async (c) => {
          const courseData = await courseService.getCourseById(c.id);
          const modulesData = await loadCurriculumForCourse(c.id);
          return {
            ...courseData,
            modules: modulesData,
          };
        })
      );

      changeLoadedCourses(updatedCourses);

      if (activeSubModule) {
        const nextCourse = updatedCourses.find(c => c.id === activeCourseId);
        const nextSubModule = nextCourse?.modules
          ?.flatMap(m => m.subModules || [])
          ?.find(sm => sm.id === activeSubModule.id);
        if (nextSubModule) {
          setActiveSubModule(nextSubModule);
          if (activeBlock) {
            const nextBlock = nextSubModule.blocks?.find(b => b.id === activeBlock.id);
            setActiveBlock(nextBlock || null);
          }
        } else {
          setActiveSubModule(null);
          setActiveBlock(null);
        }
      }

      const expandMap = {};
      updatedCourses.forEach(c => {
        c.modules.forEach(m => {
          if (expandedModules[m.id] === undefined) {
            expandMap[m.id] = true;
          }
        });
      });
      setExpandedModules(prev => ({ ...expandMap, ...prev }));
    } catch (err) {
      console.error(err);
      showToast("Could not reload curriculum data.", "error");
    } finally {
      setLoadingCurriculum(false);
    }
  };

  /* ── Data Loading & Persistence ── */
  useEffect(() => {
    refreshUser?.();
  }, [refreshUser]);

  useEffect(() => {
    let active = true;
    const initLoad = async () => {
      setLoadingCourse(true);
      setLoadingCurriculum(true);
      setAccessDenied(false);
      try {
        let savedIds = [];
        if (isTrainerMode && id) {
          savedIds = [Number(id)];
        } else {
          try {
            const savedIdsStr = localStorage.getItem(loadedStorageKey);
            if (savedIdsStr) {
              const parsed = JSON.parse(savedIdsStr);
              if (Array.isArray(parsed)) {
                savedIds = parsed;
              }
            }
          } catch (err) {
            console.error("Failed to parse saved loaded course IDs:", err);
          }

          if (id) {
            const numericId = Number(id);
            if (!savedIds.includes(numericId)) {
              savedIds = [...savedIds, numericId];
            }
          }
        }

        if (savedIds.length === 0) {
          if (!active) return;
          changeLoadedCourses([]);
          changeActiveCourseId(null);
          setLoadingCourse(false);
          setLoadingCurriculum(false);
          return;
        }

        let requestedDenied = false;
        const coursesData = await Promise.all(
          savedIds.map(async (courseId) => {
            try {
              const courseData = await courseService.getCourseById(courseId);
              const courseModules = await loadCurriculumForCourse(courseId);
              return {
                ...courseData,
                modules: courseModules,
              };
            } catch (err) {
              const status = err?.response?.status;
              if (id && Number(id) === Number(courseId) && (status === 403 || (status === 404 && !isAdmin))) {
                requestedDenied = true;
              }
              console.error(`Failed to load course ${courseId}:`, err);
              return null;
            }
          })
        );
        if (!active) return;
        if (requestedDenied) {
          setAccessDenied(true);
          changeLoadedCourses([]);
          changeActiveCourseId(null);
          setLoadingCourse(false);
          setLoadingCurriculum(false);
          return;
        }

        const validCourses = coursesData.filter(Boolean);
        changeLoadedCourses(validCourses);

        const expandMap = {};
        validCourses.forEach(c => {
          c.modules.forEach(m => {
            expandMap[m.id] = true;
          });
        });
        setExpandedModules(prev => ({ ...expandMap, ...prev }));

        // Resolve active course ID
        let resolvedActiveId = null;
        if (id) {
          resolvedActiveId = validCourses.some(c => c.id === Number(id)) ? Number(id) : null;
        } else {
          const savedActiveIdStr = localStorage.getItem(activeStorageKey);
          if (savedActiveIdStr) {
            const savedActiveId = Number(savedActiveIdStr);
            if (validCourses.some(c => c.id === savedActiveId)) {
              resolvedActiveId = savedActiveId;
            }
          }
          if (resolvedActiveId === null && validCourses.length > 0) {
            resolvedActiveId = validCourses[0].id;
          }
        }

        if (resolvedActiveId) {
          changeActiveCourseId(resolvedActiveId);
          setExpandedCourses(prev => ({ ...prev, [resolvedActiveId]: true }));

          const activeCourseObj = validCourses.find(c => c.id === resolvedActiveId);
          if (activeCourseObj) {
            const activeCourseModules = activeCourseObj.modules || [];

            if (id) {
              if (preselectedSubModuleId) {
                const flat = activeCourseModules.flatMap(m => m.subModules || []);
                const t = flat.find(s => s.id === preselectedSubModuleId);
                if (t) { setActiveSubModule(t); setLoadingCourse(false); setLoadingCurriculum(false); return; }
              }
              if (preselectedModuleId) {
                const tm = activeCourseModules.find(m => m.id === preselectedModuleId);
                if (tm?.subModules?.[0]) { setActiveSubModule(tm.subModules[0]); setLoadingCourse(false); setLoadingCurriculum(false); return; }
              }
            }

            if (activeCourseModules[0]?.subModules?.[0]) {
              setActiveSubModule(activeCourseModules[0].subModules[0]);
            }
          }
        } else {
          changeActiveCourseId(null);
        }
      } catch (err) {
        console.error(err);
        showToast("Could not load course and curriculum.", "error");
      } finally {
        if (active) {
          setLoadingCourse(false);
          setLoadingCurriculum(false);
        }
      }
    };

    initLoad();
    return () => {
      active = false;
    };
  }, [id, preselectedModuleId, preselectedSubModuleId, showToast, loadedStorageKey, activeStorageKey, isTrainerMode, changeLoadedCourses, changeActiveCourseId]);

  useEffect(() => {
    return subscribeDataSync(["courses", "curriculum"], () => {
      if (loadedCourses.length > 0) {
        reloadAllLoadedCourses(loadedCourses);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedCourses]);



  const [pendingSharedConfirm, setPendingSharedConfirm] = useState(false);

  const isCourseSharedAcrossBatches = useCallback((targetCourseObj = course) => {
    if (!targetCourseObj) return false;
    return (
      Number(targetCourseObj.sharedBatchCount || 0) > 1 ||
      (Array.isArray(targetCourseObj.sharedBatchNames) && targetCourseObj.sharedBatchNames.length > 1) ||
      Number(targetCourseObj.sharedTrainerCount || 0) > 1
    );
  }, [course]);

  const describeSharedImpact = useCallback((targetCourseObj = course) => {
    if (!targetCourseObj) return "";
    const batches = Array.isArray(targetCourseObj.sharedBatchNames) ? targetCourseObj.sharedBatchNames : [];
    const batchText = batches.length > 0
      ? batches.join(", ")
      : `${targetCourseObj.sharedBatchCount || 1} batch(es)`;
    const learnerCount = Number(targetCourseObj.learners || 0);
    return `Shared across ${batchText} (${learnerCount} enrolled ${learnerCount === 1 ? "learner" : "learners"}). Existing learner progress and assessment records remain intact.`;
  }, [course]);

  const runWithSharedCourseGuard = useCallback((actionLabel, actionFn, targetCourseObj = course) => {
    if (!isCourseSharedAcrossBatches(targetCourseObj)) {
      return actionFn();
    }
    pendingSharedActionRef.current = actionFn;
    setSharedConfirm({
      open: true,
      title: `Confirm ${actionLabel} on Shared Course`,
      description: describeSharedImpact(targetCourseObj),
      confirming: false,
    });
    return undefined;
  }, [course, isCourseSharedAcrossBatches, describeSharedImpact]);

  const handleConfirmSharedAction = useCallback(async () => {
    const fn = pendingSharedActionRef.current;
    if (!fn) {
      setSharedConfirm((prev) => ({ ...prev, open: false }));
      return;
    }
    setSharedConfirm((prev) => ({ ...prev, confirming: true }));
    try {
      await fn();
    } finally {
      pendingSharedActionRef.current = null;
      setSharedConfirm({ open: false, title: "", description: "", confirming: false });
    }
  }, []);

  const handleCancelSharedAction = useCallback(() => {
    pendingSharedActionRef.current = null;
    setSharedConfirm({ open: false, title: "", description: "", confirming: false });
  }, []);

  const handleMutationError = useCallback(async (err, fallbackMsg) => {
    console.error(err);
    const status = err?.response?.status;
    if (status === 409) {
      showToast(
        err.response?.data?.message || "Modified concurrently by another user. Refreshing curriculum...",
        "error"
      );
      await reloadAllLoadedCourses();
      return;
    }
    if (status === 403) {
      await refreshUser?.();
      showToast(
        err.response?.data?.message || "Permission denied: you do not have content editing access for this course.",
        "error"
      );
      return;
    }
    showToast(err?.response?.data?.message || fallbackMsg, "error");
  }, [showToast, reloadAllLoadedCourses, refreshUser]);

  /* ── Module Actions ── */
  const openAddModuleModal = (courseId) => {
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    const resolvedId = (courseId && !isNaN(Number(courseId)) && typeof courseId !== "object")
      ? Number(courseId)
      : (activeCourseId || Number(id));
    setTargetCourseId(resolvedId);
    setEditingModule(null);
    setModuleTitle("");
    setModuleDescription("");
    setPendingSharedConfirm(false);
    setIsModuleModalOpen(true);
  };
  const openEditModuleModal = (mod) => {
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    setEditingModule(mod);
    setModuleTitle(mod.title);
    setModuleDescription(mod.description || "");
    setPendingSharedConfirm(false);
    setIsModuleModalOpen(true);
  };
  const handleSaveModule = async (e) => {
    e.preventDefault();
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    if (!moduleTitle.trim()) { showToast("Module title is required.", "error"); return; }
    const targetCourseObj = loadedCourses.find(
      (c) => Number(c.id) === Number(editingModule ? editingModule.courseId : (targetCourseId || activeCourseId || id))
    ) || course;
    if (isCourseSharedAcrossBatches(targetCourseObj) && !pendingSharedConfirm) {
      setPendingSharedConfirm(true);
      return;
    }
    setSubmittingModule(true);
    try {
      if (editingModule) {
        await moduleService.updateModule(editingModule.id, {
          title: moduleTitle.trim(),
          description: moduleDescription.trim(),
          courseId: editingModule.courseId,
          version: editingModule.version,
        });
        showToast("Module updated!");
      } else {
        const finalCourseId = Number(targetCourseId || activeCourseId || id);
        if (!finalCourseId || isNaN(finalCourseId)) {
          showToast("Course is required.", "error");
          setSubmittingModule(false);
          return;
        }
        await moduleService.createModule({
          title: moduleTitle.trim(),
          description: moduleDescription.trim(),
          courseId: finalCourseId
        });
        showToast("Module created!");
      }
      setPendingSharedConfirm(false);
      setIsModuleModalOpen(false);
      await reloadAllLoadedCourses();
      publishDataSync(["courses", "curriculum"]);
    } catch (err) {
      setPendingSharedConfirm(false);
      await handleMutationError(err, "Failed to save module.");
    } finally { setSubmittingModule(false); }
  };

  /* ── SubModule Actions ── */
  const openAddSubModuleDrawer = (moduleId) => {
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    setEditingSubModule(null);
    setParentModuleId(moduleId);
    setSubModuleTitle("");
    setSubModuleDescription("");
    setPendingSharedConfirm(false);
    setIsDrawerOpen(true);
  };

  const openEditSubModuleDrawer = (subMod) => {
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    setEditingSubModule(subMod);
    setParentModuleId(subMod.moduleId);
    setSubModuleTitle(subMod.title);
    setSubModuleDescription(subMod.description || "");
    setPendingSharedConfirm(false);
    setIsDrawerOpen(true);
  };

  const handleSaveSubModule = async (e) => {
    if (e) e.preventDefault();
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    if (!subModuleTitle.trim()) { showToast("Sub-module title is required.", "error"); return; }
    if (isCourseSharedAcrossBatches(course) && !pendingSharedConfirm) {
      setPendingSharedConfirm(true);
      return;
    }
    setSubmittingSubModule(true);
    setSaveStatus("saving");
    try {
      if (editingSubModule) {
        await subModuleService.updateSubModule(editingSubModule.id, {
          title: subModuleTitle.trim(),
          description: subModuleDescription.trim(),
          moduleId: parentModuleId,
          version: editingSubModule.version,
        });
        showToast("Sub-module updated!");
      } else {
        await subModuleService.createSubModule({
          title: subModuleTitle.trim(),
          description: subModuleDescription.trim(),
          moduleId: parentModuleId
        });
        showToast("Sub-module created!");
      }
      setPendingSharedConfirm(false);
      setIsDrawerOpen(false);
      await reloadAllLoadedCourses();
      publishDataSync(["courses", "curriculum"]);
      setSaveStatus("saved");
    } catch (err) {
      setPendingSharedConfirm(false);
      await handleMutationError(err, "Failed to save sub-module.");
      setSaveStatus("unsaved");
    } finally { setSubmittingSubModule(false); }
  };

  /* ── Move Up / Move Down Handlers ── */
  const handleMoveModule = async (mod, direction) => {
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    const activeCourseObj = loadedCourses.find(c => c.id === activeCourseId);
    if (!activeCourseObj) return;
    const mods = [...activeCourseObj.modules].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const idx = mods.findIndex(m => m.id === mod.id);
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= mods.length) return;
    const reorderList = mods.map((m, i) => {
      if (i === idx) return { id: m.id, sortOrder: targetIdx };
      if (i === targetIdx) return { id: m.id, sortOrder: idx };
      return { id: m.id, sortOrder: i };
    });
    runWithSharedCourseGuard(`Move Module ${direction}`, async () => {
      try {
        await moduleService.reorderModules(reorderList);
        showToast(`Module moved ${direction}!`);
        await reloadAllLoadedCourses();
        publishDataSync(["courses", "curriculum"]);
      } catch (err) {
        await handleMutationError(err, "Failed to reorder modules.");
      }
    }, activeCourseObj);
  };

  const handleMoveSubModule = async (sub, direction) => {
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    const activeCourseObj = loadedCourses.find(c => c.id === activeCourseId);
    if (!activeCourseObj) return;
    const parentMod = activeCourseObj.modules.find(m => m.subModules?.some(s => s.id === sub.id));
    if (!parentMod) return;
    const subs = [...parentMod.subModules].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const idx = subs.findIndex(s => s.id === sub.id);
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= subs.length) return;
    const reorderList = subs.map((s, i) => {
      if (i === idx) return { id: s.id, sortOrder: targetIdx };
      if (i === targetIdx) return { id: s.id, sortOrder: idx };
      return { id: s.id, sortOrder: i };
    });
    runWithSharedCourseGuard(`Move Sub-module ${direction}`, async () => {
      try {
        await subModuleService.reorderSubModules(reorderList);
        showToast(`Sub-module moved ${direction}!`);
        await reloadAllLoadedCourses();
        publishDataSync(["courses", "curriculum"]);
      } catch (err) {
        await handleMutationError(err, "Failed to reorder sub-modules.");
      }
    }, activeCourseObj);
  };

  const handleMoveBlock = async (sub, block, direction) => {
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    if (!sub || !block) return;
    const blocks = [...(sub.blocks || [])].sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || (a.id ?? 0) - (b.id ?? 0)
    );
    const idx = blocks.findIndex((b) => b.id === block.id);
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (idx < 0 || targetIdx < 0 || targetIdx >= blocks.length) return;
    const reorderList = blocks.map((b, i) => {
      if (i === idx) return { id: b.id, sortOrder: targetIdx };
      if (i === targetIdx) return { id: b.id, sortOrder: idx };
      return { id: b.id, sortOrder: i };
    });
    runWithSharedCourseGuard(`Move Content Block ${direction}`, async () => {
      try {
        await contentService.reorderContents(reorderList);
        showToast(`Content block moved ${direction}!`);
        await reloadAllLoadedCourses();
        publishDataSync(["courses", "curriculum"]);
      } catch (err) {
        await handleMutationError(err, "Failed to reorder content blocks.");
      }
    }, course);
  };

  /* ── Block Actions ── */
  const resetAllBlockFields = () => {
    setVideoUrl("");
    setPdfUrl("");
    setTextContent("");
    setUploadedFileName("");
    setVideoUrlError("");
    setShowVideoPreview(false);
    setHeadingText("");
    setQuoteText("");
    setDividerStyle("solid");
    setImageAlt("");
    setImageCaption("");
    setCodeContent("");
    setCodeLanguage("javascript");
    setDownloadUrl("");
    setDownloadDisplayName("");
    setLinkUrl("");
    setLinkText("");
    setTableData({ headers: ["Column 1", "Column 2"], rows: [["", ""]] });
    setPendingSharedConfirm(false);
    setQuizQuestions([]);
    setAssignmentInstructions("");
    setAssignmentDueDate("");
    setAssignmentSubmissionType("file");
    setAssignmentMaxScore(100);
  };

  const openEditBlockDialog = (subMod, block = null) => {
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    setActiveSubModule(subMod);
    setEditingBlock(block);
    resetAllBlockFields();

    if (block) {
      const bt = block.blockType || "";
      const c = block;

      if (bt === "heading") {
        setBlockConfigType("heading");
        setHeadingText(c.content || "");
      } else if (bt === "quote") {
        setBlockConfigType("quote");
        setQuoteText(c.content || "");
      } else if (bt === "divider") {
        setBlockConfigType("divider");
        setDividerStyle(c.content || "solid");
      } else if (bt === "image") {
        setBlockConfigType("image");
        if (c.imageUrl) {
          setDownloadUrl(c.imageUrl);
          setUploadedFileName(c.imageUrl.split("/").pop());
        }
        try {
          const meta = JSON.parse(c.content || "{}");
          setImageAlt(meta.alt || "");
          setImageCaption(meta.caption || "");
        } catch { setImageAlt(""); setImageCaption(""); }
      } else if (bt === "code") {
        setBlockConfigType("code");
        try {
          const meta = JSON.parse(c.content || "{}");
          setCodeContent(meta.code || "");
          setCodeLanguage(meta.language || "javascript");
        } catch { setCodeContent(c.content || ""); setCodeLanguage("javascript"); }
      } else if (bt === "table") {
        setBlockConfigType("table");
        try {
          const parsed = JSON.parse(c.content || "{}");
          setTableData({
            headers: Array.isArray(parsed.headers) && parsed.headers.length > 0 ? parsed.headers : ["Column 1", "Column 2"],
            rows: Array.isArray(parsed.rows) && parsed.rows.length > 0 ? parsed.rows : [["", ""]],
          });
        } catch {
          setTableData({ headers: ["Column 1", "Column 2"], rows: [["", ""]] });
        }
      } else if (bt === "download" || bt === "file") {
        setBlockConfigType(bt);
        setDownloadUrl(c.pdfUrl || c.imageUrl || "");
        setDownloadDisplayName(c.content || "");
      } else if (bt === "link" || bt === "embed") {
        setBlockConfigType(bt);
        setLinkUrl(c.videoUrl || c.imageUrl || "");
        setLinkText(c.content || "");
      } else if (bt === "callout") {
        setBlockConfigType("callout");
        setTextContent(c.content || "");
      } else if (bt === "audio") {
        setBlockConfigType("audio");
        setDownloadUrl(c.videoUrl || "");
        setDownloadDisplayName(c.content || "");
      } else if (bt === "paragraph" || bt === "text") {
        setBlockConfigType("paragraph");
        setTextContent(c.content || "");
      } else if (bt === "quiz") {
        setBlockConfigType("quiz");
        try {
          const parsed = JSON.parse(c.content || "[]");
          setQuizQuestions(Array.isArray(parsed) ? parsed : parsed.questions || []);
        } catch { setQuizQuestions([]); }
      } else if (bt === "assignment") {
        setBlockConfigType("assignment");
        try {
          const parsed = JSON.parse(c.content || "{}");
          setAssignmentInstructions(parsed.instructions || "");
          setAssignmentDueDate(parsed.dueDate || "");
          setAssignmentSubmissionType(parsed.submissionType || "file");
          setAssignmentMaxScore(parsed.maxScore ?? 100);
        } catch {
          setAssignmentInstructions(c.content || "");
        }
      } else if (bt === "video") {
        setBlockConfigType("video");
        setVideoUrl(c.videoUrl || "");
        if (c.videoUrl) setUploadedFileName(c.videoUrl.split("/").pop());
      } else if (c.pdfUrl) {
        setBlockConfigType("pdf");
        setPdfUrl(c.pdfUrl);
        setUploadedFileName("document.pdf");
      } else if (c.videoUrl) {
        setBlockConfigType("video");
        setVideoUrl(c.videoUrl);
        if (c.videoUrl) setUploadedFileName(c.videoUrl.split("/").pop());
      } else {
        setBlockConfigType("text");
        setTextContent(c.content || "");
      }
      setBlockConfigOpen(true);
    } else {
      setBlockPickerOpen(true);
    }
  };

  const handleSelectBlockType = (type) => {
    setBlockPickerOpen(false);
    setBlockConfigType(type);
    resetAllBlockFields();
    setEditingBlock(null);
    setBlockConfigOpen(true);
  };

  const buildBlockPayload = () => {
    const base = {
      title: `${activeSubModule.title} Content`,
      subModuleId: activeSubModule.id,
      blockType: blockConfigType,
      content: "",
      videoUrl: "",
      pdfUrl: "",
      imageUrl: "",
    };

    switch (blockConfigType) {
      case "video":
        base.content = `Content for ${activeSubModule.title}`;
        base.videoUrl = videoUrl.trim();
        break;
      case "pdf":
        base.content = `Content for ${activeSubModule.title}`;
        base.pdfUrl = pdfUrl.trim();
        break;
      case "paragraph":
      case "text":
        base.content = textContent.trim();
        break;
      case "heading":
        base.content = headingText.trim();
        break;
      case "quote":
        base.content = quoteText.trim();
        break;
      case "divider":
        base.content = dividerStyle || "solid";
        break;
      case "image":
        base.imageUrl = downloadUrl.trim(); // reuse downloadUrl for uploaded image URL
        base.content = JSON.stringify({ alt: imageAlt.trim(), caption: imageCaption.trim() });
        break;
      case "code":
        base.content = JSON.stringify({ code: codeContent.trim(), language: codeLanguage || "javascript" });
        break;
      case "table":
        base.content = JSON.stringify({
          headers: (tableData?.headers || []).map((h, i) => String(h ?? "").trim() || `Column ${i + 1}`),
          rows: (tableData?.rows || []).map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? "")) : [])),
        });
        break;
      case "download":
      case "file":
        base.pdfUrl = downloadUrl.trim();
        base.content = downloadDisplayName.trim() || "Downloadable File";
        break;
      case "link":
      case "embed":
        base.videoUrl = linkUrl.trim();
        base.content = linkText.trim() || linkUrl.trim();
        break;
      case "callout":
        base.content = textContent.trim();
        break;
      case "audio":
        base.videoUrl = downloadUrl.trim();
        base.content = downloadDisplayName.trim() || "Audio";
        break;
      case "quiz":
        base.content = JSON.stringify(quizQuestions);
        break;
      case "assignment":
        base.content = JSON.stringify({
          instructions: assignmentInstructions.trim(),
          dueDate: assignmentDueDate || null,
          submissionType: assignmentSubmissionType,
          maxScore: assignmentMaxScore,
        });
        break;
      default:
        base.content = textContent.trim() || `Content for ${activeSubModule.title}`;
        break;
    }
    return base;
  };

  const handleSaveBlock = async (e) => {
    if (e) e.preventDefault();
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    if (!activeSubModule) return;
    if (isCourseSharedAcrossBatches(course) && !pendingSharedConfirm) {
      setPendingSharedConfirm(true);
      return;
    }
    setSubmittingSubModule(true);
    setSaveStatus("saving");
    try {
      const payload = buildBlockPayload();

      if (editingBlock) {
        await contentService.updateContent(editingBlock.id, {
          ...payload,
          sortOrder: editingBlock.sortOrder,
          version: editingBlock.version,
        });
        showToast("Block updated!");
      } else {
        await contentService.createContent(payload);
        showToast("Block created!");
      }
      setPendingSharedConfirm(false);
      setBlockConfigOpen(false);
      setEditingBlock(null);
      await reloadAllLoadedCourses();
      publishDataSync(["courses", "curriculum"]);
      setSaveStatus("saved");
    } catch (err) {
      setPendingSharedConfirm(false);
      await handleMutationError(err, "Failed to save block.");
      setSaveStatus("unsaved");
    } finally { setSubmittingSubModule(false); }
  };


  const requestDelete = (type, target) => {
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    setDeleteTarget({ type, id: target.id, title: target.title || target.content || target.blockType || "Block" });
  };
  const confirmDelete = async () => {
    if (!deleteTarget || !canEdit) return;
    try {
      if (deleteTarget.type === "module") {
        await moduleService.deleteModule(deleteTarget.id);
        showToast("Module deleted.");
      } else if (deleteTarget.type === "submodule") {
        await subModuleService.deleteSubModule(deleteTarget.id);
        showToast("Sub-module deleted.");
        if (activeSubModule?.id === deleteTarget.id) setActiveSubModule(null);
      } else if (deleteTarget.type === "block") {
        await contentService.deleteContent(deleteTarget.id);
        showToast("Block deleted.");
        if (activeBlock?.id === deleteTarget.id) setActiveBlock(null);
      }
      await reloadAllLoadedCourses();
      publishDataSync(["courses", "curriculum"]);
    } catch (err) {
      await handleMutationError(err, "Deletion failed.");
    }
    finally { setDeleteTarget(null); }
  };

  const buildCourseStatusPayload = (targetCourse, nextStatus) => ({
    title: targetCourse.title,
    description: targetCourse.description,
    thumbnail: targetCourse.thumbnail,
    curriculum: targetCourse.curriculum,
    difficulty: targetCourse.difficulty,
    duration: targetCourse.duration,
    categoryId: targetCourse.categoryId,
    status: nextStatus,
    active: targetCourse.active,
    featured: targetCourse.featured,
    slug: targetCourse.slug,
    language: targetCourse.language,
    targetAudience: targetCourse.targetAudience,
    hasCertificate: targetCourse.hasCertificate,
    currency: targetCourse.currency,
    price: targetCourse.price,
    courseCode: targetCourse.courseCode,
    teaserVideoUrl: targetCourse.teaserVideoUrl,
    prerequisites: targetCourse.prerequisites,
    takeaways: targetCourse.takeaways,
  });

  const handlePublishCourse = async () => {
    if (!course || !isAdmin) {
      showToast("Only administrators can publish courses.", "error");
      return;
    }
    setSaveStatus("saving");
    try {
      await courseService.updateCourse(course.id, {
        ...buildCourseStatusPayload(course, "Published"),
        version: course.version,
      });
      showToast("Course published!");
      await reloadAllLoadedCourses();
      publishDataSync(["courses", "curriculum", "categories"]);
      setSaveStatus("saved");
    } catch (err) {
      await handleMutationError(err, "Failed to publish course.");
      setSaveStatus("unsaved");
    }
  };

  const handleSaveDraft = async () => {
    if (!course || !isAdmin) {
      showToast("Only administrators can change course publication status.", "error");
      return;
    }
    setSaveStatus("saving");
    try {
      await courseService.updateCourse(course.id, {
        ...buildCourseStatusPayload(course, "Draft"),
        version: course.version,
      });
      showToast("Draft saved successfully!");
      await reloadAllLoadedCourses();
      publishDataSync(["courses", "curriculum", "categories"]);
      setSaveStatus("saved");
    } catch (err) {
      await handleMutationError(err, "Failed to save draft.");
      setSaveStatus("unsaved");
    }
  };

  const handleDuplicateCourse = async (c) => {
    if (!isAdmin) {
      showToast("Only administrators can duplicate entire courses.", "error");
      return;
    }
    try {
      showToast("Duplicating course...");
      const duplicatedCourse = await courseService.duplicateCourse(c.id);
      showToast("Course duplicated successfully!");
      await loadAllCourses();
      publishDataSync(["courses", "curriculum", "categories"]);
      await handleSelectCourse(duplicatedCourse);
    } catch (err) {
      await handleMutationError(err, "Failed to duplicate course.");
    }
  };

  const handleDuplicateModule = async (mod) => {
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    runWithSharedCourseGuard("Duplicate Module", async () => {
      try {
        showToast("Duplicating module...");
        const duplicatedMod = await moduleService.createModule({
          courseId: mod.courseId,
          title: `${mod.title} (Copy)`,
          description: mod.description || "",
        });

        const modSubModules = await subModuleService.getSubModulesByModuleId(mod.id);
        for (const sub of modSubModules) {
          const duplicatedSub = await subModuleService.createSubModule({
            moduleId: duplicatedMod.id,
            title: sub.title,
            description: sub.description || "",
          });

          const subContents = await contentService.getContentsBySubModuleId(sub.id);
          for (const subContent of subContents) {
            await contentService.createContent({
              subModuleId: duplicatedSub.id,
              blockType: subContent.blockType,
              content: subContent.content || "",
              videoUrl: subContent.videoUrl || "",
              pdfUrl: subContent.pdfUrl || "",
              imageUrl: subContent.imageUrl || "",
              sortOrder: subContent.sortOrder,
              title: subContent.title || `${sub.title} Content`
            });
          }
        }

        showToast("Module duplicated successfully!");
        await reloadAllLoadedCourses();
        publishDataSync(["courses", "curriculum"]);
      } catch (err) {
        await handleMutationError(err, "Failed to duplicate module.");
      }
    });
  };

  const handleDuplicateSubModule = async (sub) => {
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    runWithSharedCourseGuard("Duplicate Sub-module", async () => {
      try {
        showToast("Duplicating sub-module...");
        const duplicatedSub = await subModuleService.createSubModule({
          moduleId: sub.moduleId,
          title: `${sub.title} (Copy)`,
          description: sub.description || "",
        });

        const subContents = await contentService.getContentsBySubModuleId(sub.id);
        for (const subContent of subContents) {
          await contentService.createContent({
            subModuleId: duplicatedSub.id,
            blockType: subContent.blockType,
            content: subContent.content || "",
            videoUrl: subContent.videoUrl || "",
            pdfUrl: subContent.pdfUrl || "",
            imageUrl: subContent.imageUrl || "",
            sortOrder: subContent.sortOrder,
            title: subContent.title || `${sub.title} Content`
          });
        }

        showToast("Sub-module duplicated successfully!");
        await reloadAllLoadedCourses();
        publishDataSync(["courses", "curriculum"]);
      } catch (err) {
        await handleMutationError(err, "Failed to duplicate sub-module.");
      }
    });
  };

  const handleDuplicateBlock = async (block) => {
    if (!canEdit) {
      showToast("Read-only access: content editing permission required.", "error");
      return;
    }
    runWithSharedCourseGuard("Duplicate Content Block", async () => {
      try {
        showToast("Duplicating block...");
        await contentService.createContent({
          subModuleId: block.subModuleId,
          blockType: block.blockType,
          content: block.content || "",
          videoUrl: block.videoUrl || "",
          pdfUrl: block.pdfUrl || "",
          imageUrl: block.imageUrl || "",
          title: block.title || "Block Content"
        });
        showToast("Block duplicated successfully!");
        await reloadAllLoadedCourses();
        publishDataSync(["courses", "curriculum"]);
      } catch (err) {
        await handleMutationError(err, "Failed to duplicate block.");
      }
    });
  };

  /* ── Video helpers ── */
  const handleVideoFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadedFileName(file.name);
      const reader = new FileReader();
      reader.onloadend = () => setVideoUrl(reader.result);
      reader.readAsDataURL(file);
    }
  };
  const handlePdfFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadedFileName(file.name);
      const reader = new FileReader();
      reader.onloadend = () => setPdfUrl(reader.result);
      reader.readAsDataURL(file);
    }
  };
  const validateUrlFormat = (url) => {
    if (!url.trim()) { setVideoUrlError(""); return false; }
    try { new URL(url); setVideoUrlError(""); return true; }
    catch { setVideoUrlError("Please enter a valid URL (e.g. https://...)"); return false; }
  };
  const handleVideoUrlChange = (val) => {
    setVideoUrl(val); setShowVideoPreview(false); validateUrlFormat(val);
  };

  return {
    id,
    navigate,
    fromModuleManagement,
    course,
    loadingCourse,
    modules,
    loadingCurriculum,
    expandedModules,
    setExpandedModules,
    activeSubModule,
    setActiveSubModule,
    treeSearch,
    setTreeSearch,
    showNavBanner,
    setShowNavBanner,
    saveStatus,
    setSaveStatus,
    activeRightTab,
    setActiveRightTab,
    selectedBlockType,
    setSelectedBlockType,
    blockPickerOpen,
    setBlockPickerOpen,
    blockSearch,
    setBlockSearch,
    toast,
    setToast,
    showToast,
    isModuleModalOpen,
    setIsModuleModalOpen,
    editingModule,
    moduleTitle,
    setModuleTitle,
    moduleDescription,
    setModuleDescription,
    submittingModule,
    isDrawerOpen,
    setIsDrawerOpen,
    editingSubModule,
    parentModuleId,
    subModuleTitle,
    setSubModuleTitle,
    subModuleDescription,
    setSubModuleDescription,
    contentType,
    setContentType,
    videoUrl,
    setVideoUrl,
    pdfUrl,
    setPdfUrl,
    textContent,
    setTextContent,
    uploadedFileName,
    setUploadedFileName,
    submittingSubModule,
    videoUrlError,
    setVideoUrlError,
    showVideoPreview,
    setShowVideoPreview,
    videoInputRef,
    pdfInputRef,
    deleteTarget,
    setDeleteTarget,
    courseDialogOpen,
    setCourseDialogOpen,
    allCourses,
    loadingAllCourses,
    courseSearch,
    setCourseSearch,
    courseDialogTab,
    setCourseDialogTab,
    newCourseTitle,
    setNewCourseTitle,
    newCourseDescription,
    setNewCourseDescription,
    newCourseCategory,
    setNewCourseCategory,
    creatingCourse,
    expandedSubModules,
    openCourseDialog,
    handleSelectCourse,
    handleCreateAndSelectCourse,
    toggleSubModuleExpand,
    loadCourseData: reloadAllLoadedCourses,
    loadCurriculumData: reloadAllLoadedCourses,
    openAddModuleModal,
    openEditModuleModal,
    handleSaveModule,
    openAddSubModuleDrawer,
    openEditSubModuleDrawer,
    handleSaveSubModule,
    // Block config states and handlers
    blockConfigOpen,
    setBlockConfigOpen,
    blockConfigType,
    setBlockConfigType,
    headingText,
    setHeadingText,
    quoteText,
    setQuoteText,
    dividerStyle,
    setDividerStyle,
    imageAlt,
    setImageAlt,
    imageCaption,
    setImageCaption,
    codeContent,
    setCodeContent,
    codeLanguage,
    setCodeLanguage,
    downloadUrl,
    setDownloadUrl,
    downloadDisplayName,
    setDownloadDisplayName,
    linkUrl,
    setLinkUrl,
    linkText,
    setLinkText,
    openEditBlockDialog,
    handleSelectBlockType,
    handleSaveBlock,
    requestDelete,
    confirmDelete,
    handlePublishCourse,
    handleVideoFileChange,
    handlePdfFileChange,
    handleVideoUrlChange,
    handleDuplicateCourse,
    handleDuplicateModule,
    handleDuplicateSubModule,
    handleMoveModule,
    handleMoveSubModule,
    // Quiz & Assignment state
    quizQuestions,
    setQuizQuestions,
    assignmentInstructions,
    setAssignmentInstructions,
    assignmentDueDate,
    setAssignmentDueDate,
    assignmentSubmissionType,
    setAssignmentSubmissionType,
    assignmentMaxScore,
    setAssignmentMaxScore,
    activeBlock,
    setActiveBlock,
    editingBlock,
    setEditingBlock,
    handleDuplicateBlock,
    // Multi course props
    loadedCourses,
    setLoadedCourses: changeLoadedCourses,
    activeCourseId,
    setActiveCourseId: changeActiveCourseId,
    expandedCourses,
    setExpandedCourses,
    subModuleStatuses,
    toggleSubModuleStatus,
    handleSaveDraft,
    // LMS-08 role/permission/shared-course/table/block-reorder controls
    isTrainerMode,
    isAdmin,
    canEdit,
    accessDenied,
    tableData,
    setTableData,
    handleMoveBlock,
    sharedConfirm,
    handleConfirmSharedAction,
    handleCancelSharedAction,
    pendingSharedConfirm,
    setPendingSharedConfirm,
    isSharedAcrossBatches: isCourseSharedAcrossBatches(course),
    sharedImpactText: describeSharedImpact(course),
  };
}
