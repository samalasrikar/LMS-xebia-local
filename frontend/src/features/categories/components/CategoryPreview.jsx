import React from "react";
import { CheckCircle } from "lucide-react";
import CategoryIcon from "@/shared/components/CategoryIcon";

export default function CategoryPreview({ form }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden text-left shadow-xs">
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Live Card Preview
        </div>
        <span
          className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
            form.status === "Published"
              ? "bg-emerald-50 text-emerald-700"
              : form.status === "Draft"
                ? "bg-amber-50 text-amber-700"
                : "bg-slate-100 text-slate-600"
          }`}
        >
          {form.status}
        </span>
      </div>

      <div className="p-4 space-y-4">
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/70">
          <div className="h-1.5" style={{ background: form.accentColor || "#6C1D5F" }} />
          <div className="p-4">
            <div className="rounded-xl flex items-center justify-center mb-3 bg-white border border-slate-100 w-12 h-12 text-[#6C1D5F]">
              <CategoryIcon name={form.emoji || "Folder"} size={22} />
            </div>
            <div className="text-[14px] font-bold text-slate-900 mb-0.5">
              {form.name || "Category Name"}
            </div>
            <div className="text-[11px] text-slate-400 font-mono mb-2">
              xebia.com/categories/{form.slug || "slug"}
            </div>
            <div className="text-[12px] text-slate-600 leading-snug mb-3 line-clamp-2">
              {form.shortDesc || "Short description will appear here."}
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  form.featured ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-500"
                }`}
              >
                {form.featured ? "Featured" : "Standard"}
              </span>
              <span className="text-[11px] text-slate-400 font-medium">
                {form.parentCat || "Top-level"}
              </span>
            </div>
          </div>
        </div>

        <div className="h-px bg-slate-100" />

        <div>
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
            Completeness
          </div>
          <div className="space-y-1.5">
            {[
              { label: "Category name", done: Boolean(form.name.trim()) },
              { label: "URL slug", done: Boolean(form.slug.trim()) },
              { label: "Category icon", done: Boolean(form.emoji) },
              { label: "Accent color", done: Boolean(form.accentColor) },
              { label: "Short description", done: form.shortDesc.trim().length >= 10 },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-2 text-[12px]">
                <div
                  className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                    item.done
                      ? "bg-emerald-50 text-emerald-600"
                      : "bg-slate-100 text-slate-400 border border-slate-200"
                  }`}
                >
                  {item.done ? <CheckCircle size={10} /> : <span className="text-[9px]">○</span>}
                </div>
                <span className={item.done ? "text-slate-700" : "text-slate-400"}>{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
