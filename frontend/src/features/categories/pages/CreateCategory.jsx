import { useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronRight } from "lucide-react";
import AppLayout from "@/app/layouts/AppLayout";
import { Spinner } from "@/shared/components/ui/spinner";
import useCreateCategory from "@/features/categories/hooks/useCreateCategory";
import CategoryForm from "@/features/categories/components/CategoryForm";
import CategoryPreview from "@/features/categories/components/CategoryPreview";
import FormActionBar from "@/shared/components/form/FormActionBar";
import UnsavedChangesDialog from "@/shared/components/form/UnsavedChangesDialog";

export default function CreateCategory() {
  const navigate = useNavigate();

  const {
    activeTab,
    setActiveTab,
    submitting,
    loading,
    notFound,
    isEditMode,
    error,
    fieldErrors,
    tabErrors,
    isDirty,
    unsavedGuard,
    imagePreview,
    handleImageChange,
    form,
    update,
    removeTag,
    handleSubmit,
    handleCancel,
    isFirstStep,
    isLastStep,
    goPrevious,
    goNext,
    setImageFile,
    setImagePreview,
  } = useCreateCategory();

  if (loading) {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center min-h-[calc(100vh-140px)] text-slate-400">
          <Spinner className="w-8 h-8 text-[#6C1D5F] mb-3" />
          <p className="text-[13px] font-semibold">Loading category data...</p>
        </div>
      </AppLayout>
    );
  }

  if (notFound) {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center min-h-[calc(100vh-140px)] text-slate-400">
          <div className="bg-rose-50 text-rose-500 w-12 h-12 rounded-full flex items-center justify-center mb-4 text-xl font-bold">
            !
          </div>
          <h2 className="text-lg font-bold text-slate-800 mb-2">Category not found.</h2>
          <p className="text-xs text-slate-500 mb-5">
            The category you are trying to edit does not exist or has been removed.
          </p>
          <button
            type="button"
            onClick={() => navigate("/categories")}
            className="flex items-center gap-1.5 px-4 py-2 text-[12.5px] font-semibold text-slate-700 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft size={13} /> Back to Categories
          </button>
        </div>
      </AppLayout>
    );
  }

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!isLastStep) {
      goNext();
      return;
    }
    handleSubmit();
  };

  return (
    <AppLayout>
      <div className="max-w-[1400px] mx-auto pb-12 space-y-5">
        {/* Compact Header & Breadcrumbs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <nav className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
              <button
                type="button"
                onClick={handleCancel}
                className="hover:text-[#6C1D5F] cursor-pointer"
              >
                Categories
              </button>
              <ChevronRight size={11} className="text-slate-300" />
              <span className="text-slate-700 font-bold">
                {isEditMode ? "Edit Category" : "Create Category"}
              </span>
            </nav>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                {isEditMode ? "Edit Category" : "Create New Category"}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                  form.status === "Published"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-amber-50 text-amber-700 border border-amber-200"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    form.status === "Published" ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                {form.status}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-5 items-start">
          <form
            noValidate
            onSubmit={handleFormSubmit}
            className="col-span-12 lg:col-span-8 space-y-4"
          >
            {error && (
              <div
                role="alert"
                className="px-4 py-3 bg-rose-50 border border-rose-200 rounded-xl text-[12.5px] font-semibold text-rose-700"
              >
                {error}
              </div>
            )}

            <CategoryForm
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              fieldErrors={fieldErrors}
              tabErrors={tabErrors}
              isEditMode={isEditMode}
              submitting={submitting}
              onPublishNow={() => {
                update("status", "Published");
                handleSubmit("Published");
              }}
              form={form}
              update={update}
              removeTag={removeTag}
              imagePreview={imagePreview}
              handleImageChange={handleImageChange}
              setImageFile={setImageFile}
              setImagePreview={setImagePreview}
            />

            <FormActionBar
              isDirty={isDirty}
              submitting={submitting}
              validationErrorCount={Object.keys(fieldErrors).length}
              statusText={
                isDirty
                  ? "Unsaved changes"
                  : isEditMode
                    ? `Editing category · Status: ${form.status}`
                    : "New category"
              }
              onCancel={handleCancel}
              onPrevious={isFirstStep ? undefined : goPrevious}
              onNext={isLastStep ? undefined : goNext}
              showSubmit={isLastStep}
              onSaveDraft={() => handleSubmit("Draft")}
              draftLabel="Save Draft"
              submitLabel={isEditMode ? "Save Changes" : "Create Category"}
              submittingLabel={isEditMode ? "Saving..." : "Creating..."}
            />
          </form>

          <div className="col-span-12 lg:col-span-4 lg:sticky lg:top-20">
            <CategoryPreview form={form} />
          </div>
        </div>
      </div>

      <UnsavedChangesDialog
        open={unsavedGuard.showLeaveDialog}
        onKeepEditing={unsavedGuard.cancelLeave}
        onDiscard={unsavedGuard.proceedLeave}
      />
    </AppLayout>
  );
}
