/**
 * Formatting helpers for course/category metadata displayed in tables, cards, and details.
 */

export function formatModuleCount(count) {
  const numericCount = Number(count ?? 0);
  const safeCount = Number.isFinite(numericCount) && numericCount >= 0 ? numericCount : 0;
  return `${safeCount} ${safeCount === 1 ? "module" : "modules"}`;
}

export function formatRating(rating) {
  if (rating === null || rating === undefined || rating === "") {
    return "Not rated";
  }
  const numeric = Number(rating);
  return Number.isFinite(numeric) ? numeric.toFixed(1) : String(rating);
}

export function formatUpdatedLabel(timestamp) {
  if (!timestamp) {
    return "—";
  }
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60 && diffSeconds >= -60) {
    return "Just now";
  }
  if (diffSeconds >= 60 && diffSeconds < 3600) {
    const mins = Math.floor(diffSeconds / 60);
    return `${mins}m ago`;
  }
  if (diffSeconds >= 3600 && diffSeconds < 86400) {
    const hrs = Math.floor(diffSeconds / 3600);
    return `${hrs}h ago`;
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function formatAbsoluteDate(timestamp) {
  if (!timestamp) {
    return "—";
  }
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}
