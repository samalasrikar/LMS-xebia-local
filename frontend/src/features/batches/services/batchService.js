import api from "@/shared/services/api";

const batchService = {
  getBatches: async (config) => {
    const response = await api.get("/batches?all=true", config);
    return response.data.data;
  },

  getBatchById: async (id, config) => {
    const response = await api.get(`/batches/${id}`, config);
    return response.data.data;
  },

  createBatch: async (batchData, config) => {
    const response = await api.post("/batches", batchData, config);
    return response.data.data;
  },

  updateBatch: async (id, batchData, config) => {
    const response = await api.put(`/batches/${id}`, batchData, config);
    return response.data.data;
  },

  deleteBatch: async (id, config) => {
    const response = await api.delete(`/batches/${id}`, config);
    return response.data.data;
  },

  getBatchTrainerAssignments: async (id, config) => {
    const response = await api.get(`/batches/${encodeURIComponent(id)}/trainer-assignments`, config);
    return response.data.data;
  },

  assignTrainersToBatchCourse: async (batchId, courseId, trainerIds, config) => {
    const response = await api.put(
      `/batches/${encodeURIComponent(batchId)}/courses/${courseId}/trainers`,
      { trainerIds },
      config
    );
    return response.data.data;
  }
};

export default batchService;
