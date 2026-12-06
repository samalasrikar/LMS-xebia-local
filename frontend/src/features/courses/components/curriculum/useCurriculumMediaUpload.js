import { useCallback, useState } from "react";
import contentService from "@/features/content-library/services/contentService";
import { getApiErrorMessage } from "@/shared/utils/apiError";

/**
 * Shared hook for curriculum block file uploads (video, image, audio, document)
 * with upload progress tracking and automatic input reset.
 */
export default function useCurriculumMediaUpload({
  courseId,
  handleVideoUrlChange,
  setDownloadUrl,
  setDownloadDisplayName,
  setPdfUrl,
  setUploadedFileName,
  showToast,
}) {
  const [uploadingCategory, setUploadingCategory] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  const uploadMediaFile = useCallback(
    async (e, { category, onSuccess, errorFallbackMessage }) => {
      const input = e.target;
      const file = input?.files?.[0];
      if (!file) return;

      setUploadingCategory(category);
      setUploadProgress(0);
      try {
        const result = await contentService.uploadFile(file, {
          category,
          courseId,
          onProgress: setUploadProgress,
        });
        onSuccess(result, file);
      } catch (err) {
        console.error(err);
        showToast(getApiErrorMessage(err, errorFallbackMessage), "error");
      } finally {
        setUploadingCategory(null);
        setUploadProgress(0);
        if (input) {
          input.value = "";
        }
      }
    },
    [courseId, showToast]
  );

  const handleVideoUpload = useCallback(
    (e) =>
      uploadMediaFile(e, {
        category: "video",
        errorFallbackMessage: "Failed to upload video.",
        onSuccess: (result, file) => {
          handleVideoUrlChange?.(result.url);
          setUploadedFileName?.(result.filename || file.name);
          showToast("Video uploaded successfully!");
        },
      }),
    [uploadMediaFile, handleVideoUrlChange, setUploadedFileName, showToast]
  );

  const handleImageUpload = useCallback(
    (e) =>
      uploadMediaFile(e, {
        category: "image",
        errorFallbackMessage: "Failed to upload image.",
        onSuccess: (result, file) => {
          setDownloadUrl?.(result.url);
          setUploadedFileName?.(result.filename || file.name);
          showToast("Image uploaded!");
        },
      }),
    [uploadMediaFile, setDownloadUrl, setUploadedFileName, showToast]
  );

  const handleFileUpload = useCallback(
    (e) =>
      uploadMediaFile(e, {
        category: "general",
        errorFallbackMessage: "Failed to upload file.",
        onSuccess: (result, file) => {
          setDownloadUrl?.(result.url);
          setDownloadDisplayName?.(result.filename || file.name);
          showToast("File uploaded!");
        },
      }),
    [uploadMediaFile, setDownloadUrl, setDownloadDisplayName, showToast]
  );

  const handleAudioUpload = useCallback(
    (e) =>
      uploadMediaFile(e, {
        category: "audio",
        errorFallbackMessage: "Failed to upload audio.",
        onSuccess: (result, file) => {
          setDownloadUrl?.(result.url);
          setDownloadDisplayName?.(result.filename || file.name);
          showToast("Audio uploaded!");
        },
      }),
    [uploadMediaFile, setDownloadUrl, setDownloadDisplayName, showToast]
  );

  const handlePdfUpload = useCallback(
    (e) =>
      uploadMediaFile(e, {
        category: "document",
        errorFallbackMessage: "Failed to upload PDF.",
        onSuccess: (result, file) => {
          setPdfUrl?.(result.url);
          setUploadedFileName?.(result.filename || file.name);
          showToast("PDF uploaded!");
        },
      }),
    [uploadMediaFile, setPdfUrl, setUploadedFileName, showToast]
  );

  return {
    uploadingCategory,
    uploadProgress,
    handleVideoUpload,
    handleImageUpload,
    handleFileUpload,
    handleAudioUpload,
    handlePdfUpload,
  };
}
