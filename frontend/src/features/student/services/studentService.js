import api from "@/shared/services/api";

const studentService = {
  getStudents: async (params, config) => {
    const response = await api.get("/students", { ...config, params });
    return response.data;
  },
  getStudentStats: async (config) => {
    const response = await api.get("/students/stats", config);
    return response.data;
  },
  createStudent: async (studentData, config) => {
    const response = await api.post("/students", studentData, config);
    return response.data;
  },
  getStudentById: async (id, config) => {
    const response = await api.get(`/students/${id}`, config);
    return response.data;
  },
  updateStudent: async (id, studentData, config) => {
    const response = await api.put(`/students/${id}`, studentData, config);
    return response.data;
  },
  updateStudentStatus: async (id, active, config) => {
    const response = await api.patch(`/students/${id}/status`, { active }, config);
    return response.data;
  },
  deleteStudent: async (id, config) => {
    const response = await api.delete(`/students/${encodeURIComponent(id)}`, config);
    return response.data;
  },
  resetStudentPassword: async (id, config) => {
    const response = await api.post(`/students/${id}/reset-password`, null, config);
    return response.data;
  },
  assignStudentBatches: async (id, batchIds, config) => {
    const response = await api.put(`/students/${id}/batches`, { batchIds }, config);
    return response.data;
  },
  assignStudentCourses: async (id, courseIds, config) => {
    const response = await api.put(`/students/${id}/courses`, { courseIds }, config);
    return response.data;
  },
  getPasswordResetAudits: async (id, config) => {
    const response = await api.get(`/students/${id}/password-reset-audits`, config);
    return response.data;
  },
  getStudentDashboard: async (config) => {
    const response = await api.get("/student/dashboard", config);
    return response.data?.data;
  },
  getEnrolledCourses: async (config) => {
    const response = await api.get("/student/courses", config);
    return response.data?.data || [];
  },
  getStudentProgress: async (config) => {
    const response = await api.get("/student/progress", config);
    return response.data?.data || [];
  },
  getCourseWorkspace: async (courseId, config) => {
    const response = await api.get(`/student/courses/${courseId}/workspace`, config);
    return response.data?.data;
  },
  recordLessonAccess: async (subModuleId, config) => {
    const response = await api.post(`/student/lessons/${subModuleId}/access`, null, config);
    return response.data?.data;
  },
  markLessonCompleted: async (subModuleId, completed = true, config) => {
    const response = await api.post(`/student/lessons/${subModuleId}/complete`, { completed }, config);
    return response.data?.data;
  },
  getGradesPaginated: async (params, config) => {
    const response = await api.get("/grades", { ...config, params });
    return response.data;
  },
  getGradeStats: async (params, config) => {
    const response = await api.get("/grades/stats", { ...config, params });
    return response.data;
  },
  getCertificatesPaginated: async (params, config) => {
    const response = await api.get("/certificates", { ...config, params });
    return response.data;
  },
  getResourcesPaginated: async (params, config) => {
    const response = await api.get("/resources", { ...config, params });
    return response.data;
  },
  getResourceStats: async (config) => {
    const response = await api.get("/resources/stats", config);
    return response.data;
  },
  getAnalytics: async (config) => {
    const response = await api.get("/student/analytics", config);
    return response.data?.data ?? response.data;
  }
};

export default studentService;
