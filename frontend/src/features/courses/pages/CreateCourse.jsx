import { useNavigate } from "react-router-dom";
import AppLayout from "@/app/layouts/AppLayout";
import { Spinner } from "@/shared/components/ui/spinner";
import useCreateCourse from "@/features/courses/hooks/useCreateCourse";
import { AlertCircle, ArrowLeft, ChevronRight } from "lucide-react";
import CourseForm from "@/features/courses/components/CourseForm";
import CoursePreview from "@/features/courses/components/CoursePreview";
import UnsavedChangesDialog from "@/shared/components/form/UnsavedChangesDialog";

export default function CreateCourse() {
  const navigate = useNavigate();

  const {
    isEditMode,
    activeTab,
    setActiveTab,
    fieldErrors,
    tabErrors,
    submitError,
    loadError,
    isDirty,
    unsavedGuard,
    title,
    slug,
    setSlug,
    description,
    setDescription,
    curriculum,
    setCurriculum,
    difficulty,
    setDifficulty,
    durationNum,
    setDurationNum,
    durationUnit,
    setDurationUnit,
    categoryId,
    setCategoryId,
    thumbnail,
    setThumbnail,
    status,
    setStatus,
    active,
    setActive,
    featured,
    setFeatured,
    language,
    setLanguage,
    targetAudience,
    setTargetAudience,
    hasCertificate,
    setHasCertificate,
    currency,
    setCurrency,
    price,
    setPrice,
    courseCode,
    setCourseCode,
    teaserVideoUrl,
    setTeaserVideoUrl,
    takeaways,
    setTakeaways,
    prerequisites,
    setPrerequisites,
    categories,
    submitting,
    uploadingThumbnail,
    uploadingTeaserVideo,
    teaserVideoUploadProgress,
    loadingCourse,
    handleTitleChange,
    handleThumbnailFileChange,
    handleTeaserVideoFileChange,
    handleSaveCourse,
    handleSaveDraft,
    handlePublishNow,
    handleCancel,
    isFirstStep,
    isLastStep,
    goPrevious,
    goNext,
    activeCategoryName,
    getCombinedDuration,
  } = useCreateCourse();

  return (
    <AppLayout>
      <div className="max-w-[1400px] mx-auto pb-12 space-y-5">
        {/* Compact Header & Breadcrumbs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <nav className="flex items-center text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
              <button
                type="button"
                className="hover:text-[#6C1D5F] cursor-pointer"
                onClick={handleCancel}
              >
                Courses
              </button>
              <ChevronRight size={11} className="mx-1 text-slate-300" />
              <span className="text-slate-700 font-bold">
                {isEditMode ? "Edit Course" : "Create Course"}
              </span>
            </nav>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              {isEditMode ? "Edit Course" : "Create New Course"}
            </h1>
          </div>
        </div>

        {loadingCourse ? (
          <div className="bg-white border border-slate-200 rounded-xl p-16 flex flex-col items-center justify-center text-slate-400">
            <Spinner className="h-7 w-7 text-[#6C1D5F] mb-3" />
            <p className="text-[13px] font-medium">Loading course data...</p>
          </div>
        ) : loadError ? (
          <div className="bg-white border border-rose-200 rounded-xl p-12 flex flex-col items-center justify-center text-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertCircle size={20} />
            </div>
            <h2 className="text-base font-bold text-slate-800">{loadError}</h2>
            <button
              type="button"
              onClick={() => navigate("/courses")}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[12.5px] font-semibold text-slate-700 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft size={13} /> Back to Courses
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-12 gap-5 items-start">
            <CourseForm
              isEditMode={isEditMode}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              fieldErrors={fieldErrors}
              tabErrors={tabErrors}
              submitError={submitError}
              isDirty={isDirty}
              title={title}
              slug={slug}
              setSlug={setSlug}
              description={description}
              setDescription={setDescription}
              curriculum={curriculum}
              setCurriculum={setCurriculum}
              difficulty={difficulty}
              setDifficulty={setDifficulty}
              durationNum={durationNum}
              setDurationNum={setDurationNum}
              durationUnit={durationUnit}
              setDurationUnit={setDurationUnit}
              categoryId={categoryId}
              setCategoryId={setCategoryId}
              thumbnail={thumbnail}
              setThumbnail={setThumbnail}
              status={status}
              setStatus={setStatus}
              active={active}
              setActive={setActive}
              featured={featured}
              setFeatured={setFeatured}
              language={language}
              setLanguage={setLanguage}
              targetAudience={targetAudience}
              setTargetAudience={setTargetAudience}
              hasCertificate={hasCertificate}
              setHasCertificate={setHasCertificate}
              currency={currency}
              setCurrency={setCurrency}
              price={price}
              setPrice={setPrice}
              courseCode={courseCode}
              setCourseCode={setCourseCode}
              teaserVideoUrl={teaserVideoUrl}
              setTeaserVideoUrl={setTeaserVideoUrl}
              takeaways={takeaways}
              setTakeaways={setTakeaways}
              prerequisites={prerequisites}
              setPrerequisites={setPrerequisites}
              categories={categories}
              submitting={submitting}
              uploadingThumbnail={uploadingThumbnail}
              uploadingTeaserVideo={uploadingTeaserVideo}
              teaserVideoUploadProgress={teaserVideoUploadProgress}
              handleTitleChange={handleTitleChange}
              handleThumbnailFileChange={handleThumbnailFileChange}
              handleTeaserVideoFileChange={handleTeaserVideoFileChange}
              handleSaveCourse={handleSaveCourse}
              handleSaveDraft={handleSaveDraft}
              handlePublishNow={handlePublishNow}
              handleCancel={handleCancel}
              isFirstStep={isFirstStep}
              isLastStep={isLastStep}
              goPrevious={goPrevious}
              goNext={goNext}
            />

            <CoursePreview
              thumbnail={thumbnail}
              activeCategoryName={activeCategoryName}
              title={title}
              description={description}
              getCombinedDuration={getCombinedDuration}
              price={price}
              currency={currency}
              status={status}
              featured={featured}
            />
          </div>
        )}
      </div>

      <UnsavedChangesDialog
        open={unsavedGuard.showLeaveDialog}
        onKeepEditing={unsavedGuard.cancelLeave}
        onDiscard={unsavedGuard.proceedLeave}
      />
    </AppLayout>
  );
}
