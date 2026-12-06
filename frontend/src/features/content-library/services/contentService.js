import axios from "axios";
import api from "@/shared/services/api";

const UPLOAD_TIMEOUT_MS = 600000;

function inferMediaCategory(file, explicitCategory) {
  if (explicitCategory) return explicitCategory;
  const mime = (file?.type || "").toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  return "general";
}

function buildProgressHandler(onProgress) {
  if (typeof onProgress !== "function") return undefined;
  return (progressEvent) => {
    if (!progressEvent.total) return;
    const pct = Math.min(100, Math.round((progressEvent.loaded * 100) / progressEvent.total));
    onProgress(pct);
  };
}

const contentService = {
  getAllContents: async (config) => {
    const response = await api.get("/contents", config);
    return response.data.data;
  },

  getContentsBySubModuleId: async (subModuleId, config) => {
    const response = await api.get(`/contents?subModuleId=${subModuleId}`, config);
    return response.data.data;
  },

  createContent: async (contentData, config) => {
    const response = await api.post("/contents", contentData, config);
    return response.data.data;
  },

  updateContent: async (id, contentData, config) => {
    const response = await api.put(`/contents/${id}`, contentData, config);
    return response.data.data;
  },

  deleteContent: async (id, config) => {
    const response = await api.delete(`/contents/${id}`, config);
    return response.data;
  },

  reorderContents: async (reorderList, config) => {
    const response = await api.put("/contents/reorder", reorderList, config);
    return response.data;
  },

  uploadFile: async (file, options = {}) => {
    const category = inferMediaCategory(file, options.category);
    const courseId = options.courseId ? Number(options.courseId) : null;
    const onUploadProgress = buildProgressHandler(options.onProgress);

    let presign = null;
    try {
      const presignRes = await api.post("/files/presign-upload", {
        filename: file.name,
        contentType: file.type || null,
        sizeBytes: file.size,
        category,
        courseId,
      });
      presign = presignRes.data?.data ?? null;
    } catch (err) {
      const status = err?.response?.status;
      if (status && status !== 404 && status !== 405 && status !== 501) {
        throw err;
      }
    }

    if (presign?.directUpload && presign?.uploadUrl) {
      try {
        await axios.put(presign.uploadUrl, file, {
          headers: {
            "Content-Type": presign.contentType || file.type || "application/octet-stream",
          },
          timeout: UPLOAD_TIMEOUT_MS,
          onUploadProgress,
        });
        return {
          url: presign.url,
          filename: file.name,
          size: String(file.size),
          contentType: presign.contentType,
          objectKey: presign.objectKey,
          storageProvider: presign.storageProvider,
        };
      } catch (putErr) {
        // If browser direct PUT is blocked (e.g. R2 bucket CORS not configured yet), fall back to backend stream.
        if (putErr?.response) {
          throw putErr;
        }
      }
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("category", category);
    if (courseId) {
      formData.append("courseId", String(courseId));
    }
    const response = await api.post("/files/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: UPLOAD_TIMEOUT_MS,
      onUploadProgress,
    });
    return response.data;
  },
};

export default contentService;
