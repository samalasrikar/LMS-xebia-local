import React, { useState } from "react";
import { ExternalLink, Loader2, Lock, Video } from "lucide-react";
import { getEmbedInfo } from "@/features/courses/utils/curriculumHelpers";
import { isProtectedInternalUrl, useProtectedMediaUrl } from "./protectedMediaUtils";

/**
 * Renders YouTube, Vimeo, external video links, or authenticated internal uploaded videos.
 */
export default function SafeMediaEmbed({ url, title = "Video preview" }) {
  const [embedBlocked, setEmbedBlocked] = useState(false);
  const embedInfo = getEmbedInfo(url);
  const internalUrl = embedInfo?.type === "direct" && isProtectedInternalUrl(embedInfo.url)
    ? embedInfo.url
    : "";
  const { src: protectedVideoSrc, loading, error } = useProtectedMediaUrl(internalUrl, {
    preferDirectUrl: true,
  });

  if (!embedInfo) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center text-slate-400 space-y-2 p-6">
        <Video size={36} className="mx-auto text-slate-500" />
        <p className="text-[12px] font-bold">Video resource unavailable</p>
      </div>
    );
  }

  if (embedInfo.type === "youtube" || embedInfo.type === "vimeo") {
    if (embedBlocked) {
      return (
        <div className="flex flex-col items-center justify-center gap-3 p-6 text-center text-slate-300">
          <Video size={32} className="text-slate-500" />
          <p className="text-[12px] font-semibold text-slate-400">
            Video preview blocked by a browser extension
          </p>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/15 rounded-lg text-[11px] font-bold text-white transition-colors"
          >
            <ExternalLink size={12} /> Open video in new tab
          </a>
        </div>
      );
    }

    return (
      <iframe
        src={embedInfo.url}
        title={title}
        className="w-full h-full border-none"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        onError={() => setEmbedBlocked(true)}
      />
    );
  }

  if (internalUrl) {
    if (loading) {
      return (
        <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-300 text-xs">
          <Loader2 size={22} className="animate-spin" />
          <span>Loading protected video...</span>
        </div>
      );
    }
    if (error || !protectedVideoSrc) {
      return (
        <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-300 text-xs p-6">
          <Lock size={22} className="text-rose-400" />
          <span>Unable to stream protected video resource.</span>
        </div>
      );
    }
    return (
      <video controls src={protectedVideoSrc} className="w-full h-full object-contain" title={title}>
        <track kind="captions" />
      </video>
    );
  }

  return (
    <video controls src={embedInfo.url} className="w-full h-full object-contain" title={title}>
      <track kind="captions" />
    </video>
  );
}
