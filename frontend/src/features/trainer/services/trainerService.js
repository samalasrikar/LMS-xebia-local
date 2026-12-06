import api from "@/shared/services/api";

const trainerService = {
  getTrainers: async (params = {}, config) => {
    const response = await api.get("/trainers", { ...config, params });
    return response.data;
  },

  getTrainerStats: async (config) => {
    const response = await api.get("/trainers/stats", config);
    return response.data;
  },

  getAssignmentConflicts: async (config) => {
    const response = await api.get("/trainers/assignment-conflicts", config);
    return response.data;
  },

  getTrainerById: async (id) => {
    const response = await api.get(`/trainers/${encodeURIComponent(id)}`);
    return response.data;
  },

  createTrainer: async (payload) => {
    const response = await api.post("/trainers", payload);
    return response.data;
  },

  updateTrainer: async (id, payload) => {
    const response = await api.put(`/trainers/${encodeURIComponent(id)}`, payload);
    return response.data;
  },

  updateTrainerStatus: async (id, active) => {
    const response = await api.patch(`/trainers/${encodeURIComponent(id)}/status`, { active });
    return response.data;
  },

  resetTrainerPassword: async (id) => {
    const response = await api.post(`/trainers/${encodeURIComponent(id)}/reset-password`);
    return response.data;
  },

  assignTrainerBatches: async (id, batchIds) => {
    const response = await api.put(`/trainers/${encodeURIComponent(id)}/batches`, { batchIds });
    return response.data;
  },

  getTrainerAssignments: async (id) => {
    const response = await api.get(`/trainers/${encodeURIComponent(id)}/assignments`);
    return response.data;
  },

  replaceTrainerAssignments: async (id, batches) => {
    const response = await api.put(`/trainers/${encodeURIComponent(id)}/assignments`, { batches });
    return response.data;
  },

  setTrainerBatchCourses: async (id, batchId, courseIds) => {
    const response = await api.put(
      `/trainers/${encodeURIComponent(id)}/assignments/batch/${encodeURIComponent(batchId)}`,
      { courseIds }
    );
    return response.data;
  },

  updateCourseContentPermission: async (id, canEditCourseContent) => {
    const response = await api.patch(`/trainers/${encodeURIComponent(id)}/content-permission`, {
      canEditCourseContent,
    });
    return response.data;
  },

  getPasswordResetAudits: async (id) => {
    const response = await api.get(`/trainers/${encodeURIComponent(id)}/password-reset-audits`);
    return response.data;
  },

  deleteTrainer: async (id) => {
    const response = await api.delete(`/trainers/${encodeURIComponent(id)}`);
    return response.data;
  },
};

export default trainerService;
