import React from "react";
import { Lightbulb, CheckCircle, Star, Clock, Image as ImageIcon } from "lucide-react";
import { ProtectedImage } from "@/features/courses/components/curriculum/ProtectedMedia";

export default function CoursePreview({
  thumbnail,
  activeCategoryName,
  title,
  description,
  getCombinedDuration,
  price,
  currency,
  status,
  featured,
}) {
  return (
    <div className="col-span-12 lg:col-span-4 space-y-4 lg:sticky lg:top-20 text-left">
      {/* Live Preview Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3.5">
        <div className="flex items-center justify-between">
          <h4 className="text-[10.5px] font-bold text-slate-400 uppercase tracking-widest">
            Live Catalog Preview
          </h4>
          <span className="px-2 py-0.5 bg-purple-50 border border-purple-100 text-[#6C1D5F] rounded text-[10px] font-bold uppercase tracking-wider">
            {status || "Published"}
          </span>
        </div>

        <div className="rounded-xl border border-slate-200/80 overflow-hidden shadow-xs bg-white">
          <div className="aspect-video bg-slate-100 relative">
            {thumbnail ? (
              <ProtectedImage src={thumbnail} className="w-full h-full object-cover" alt="Course preview" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-300">
                <ImageIcon size={30} />
              </div>
            )}
            {featured && (
              <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white shadow-xs">
                Featured
              </span>
            )}
          </div>

          <div className="p-4 space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 bg-purple-50 border border-purple-100 text-[#6C1D5F] rounded text-[9.5px] font-bold uppercase tracking-wider">
                {activeCategoryName}
              </span>
              <span className="text-[10.5px] text-slate-400 flex items-center gap-1 font-medium">
                <Star size={11} className="text-slate-300" /> Not rated
              </span>
            </div>

            <h5 className="font-bold text-[13.5px] text-slate-800 leading-snug line-clamp-1">
              {title || "Course Title Preview"}
            </h5>

            <p className="text-[11.5px] text-slate-400 leading-normal line-clamp-2">
              {description ||
                "The short description you enter under the Description tab will appear here."}
            </p>

            <div className="flex items-center justify-between pt-2.5 border-t border-slate-100">
              <div className="flex items-center gap-1 text-slate-500">
                <Clock size={12} />
                <span className="text-[10.5px] font-bold uppercase tracking-wider">
                  {getCombinedDuration()}
                </span>
              </div>
              <div className="text-[13.5px] font-extrabold text-[#6C1D5F]">
                {price && Number(price) > 0
                  ? `${currency?.match(/\(([^)]+)\)/)?.[1] || "$"}${Number(price).toFixed(2)}`
                  : "Free"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Compact Guidance */}
      <div className="bg-[#6C1D5F]/[0.04] p-4 rounded-xl border border-[#6C1D5F]/15 space-y-2.5">
        <h4 className="text-[12px] font-bold text-[#6C1D5F] flex items-center gap-1.5">
          <Lightbulb size={15} /> Course Setup Tips
        </h4>
        <ul className="space-y-2 text-[11.5px] text-slate-600 leading-relaxed font-medium">
          <li className="flex gap-2 items-start">
            <CheckCircle size={13} className="text-[#6C1D5F] mt-0.5 shrink-0" />
            <span>Switch between any tab freely—your inputs are preserved as you work.</span>
          </li>
          <li className="flex gap-2 items-start">
            <CheckCircle size={13} className="text-[#6C1D5F] mt-0.5 shrink-0" />
            <span>Use Media & Highlights to set the cover image, teaser, and learning takeaways.</span>
          </li>
          <li className="flex gap-2 items-start">
            <CheckCircle size={13} className="text-[#6C1D5F] mt-0.5 shrink-0" />
            <span>Add structured modules in Curriculum Builder after saving.</span>
          </li>
        </ul>
      </div>
    </div>
  );
}
