import { useState } from "react";
import { Download, ExternalLink, FileText, Loader2, Lock } from "lucide-react";
import api from "@/shared/services/api";
import {
  isProtectedInternalUrl,
  toProtectedMediaApiPath,
  useProtectedMediaUrl,
} from "./protectedMediaUtils";

export function ProtectedImage({ src, alt = "", className = "" }) {
  const { src: resolvedSrc, loading, error } = useProtectedMediaUrl(src);
  const hasExplicitHeight = /\bh-\S+/.test(className);

  if (loading) {
    return (
      <div className={`flex items-center justify-center bg-slate-100 text-slate-400 ${hasExplicitHeight ? "" : "min-h-[160px]"} ${className}`}>
        <Loader2 size={18} className="animate-spin" />
      </div>
    );
  }
  if (error || !resolvedSrc) {
    return (
      <div className={`flex items-center justify-center gap-1.5 bg-slate-100 text-slate-500 text-xs ${hasExplicitHeight ? "" : "min-h-[120px] p-4"} ${className}`}>
        <Lock size={13} /> {hasExplicitHeight ? null : "Unable to load image resource"}
      </div>
    );
  }
  return <img src={resolvedSrc} alt={alt} className={className} />;
}

export function ProtectedAudio({ src, className = "w-full rounded-lg" }) {
  const { src: resolvedSrc, loading, error } = useProtectedMediaUrl(src, { preferDirectUrl: true });

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
        <Loader2 size={14} className="animate-spin" /> Loading audio stream...
      </div>
    );
  }
  if (error || !resolvedSrc) {
    return <p className="text-xs text-rose-600">Unable to access protected audio file.</p>;
  }
  return (
    <audio controls className={className} src={resolvedSrc}>
      Your browser does not support the audio element.
    </audio>
  );
}

export function ProtectedPdfPreview({ url, title = "Document Preview" }) {
  const { src: resolvedSrc, loading, error } = useProtectedMediaUrl(url);

  if (!url) return null;
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 h-64 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500">
        <Loader2 size={16} className="animate-spin" /> Loading protected document...
      </div>
    );
  }
  if (error || !resolvedSrc) {
    return null;
  }

  return (
    <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
      <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-2 text-xs font-semibold text-slate-600">
        <FileText size={13} className="text-[#6C1D5F]" />
        <span className="truncate">{title}</span>
      </div>
      <iframe
        src={resolvedSrc}
        title={title}
        className="w-full h-[460px] border-none bg-slate-100"
      />
    </div>
  );
}

export function ProtectedDownloadButton({ url, filename, label = "Download", className = "" }) {
  const [downloading, setDownloading] = useState(false);

  if (!url) return null;

  if (!isProtectedInternalUrl(url)) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className={
          className ||
          "inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-200 hover:border-[#6C1D5F] text-slate-600 hover:text-[#6C1D5F] rounded-lg text-[12px] font-bold shadow-sm transition-all shrink-0 cursor-pointer"
        }
      >
        <ExternalLink size={13} /> {label}
      </a>
    );
  }

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const response = await api.get(toProtectedMediaApiPath(url), { responseType: "blob" });
      const blobUrl = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = filename || url.split("/").pop() || "resource";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={downloading}
      className={
        className ||
        "inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-200 hover:border-[#6C1D5F] text-slate-600 hover:text-[#6C1D5F] rounded-lg text-[12px] font-bold shadow-sm transition-all shrink-0 cursor-pointer disabled:opacity-60"
      }
    >
      {downloading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
      <span>{downloading ? "Downloading..." : label}</span>
    </button>
  );
}
