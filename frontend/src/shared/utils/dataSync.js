import { invalidateQueriesForSyncScopes } from "@/shared/lib/queryClient";

const CHANNEL_NAME = "xebia-lms-sync";
const EVENT_NAME = "xebia-lms:data-sync";
const STORAGE_KEY = "xebia_lms_last_sync";

let broadcastChannel = null;
if (typeof window !== "undefined" && "BroadcastChannel" in window) {
  try {
    broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
  } catch {
    broadcastChannel = null;
  }
}

/**
 * Notify current tab and any open tabs that persisted entities changed.
 * Also invalidates matching React Query keys without clearing existing cached views.
 * @param {string[]} scopes
 */
export function publishDataSync(scopes = ["courses"]) {
  if (typeof window === "undefined") return;
  const normalizedScopes = Array.isArray(scopes) ? scopes : [scopes];
  const detail = {
    scopes: normalizedScopes,
    timestamp: Date.now(),
  };

  invalidateQueriesForSyncScopes(normalizedScopes);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(detail));
  } catch {
    // ignore storage errors
  }

  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail }));
  if (broadcastChannel) {
    try {
      broadcastChannel.postMessage(detail);
    } catch {
      // ignore closed channel errors
    }
  }
}

/**
 * Subscribe to in-app mutations, cross-tab broadcasts, and window focus/visibility updates.
 * @param {string[]} scopes
 * @param {() => void} onSync
 * @returns {() => void} cleanup function
 */
export function subscribeDataSync(scopes, onSync) {
  if (typeof window === "undefined" || typeof onSync !== "function") {
    return () => {};
  }

  const scopeList = Array.isArray(scopes) ? scopes : [scopes];
  let lastHandledAt = Date.now();

  const matchesScope = (incomingScopes) => {
    if (!Array.isArray(incomingScopes) || incomingScopes.length === 0) return true;
    return incomingScopes.some((s) => scopeList.includes(s));
  };

  const handlePayload = (detail) => {
    if (!detail || !matchesScope(detail.scopes)) return;
    lastHandledAt = Math.max(lastHandledAt, detail.timestamp || Date.now());
    onSync();
  };

  const onWindowEvent = (e) => handlePayload(e.detail);
  const onBroadcastMessage = (e) => {
    if (e?.data?.scopes) {
      invalidateQueriesForSyncScopes(e.data.scopes);
    }
    handlePayload(e.data);
  };

  const checkMissedSync = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.timestamp > lastHandledAt && matchesScope(parsed.scopes)) {
        lastHandledAt = parsed.timestamp;
        onSync();
      }
    } catch {
      // ignore parse errors
    }
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === "visible") {
      checkMissedSync();
    }
  };

  window.addEventListener(EVENT_NAME, onWindowEvent);
  window.addEventListener("focus", checkMissedSync);
  document.addEventListener("visibilitychange", onVisibilityChange);
  if (broadcastChannel) {
    broadcastChannel.addEventListener("message", onBroadcastMessage);
  }

  return () => {
    window.removeEventListener(EVENT_NAME, onWindowEvent);
    window.removeEventListener("focus", checkMissedSync);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    if (broadcastChannel) {
      broadcastChannel.removeEventListener("message", onBroadcastMessage);
    }
  };
}
