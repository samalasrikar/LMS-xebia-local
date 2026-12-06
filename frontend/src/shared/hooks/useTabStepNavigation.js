import { useCallback, useMemo } from "react";
import { toast } from "sonner";

/**
 * Shared step-navigation helper for multi-section tabbed forms.
 * Keeps free tab switching enabled via FormTabs while giving Cancel / Previous / Next / Final Save
 * consistent section-level validation and keyboard/focus behavior.
 */
export default function useTabStepNavigation({
  tabs = [],
  activeTab,
  setActiveTab,
  validateAll,
  getTabForField,
  setFieldErrors,
  onInvalidSection,
  submitting = false,
}) {
  const currentIndex = useMemo(() => {
    const idx = tabs.findIndex((t) => t.id === activeTab);
    return idx >= 0 ? idx : 0;
  }, [tabs, activeTab]);

  const isFirstStep = currentIndex <= 0;
  const isLastStep = tabs.length === 0 || currentIndex >= tabs.length - 1;
  const currentTabId = tabs[currentIndex]?.id ?? activeTab;

  const goPrevious = useCallback(() => {
    if (submitting || isFirstStep) return;
    setActiveTab(tabs[currentIndex - 1].id);
  }, [submitting, isFirstStep, tabs, currentIndex, setActiveTab]);

  const validateCurrentSection = useCallback(() => {
    if (!validateAll) return true;
    const allErrors = validateAll() || {};
    const sectionErrors = {};

    Object.entries(allErrors).forEach(([field, message]) => {
      const ownerTab = getTabForField ? getTabForField(field) : currentTabId;
      if (ownerTab === currentTabId) {
        sectionErrors[field] = message;
      }
    });

    if (setFieldErrors) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((field) => {
          const ownerTab = getTabForField ? getTabForField(field) : currentTabId;
          if (ownerTab === currentTabId) {
            delete next[field];
          }
        });
        return { ...next, ...sectionErrors };
      });
    }

    const sectionErrorKeys = Object.keys(sectionErrors);
    if (sectionErrorKeys.length > 0) {
      const firstField = sectionErrorKeys[0];
      const firstMessage = sectionErrors[firstField];
      if (onInvalidSection) {
        onInvalidSection(firstMessage, firstField, sectionErrors);
      } else {
        toast.error(firstMessage);
      }
      setTimeout(() => {
        document.querySelector(`[data-field="${firstField}"]`)?.focus?.();
      }, 40);
      return false;
    }

    return true;
  }, [validateAll, getTabForField, currentTabId, setFieldErrors, onInvalidSection]);

  const goNext = useCallback(() => {
    if (submitting || isLastStep) return;
    if (!validateCurrentSection()) return;
    setActiveTab(tabs[currentIndex + 1].id);
  }, [submitting, isLastStep, validateCurrentSection, tabs, currentIndex, setActiveTab]);

  return {
    currentIndex,
    isFirstStep,
    isLastStep,
    goPrevious,
    goNext,
  };
}
