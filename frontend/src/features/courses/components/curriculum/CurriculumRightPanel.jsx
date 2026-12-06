import React from "react";
import {
  Globe,
  Clock,
  Layers,
  Plus,
  HelpCircle,
  BookOpen,
  Trash2,
  Edit,
  AlertCircle,
} from "lucide-react";
import { Separator } from "@/shared/components/ui/separator";
import { getContentLabel } from "@/features/courses/utils/curriculumHelpers";

export default function CurriculumRightPanel({
  activeSubModule,
  activeRightTab,
  setActiveRightTab,
  openEditSubModuleDrawer,
  requestDelete,
  openAddModuleModal,
  activeBlock,
  course,
  canEdit = true,
  className = "",
}) {
  const sharedBatchNames = Array.isArray(course?.sharedBatchNames) ? course.sharedBatchNames : [];
  const totalBlocks = activeSubModule?.blocks?.length || 0;

  return (
    <aside className={`w-[264px] bg-white border-l border-slate-200 flex flex-col shrink-0 min-w-0 ${className}`}>
      {/* Tab bar */}
      <div className="px-3 pt-3 pb-0 border-b border-slate-100">
        <div className="flex bg-slate-100 p-0.5 rounded-lg">
          {["submodule", "block"].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveRightTab(tab)}
              className={`flex-1 py-1.5 text-[11px] font-bold rounded-md transition-all capitalize cursor-pointer ${
                activeRightTab === tab
                  ? "bg-white shadow-sm text-[#6C1D5F]"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              {tab === "submodule" ? "Properties" : "Block Details"}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {activeSubModule ? (
          activeRightTab === "submodule" ? (
            /* ── Sub-module properties ── */
            <div className="p-4 space-y-5">
              {/* Course Publication Status */}
              <section className="space-y-2">
                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Course Status</h3>
                <div className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className={`w-2 h-2 rounded-full shrink-0 ${
                    course?.status === "Published" ? "bg-emerald-500" : "bg-amber-400"
                  }`} />
                  <span className="text-[12px] font-semibold text-slate-700 flex-1">
                    {course?.status || "Draft"}
                  </span>
                  {course?.version != null && (
                    <span className="text-[10px] font-mono text-slate-400">v{course.version}</span>
                  )}
                </div>
              </section>

              <Separator className="bg-slate-100" />

              {/* Persisted Metadata */}
              <section className="space-y-2.5">
                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Sub-module Summary</h3>

                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="text-slate-500 flex items-center gap-1"><Layers size={11} /> Content Blocks</span>
                  <span className="font-bold text-slate-800">{totalBlocks}</span>
                </div>

                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="text-slate-500 flex items-center gap-1"><Clock size={11} /> Course Duration</span>
                  <span className="font-semibold text-slate-700">{course?.duration || "Self-paced"}</span>
                </div>

                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="text-slate-500 flex items-center gap-1"><Globe size={11} /> Language</span>
                  <span className="font-semibold text-slate-700">{course?.language || "English"}</span>
                </div>
              </section>

              {sharedBatchNames.length > 0 && (
                <>
                  <Separator className="bg-slate-100" />
                  <section className="space-y-2">
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1">
                      <AlertCircle size={10} /> Shared Batches ({sharedBatchNames.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {sharedBatchNames.map((bName) => (
                        <span
                          key={bName}
                          className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100 text-[10px] font-semibold"
                        >
                          {bName}
                        </span>
                      ))}
                    </div>
                  </section>
                </>
              )}

              {canEdit && (
                <>
                  <Separator className="bg-slate-100" />

                  {/* Quick actions */}
                  <section className="space-y-2">
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Actions</h3>
                    <button
                      onClick={() => openEditSubModuleDrawer(activeSubModule)}
                      className="w-full flex items-center gap-2 px-3 py-2 border border-slate-200 rounded-lg text-[12px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <Edit size={12} /> Edit Sub-module Details
                    </button>
                    <button
                      onClick={() => requestDelete("submodule", activeSubModule)}
                      className="w-full flex items-center gap-2 px-3 py-2 border border-red-200 rounded-lg text-[12px] font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 size={12} /> Delete Sub-module
                    </button>
                  </section>
                </>
              )}
            </div>
          ) : (
            /* ── Block details ── */
            (() => {
              const displayBlock = activeBlock || activeSubModule.blocks?.[0] || activeSubModule.content;
              return (
                <div className="p-4 space-y-5">
                  {!displayBlock ? (
                    <div className="py-8 text-center text-slate-400">
                      <HelpCircle size={24} className="mx-auto mb-2 text-slate-300" />
                      <p className="text-[12px] font-medium">No block selected</p>
                      <p className="text-[11px] text-slate-300 mt-1">Add or select a block in the editor to inspect metadata.</p>
                    </div>
                  ) : (
                    <section className="space-y-2.5">
                      <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Block Metadata</h3>
                      <div className="flex justify-between text-[11.5px]">
                        <span className="text-slate-400">Title</span>
                        <span className="text-slate-700 font-semibold truncate max-w-[140px]">{displayBlock.title || "Untitled"}</span>
                      </div>
                      <div className="flex justify-between text-[11.5px]">
                        <span className="text-slate-400">Type</span>
                        <span className="text-slate-700 font-semibold capitalize">{getContentLabel(displayBlock)}</span>
                      </div>
                      <div className="flex justify-between text-[11.5px]">
                        <span className="text-slate-400">Sort Order</span>
                        <span className="text-slate-700 font-mono font-semibold">{displayBlock.sortOrder ?? 0}</span>
                      </div>
                      <div className="flex justify-between text-[11.5px]">
                        <span className="text-slate-400">Version</span>
                        <span className="text-slate-700 font-mono font-semibold">v{displayBlock.version ?? 0}</span>
                      </div>
                    </section>
                  )}
                </div>
              );
            })()
          )
        ) : (
          <div className="p-6 text-center text-slate-400 pt-12">
            <BookOpen size={24} className="mx-auto mb-3 text-slate-200" />
            <p className="text-[12px] font-medium">Select a lesson to see its properties.</p>
          </div>
        )}
      </div>

      {/* Right panel footer */}
      {canEdit && (
        <div className="border-t border-slate-100 p-3">
          <button
            onClick={openAddModuleModal}
            className="w-full flex items-center gap-2 p-2 text-slate-400 hover:text-[#6C1D5F] hover:bg-[#6C1D5F]/5 border border-dashed border-slate-200 hover:border-[#6C1D5F]/30 rounded-lg transition-all text-[11.5px] font-semibold cursor-pointer"
          >
            <Plus size={12} /> Add Module
          </button>
        </div>
      )}
    </aside>
  );
}
