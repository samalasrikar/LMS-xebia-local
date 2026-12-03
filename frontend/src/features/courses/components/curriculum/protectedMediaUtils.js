import { useEffect, useState } from "react";
import api from "@/shared/services/api";

export function isProtectedInternalUrl(url) {
  if (!url || typeof url !== "string") return false;
  return url.startsWith("/uploads/") || url.startsWith("/api/files/");
}

export function toProtectedMediaApiPath(url) {
  if (!url) return "";
  if (url.startsWith("/api/files/")) {
    return url.slice("/api".length);
  }
  if (url.startsWith("/uploads/")) {
    const filename = url.slice("/uploads/".length);
    return `/files/${filename}`;
  }
  return url;
}

export function useProtectedMediaUrl(rawUrl) {
  const isInternal = isProtectedInternalUrl(rawUrl);
  const [state, setState] = useState({
    url: rawUrl || "",
    src: isInternal ? "" : rawUrl || "",
    loading: isInternal,
    error: false,
  });

  useEffect(() => {
    let active = true;
    let objectUrl = "";

    if (!rawUrl || !isInternal) {
      return () => {
        active = false;
      };
    }

    const mediaPath = toProtectedMediaApiPath(rawUrl);
    api
      .get(mediaPath, { responseType: "blob" })
      .then((res) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(res.data);
        setState({ url: rawUrl, src: objectUrl, loading: false, error: false });
      })
      .catch(() => {
        if (!active) return;
        setState({ url: rawUrl, src: "", loading: false, error: true });
      });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [rawUrl, isInternal]);

  if (!rawUrl) {
    return { src: "", loading: false, error: false };
  }
  if (!isInternal) {
    return { src: rawUrl, loading: false, error: false };
  }
  if (state.url !== rawUrl) {
    return { src: "", loading: true, error: false };
  }
  return { src: state.src, loading: state.loading, error: state.error };
}
