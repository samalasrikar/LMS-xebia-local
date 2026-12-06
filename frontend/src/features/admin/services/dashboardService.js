import api from "@/shared/services/api";

const dashboardService = {
  async getDashboardStats(config) {
    const response = await api.get("/dashboard/stats", config);
    return response.data.data;
  },

  async getRecentCourses(config) {
    const response = await api.get("/dashboard/recent-courses", config);
    return response.data.data;
  },

  async getEnrollmentAnalytics(period, config) {
    const response = await api.get(`/dashboard/analytics/enrollments`, {
      ...config,
      params: { ...(config?.params || {}), period },
    });
    return response.data.data;
  },
};

export default dashboardService;