import React from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Code2,
  ExternalLink,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  Link2,
  Video,
  Volume2,
} from "lucide-react";
import SafeMediaEmbed from "./SafeMediaEmbed";
import {
  ProtectedAudio,
  ProtectedDownloadButton,
  ProtectedImage,
  ProtectedPdfPreview,
} from "./ProtectedMedia";

/**
 * Read-only lesson content block renderer shared with the learner Course Learning Workspace,
 * mirroring the CurriculumEditor block types cleanly with protected media fetching.
 */
export default function ContentBlockRenderer({ blocks = [], isCompleted = false }) {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 sm:p-10 text-center space-y-2.5">
        <div
          className={`w-10 h-10 rounded-xl mx-auto flex items-center justify-center ${
            isCompleted ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-400"
          }`}
        >
          {isCompleted ? <CheckCircle2 size={20} /> : <BookOpen size={20} />}
        </div>
        <h3 className="text-sm font-bold text-slate-800">
          {isCompleted ? "Topic Completed — No Attached Media" : "No Learning Materials Published Yet"}
        </h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
          {isCompleted
            ? "This lesson has no embedded readings, videos, or downloadable files, and your completion progress is recorded."
            : "Your instructor hasn't published reading blocks, videos, or attachments for this topic yet. You can review other lessons or mark this topic complete when ready."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {blocks.map((block) => {
        const bt = (block.blockType || "").toLowerCase();

        if (bt === "video") {
          const url = block.videoUrl || "";
          const title = block.content || block.title || "Lesson Video";
          return (
            <section
              key={block.id}
              className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#6C1D5F]">
                <Video size={14} />
                <span>{block.title || title}</span>
              </div>
              {url && (
                <div className="aspect-video w-full rounded-xl overflow-hidden bg-slate-900 border border-slate-800">
                  <SafeMediaEmbed url={url} title={title} />
                </div>
              )}
            </section>
          );
        }

        if (bt === "heading") {
          return (
            <h2 key={block.id} className="text-xl font-bold text-slate-900 pt-2">
              {block.content || block.title}
            </h2>
          );
        }

        if (bt === "quote") {
          return (
            <blockquote
              key={block.id}
              className="p-4 border-l-4 border-[#6C1D5F] bg-[#6C1D5F]/[0.04] rounded-r-xl text-[15px] text-slate-700 italic leading-relaxed"
            >
              &ldquo;{block.content}&rdquo;
            </blockquote>
          );
        }

        if (bt === "divider") {
          const style = block.content || "solid";
          const borderStyle =
            style === "dashed"
              ? "border-dashed"
              : style === "dotted"
              ? "border-dotted"
              : "border-solid";
          return (
            <div key={block.id} className="py-3">
              <div className={`w-full border-t-2 ${borderStyle} border-slate-200`} />
            </div>
          );
        }

        if (bt === "image") {
          let alt = block.title || "Lesson visual";
          let caption = "";
          try {
            const meta = JSON.parse(block.content || "{}");
            alt = meta.alt || alt;
            caption = meta.caption || "";
          } catch {
            if (block.content) caption = block.content;
          }
          return (
            <section
              key={block.id}
              className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-xs space-y-2"
            >
              {block.imageUrl ? (
                <div className="rounded-lg overflow-hidden border border-slate-200">
                  <ProtectedImage
                    src={block.imageUrl}
                    alt={alt}
                    className="w-full max-h-[440px] object-contain bg-slate-50"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <ImageIcon size={14} /> Image missing
                </div>
              )}
              {caption && <p className="text-xs text-slate-500 text-center italic">{caption}</p>}
            </section>
          );
        }

        if (bt === "code") {
          let code = block.content || "";
          let language = "code";
          try {
            const meta = JSON.parse(block.content || "{}");
            code = meta.code || code;
            language = meta.language || language;
          } catch {
            /* plain code text */
          }
          return (
            <section key={block.id} className="rounded-xl overflow-hidden border border-slate-700 shadow-xs">
              <div className="flex items-center justify-between px-4 py-2 bg-slate-800 border-b border-slate-700">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-300 uppercase tracking-wider">
                  <Code2 size={12} /> {block.title || language}
                </span>
                <span className="text-[10px] text-slate-400 uppercase">{language}</span>
              </div>
              <pre className="p-4 bg-slate-900 text-slate-100 text-[13px] font-mono overflow-x-auto leading-relaxed whitespace-pre-wrap">
                <code>{code}</code>
              </pre>
            </section>
          );
        }

        if (bt === "table") {
          let headers = [];
          let rows = [];
          try {
            const parsed = JSON.parse(block.content || "{}");
            headers = Array.isArray(parsed.headers) ? parsed.headers : [];
            rows = Array.isArray(parsed.rows) ? parsed.rows : [];
          } catch {
            /* malformed table JSON */
          }
          return (
            <section
              key={block.id}
              className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  {headers.length > 0 && (
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        {headers.map((h, hIdx) => (
                          <th key={hIdx} className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            {h || `Column ${hIdx + 1}`}
                          </th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50/50">
                        {(Array.isArray(row) ? row : []).map((cell, cIdx) => (
                          <td key={cIdx} className="px-4 py-2.5 text-slate-700 align-top">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        }

        if (bt === "pdf" || bt === "download" || bt === "file") {
          const fileUrl = block.pdfUrl || block.imageUrl || "";
          const displayName = block.content || block.title || "Learning Material";
          const isPdf = bt === "pdf" || fileUrl.toLowerCase().endsWith(".pdf");

          return (
            <section
              key={block.id}
              className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100 shrink-0">
                    <FileText size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 truncate">{block.title || displayName}</p>
                    {fileUrl && (
                      <p className="text-[11px] text-slate-400 truncate max-w-[320px]">
                        {fileUrl.split("/").pop()}
                      </p>
                    )}
                  </div>
                </div>
                {fileUrl && (
                  <ProtectedDownloadButton url={fileUrl} filename={displayName} label="Download" />
                )}
              </div>
              {fileUrl && isPdf && <ProtectedPdfPreview url={fileUrl} title={displayName} />}
            </section>
          );
        }

        if (bt === "link") {
          const url = block.videoUrl || block.imageUrl || "";
          const label = block.content || block.title || url;
          return (
            <div
              key={block.id}
              className="flex items-center justify-between gap-3 p-4 bg-blue-50/60 border border-blue-100 rounded-xl"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                  <Link2 size={15} />
                </div>
                <span className="text-xs font-semibold text-blue-900 truncate">{label}</span>
              </div>
              {url && (
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:underline shrink-0"
                >
                  Open <ExternalLink size={12} />
                </a>
              )}
            </div>
          );
        }

        if (bt === "embed") {
          const url = block.videoUrl || block.imageUrl || "";
          const title = block.content || block.title || "Embedded Resource";
          return (
            <section
              key={block.id}
              className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs space-y-3"
            >
              <p className="text-xs font-bold text-slate-700">{title}</p>
              {url && (
                <div className="aspect-video w-full rounded-xl overflow-hidden bg-slate-900 border border-slate-800">
                  <SafeMediaEmbed url={url} title={title} />
                </div>
              )}
            </section>
          );
        }

        if (bt === "callout") {
          return (
            <div
              key={block.id}
              className="p-4 bg-amber-50/70 border border-amber-200 text-amber-950 rounded-xl text-[13.5px] flex gap-3 leading-relaxed"
            >
              <AlertCircle size={18} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="whitespace-pre-wrap">{block.content}</div>
            </div>
          );
        }

        if (bt === "audio") {
          const audioUrl = block.videoUrl || "";
          const audioTitle = block.content || block.title || "Audio Lesson";
          return (
            <section
              key={block.id}
              className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs space-y-2.5"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <Volume2 size={14} className="text-[#6C1D5F]" />
                <span>{audioTitle}</span>
              </div>
              {audioUrl && <ProtectedAudio src={audioUrl} />}
            </section>
          );
        }

        if (bt === "quiz") {
          return (
            <div
              key={block.id}
              className="p-4 bg-white border border-slate-200 rounded-xl flex items-center gap-3 text-xs text-slate-700"
            >
              <HelpCircle size={16} className="text-[#6C1D5F] shrink-0" />
              <div>
                <p className="font-bold">{block.title || "Knowledge Check"}</p>
                <p className="text-slate-500 mt-0.5">Complete quizzes assigned to this module from the Quizzes tab.</p>
              </div>
            </div>
          );
        }

        if (bt === "assignment") {
          let parsed;
          try {
            parsed = JSON.parse(block.content || "{}");
          } catch {
            parsed = { instructions: block.content || "" };
          }
          return (
            <div
              key={block.id}
              className="p-5 bg-white border border-slate-200 rounded-xl space-y-2"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#6C1D5F]">
                <CheckSquare size={15} />
                <span>{block.title || "Lesson Activity"}</span>
              </div>
              {parsed.instructions && (
                <p className="text-[13.5px] text-slate-600 leading-relaxed whitespace-pre-wrap">
                  {parsed.instructions}
                </p>
              )}
            </div>
          );
        }

        // Paragraph / Text / Legacy fallback
        return (
          <section
            key={block.id}
            className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs space-y-2"
          >
            {block.title && bt !== "paragraph" && bt !== "text" && (
              <h3 className="text-sm font-bold text-slate-800">{block.title}</h3>
            )}
            <div className="text-[14px] text-slate-700 leading-relaxed whitespace-pre-wrap">
              {block.content}
            </div>
          </section>
        );
      })}
    </div>
  );
}
