import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart2 } from "lucide-react";
import AppLayout from "@/app/layouts/AppLayout";
import useCategoryDetail from "@/features/categories/hooks/useCategoryDetail";
import CategoryDetailHeader from "@/features/categories/components/CategoryDetailHeader";
import CategoryDetailHero from "@/features/categories/components/CategoryDetailHero";
import CategoryDetailStats from "@/features/categories/components/CategoryDetailStats";
import CategoryDetailCourses from "@/features/categories/components/CategoryDetailCourses";
import CategoryDetailSidebar from "@/features/categories/components/CategoryDetailSidebar";
import DeleteDialog from "@/shared/components/DeleteDialog";
import categoryService from "@/features/categories/services/categoryService";
import { publishDataSync } from "@/shared/utils/dataSync";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/shared/components/ui/dialog";

const ACCENT = "#6C1D5F";

export default function CategoryDetail() {
  const navigate = useNavigate();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);

  const {
    id,
    category,
    courses,
    loading,
    error,
    courseSearch,
    setCourseSearch,
    statusFilter,
    setStatusFilter,
    levelFilter,
    setLevelFilter,
    page,
    setPage,
    PER_PAGE,
    filtered,
    totalPages,
    paginated,
    published,
    drafts,
    totalLearners,
    totalModules,
    totalSubModules,
    enrollTop,
    maxEnroll,
    load,
  } = useCategoryDetail();

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await categoryService.deleteCategory(id);
      publishDataSync(["categories", "courses"]);
      navigate("/categories");
    } catch (err) {
      console.error("Failed to delete category:", err);
    } finally {
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="max-w-[1300px] mx-auto flex flex-col items-center justify-center py-32 text-slate-400 gap-3">
          <div className="w-8 h-8 rounded-full border-3 border-slate-200 border-t-[#6C1D5F] animate-spin" />
          <span className="text-[13px] font-semibold text-slate-500">Loading curriculum...</span>
        </div>
      </AppLayout>
    );
  }

  if (error) {
    return (
      <AppLayout>
        <div className="max-w-[1300px] mx-auto flex flex-col items-center justify-center py-24 text-slate-500 text-center gap-4">
          <div className="p-4 bg-red-50 text-red-650 rounded-full">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div className="space-y-1">
            <h3 className="text-md font-bold text-slate-800">Something went wrong</h3>
            <p className="text-xs text-slate-450 max-w-sm">{error}</p>
          </div>
          <Button
            onClick={() => load()}
            className="bg-[#6C1D5F] text-white hover:bg-[#5A1850] text-xs font-semibold py-2 px-4 rounded-lg cursor-pointer"
          >
            Retry Loading
          </Button>
        </div>
      </AppLayout>
    );
  }

  if (!category) {
    return (
      <AppLayout>
        <div className="max-w-[1300px] mx-auto flex flex-col items-center justify-center py-24 text-slate-450 gap-2">
          <div className="text-4xl">🔍</div>
          <div className="text-[14px] font-bold text-slate-700">Category not found</div>
          <p className="text-xs text-slate-400">The requested category could not be resolved or was deleted.</p>
          <Button onClick={() => navigate("/categories")} variant="outline" className="mt-2 text-xs font-medium cursor-pointer">
            Back to Categories
          </Button>
        </div>
      </AppLayout>
    );
  }

  const cat = category;

  return (
    <AppLayout>
      <div className="max-w-[1300px] mx-auto space-y-4">
        <CategoryDetailHeader
          cat={cat}
          id={id}
          navigate={navigate}
          onAnalytics={() => setShowAnalytics(true)}
          onDelete={() => setShowDeleteConfirm(true)}
        />

        <CategoryDetailHero cat={cat} ACCENT={ACCENT} />

        <CategoryDetailStats
          coursesCount={courses.length}
          totalModules={totalModules}
          totalSubModules={totalSubModules}
          published={published}
          drafts={drafts}
        />

        <div className="flex flex-col lg:flex-row gap-4 items-start pt-2">
          <CategoryDetailCourses
            courses={courses}
            courseSearch={courseSearch}
            setCourseSearch={setCourseSearch}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            levelFilter={levelFilter}
            setLevelFilter={setLevelFilter}
            page={page}
            setPage={setPage}
            PER_PAGE={PER_PAGE}
            filtered={filtered}
            totalPages={totalPages}
            paginated={paginated}
            navigate={navigate}
            loading={loading}
          />

          <CategoryDetailSidebar
            cat={cat}
            ACCENT={ACCENT}
            enrollTop={enrollTop}
            maxEnroll={maxEnroll}
            navigate={navigate}
          />
        </div>
      </div>

      <DeleteDialog
        show={showDeleteConfirm}
        title="Delete Category"
        message="This will permanently remove the category and its associated courses. This action cannot be undone."
        itemName={cat.name}
        deleting={deleting}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={handleConfirmDelete}
      />

      <Dialog open={showAnalytics} onOpenChange={setShowAnalytics}>
        <DialogContent className="max-w-md bg-white p-6 rounded-2xl shadow-xl border border-slate-200">
          <DialogHeader className="flex flex-row items-center gap-3 border-b border-slate-100 pb-3">
            <div className="w-10 h-10 rounded-lg bg-purple-50 text-[#6C1D5F] flex items-center justify-center">
              <BarChart2 size={20} />
            </div>
            <div>
              <DialogTitle className="text-[16px] font-black text-slate-800">Category Summary</DialogTitle>
              <DialogDescription className="text-[11px] text-slate-400">{cat.name}</DialogDescription>
            </div>
          </DialogHeader>
          <div className="space-y-3 my-4 text-[12.5px]">
            <div className="flex justify-between border-b border-slate-50 pb-2">
              <span className="text-slate-500">Total Courses</span>
              <span className="font-bold text-slate-800">{courses.length}</span>
            </div>
            <div className="flex justify-between border-b border-slate-50 pb-2">
              <span className="text-slate-500">Published / Draft</span>
              <span className="font-semibold text-slate-800">{published} / {drafts}</span>
            </div>
            <div className="flex justify-between border-b border-slate-50 pb-2">
              <span className="text-slate-500">Total Modules / Sub-modules</span>
              <span className="font-semibold text-slate-800">{totalModules} / {totalSubModules}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Enrolled Learners</span>
              <span className="font-bold text-slate-800">{totalLearners}</span>
            </div>
          </div>
          <div className="flex justify-end">
            <Button variant="outline" onClick={() => setShowAnalytics(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
