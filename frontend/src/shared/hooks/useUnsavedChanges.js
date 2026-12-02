import { useEffect, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";

/**
 * Guards against accidental navigation away from forms with unsaved changes.
 * Handles browser tab close/refresh (`beforeunload`), internal anchor clicks
 * (including sidebar links rendered inside BrowserRouter), and imperative actions
 * such as Cancel / Back buttons via `confirmNavigation(action)`.
 */
export default function useUnsavedChanges({ isDirty, enabled = true }) {
  const navigate = useNavigate();
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  const pendingActionRef = useRef(null);
  const bypassRef = useRef(false);

  const shouldBlock = Boolean(isDirty && enabled);

  useEffect(() => {
    if (!shouldBlock) return undefined;

    const handleBeforeUnload = (e) => {
      if (bypassRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [shouldBlock]);

  useEffect(() => {
    if (!shouldBlock) return undefined;

    const handleDocumentClick = (e) => {
      if (bypassRef.current) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }

      const anchor = e.target?.closest?.("a[href]");
      if (!anchor) return;
      if (anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;

      const hrefAttr = anchor.getAttribute("href");
      if (!hrefAttr || hrefAttr.startsWith("#")) return;

      let url;
      try {
        url = new URL(anchor.href, window.location.origin);
      } catch {
        return;
      }

      if (url.origin !== window.location.origin) return;
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const targetUrl = `${url.pathname}${url.search}${url.hash}`;
      if (currentUrl === targetUrl) return;

      e.preventDefault();
      e.stopPropagation();
      pendingActionRef.current = () => navigate(targetUrl);
      setShowLeaveDialog(true);
    };

    document.addEventListener("click", handleDocumentClick, true);
    return () => document.removeEventListener("click", handleDocumentClick, true);
  }, [shouldBlock, navigate]);

  const confirmNavigation = useCallback(
    (action) => {
      if (!shouldBlock || bypassRef.current) {
        action?.();
        return;
      }
      pendingActionRef.current = action;
      setShowLeaveDialog(true);
    },
    [shouldBlock]
  );

  const proceedLeave = useCallback(() => {
    bypassRef.current = true;
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    setShowLeaveDialog(false);
    action?.();
  }, []);

  const cancelLeave = useCallback(() => {
    pendingActionRef.current = null;
    setShowLeaveDialog(false);
  }, []);

  const allowNextNavigation = useCallback(() => {
    bypassRef.current = true;
  }, []);

  const resetNavigationGuard = useCallback(() => {
    bypassRef.current = false;
  }, []);

  return {
    showLeaveDialog,
    confirmNavigation,
    proceedLeave,
    cancelLeave,
    allowNextNavigation,
    resetNavigationGuard,
  };
}
