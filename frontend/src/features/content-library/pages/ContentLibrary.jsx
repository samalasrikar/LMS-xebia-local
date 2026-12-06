import AppLayout from "@/app/layouts/AppLayout";
import useContentLibrary from "@/features/content-library/hooks/useContentLibrary";
import ContentLibraryHeader from "@/features/content-library/components/ContentLibraryHeader";
import ContentLibraryGrid from "@/features/content-library/components/ContentLibraryGrid";
import ContentLibraryModal from "@/features/content-library/components/ContentLibraryModal";
import DeleteDialog from "@/shared/components/DeleteDialog";
import { CardGridSkeleton, QueryErrorState, RefreshingPill } from "@/shared/components/ui/data-states";

export default function ContentLibrary() {
  const {
    contents,
    submodules,
    modules,
    courses,
    loading,
    isError,
    isRefreshing,
    loadData,
    toast,
    searchQuery,
    setSearchQuery,
    selectedType,
    setSelectedType,
    selectedModuleId,
    setSelectedModuleId,
    selectedCourseId,
    setSelectedCourseId,
    selected,
    isModalOpen,
    setIsModalOpen,
    editingContent,
    contentTitle,
    setContentTitle,
    contentBody,
    setContentBody,
    contentType,
    setContentType,
    videoUrl,
    setVideoUrl,
    pdfUrl,
    setPdfUrl,
    targetSubModuleId,
    setTargetSubModuleId,
    getContentItemType,
    filteredContents,
    handleToggleSelect,
    handleToggleAll,
    handleOpenModal,
    handleSubmitForm: handleSaveContent,
    handleDeleteSingle: handleDeleteContent,
    handleDeleteBulk: handleBulkDelete,
    deleteTarget,
    setDeleteTarget,
    deleting,
    confirmDelete,
  } = useContentLibrary();

  // Convert Set to Array for length checking
  const selectedList = Array.from(selected);

  return (
    <AppLayout>
      <div className="max-w-[1400px] mx-auto space-y-5">
        
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <ContentLibraryHeader
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            selectedType={selectedType}
            setSelectedType={setSelectedType}
            selectedModuleId={selectedModuleId}
            setSelectedModuleId={setSelectedModuleId}
            selectedCourseId={selectedCourseId}
            setSelectedCourseId={setSelectedCourseId}
            courses={courses}
            modules={modules}
            handleOpenModal={handleOpenModal}
            handleBulkDelete={handleBulkDelete}
            selectedCount={selectedList.length}
          />
          <RefreshingPill refreshing={isRefreshing} />
        </div>

        {loading ? (
          <CardGridSkeleton count={6} className="grid-cols-1 md:grid-cols-2 lg:grid-cols-3" />
        ) : isError ? (
          <QueryErrorState
            title="Unable to load content library"
            message="We couldn't fetch lesson content right now. Please try again."
            onRetry={loadData}
          />
        ) : (
          <ContentLibraryGrid
            contents={contents}
            filteredContents={filteredContents}
            selected={selectedList}
            handleToggleSelect={handleToggleSelect}
            handleToggleAll={handleToggleAll}
            getContentItemType={getContentItemType}
            handleOpenModal={handleOpenModal}
            handleDeleteContent={handleDeleteContent}
            submodules={submodules}
          />
        )}

        <ContentLibraryModal
          isModalOpen={isModalOpen}
          setIsModalOpen={setIsModalOpen}
          editingContent={editingContent}
          contentTitle={contentTitle}
          setContentTitle={setContentTitle}
          contentBody={contentBody}
          setContentBody={setContentBody}
          contentType={contentType}
          setContentType={setContentType}
          videoUrl={videoUrl}
          setVideoUrl={setVideoUrl}
          pdfUrl={pdfUrl}
          setPdfUrl={setPdfUrl}
          targetSubModuleId={targetSubModuleId}
          setTargetSubModuleId={setTargetSubModuleId}
          submodules={submodules}
          handleSaveContent={handleSaveContent}
        />

        <DeleteDialog
          show={!!deleteTarget}
          title="Delete Content"
          message="Are you sure you want to permanently delete this content? This action cannot be undone."
          itemName={deleteTarget?.label}
          deleting={deleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
        />

        {/* Toast Notification */}
        {toast && (
          <div className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-lg shadow-lg border animate-[slideIn_0.3s_ease-out] ${
            toast.type === "error" ? "bg-red-50 border-red-200 text-red-700" : "bg-emerald-50 border-emerald-200 text-emerald-700"
          }`}>
            <span className={`w-2 h-2 rounded-full ${toast.type === "error" ? "bg-red-500" : "bg-emerald-500"} flex-shrink-0 animate-pulse`} />
            <span className="text-[13px] font-semibold">{toast.message}</span>
          </div>
        )}

      </div>
    </AppLayout>
  );
}
