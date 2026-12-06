import { useMemo } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/context/AuthContext";
import { getAuthScopeKey, queryClient, queryKeys } from "@/shared/lib/queryClient";
import api from "@/shared/services/api";
import courseService from "@/features/courses/services/courseService";
import categoryService from "@/features/categories/services/categoryService";
import batchService from "@/features/batches/services/batchService";
import trainerService from "@/features/trainer/services/trainerService";
import dashboardService from "@/features/admin/services/dashboardService";
import quizService from "@/features/assessments/quizzes/services/quizService";
import assignmentService from "@/features/assessments/assignments/services/assignmentService";
import studentService from "@/features/student/services/studentService";

/**
 * Returns the isolated cache-key prefix for the current authenticated session.
 */
export function useAuthScope() {
  const { user, isAuthenticated } = useAuth();
  return useMemo(() => ({
    scope: getAuthScopeKey(user),
    user,
    role: user?.role || "",
    userId: user?.userId || user?.id || "",
    isAuthenticated,
  }), [user, isAuthenticated]);
}

/**
 * Shared notification feed query hook used across Admin/Trainer/Student Topbars and NotificationsPage.
 * Eliminates route-switch burst requests and shares live unread count cleanly.
 */
export function useNotificationsFeed({ size = 5, category = "all", refetchInterval = 30_000 } = {}) {
  const { scope, role, userId, isAuthenticated } = useAuthScope();
  const enabled = isAuthenticated && Boolean(role) && Boolean(userId);

  const listQuery = useQuery({
    queryKey: queryKeys.notificationsFeed(scope, category, size),
    enabled,
    staleTime: 25_000,
    refetchInterval: enabled ? refetchInterval : false,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const res = await api.get("/notifications", {
        params: { role, userId, category, page: 0, size },
        signal,
      });
      const payload = res.data?.data;
      return Array.isArray(payload) ? payload : payload?.content || [];
    },
  });

  const unreadQuery = useQuery({
    queryKey: queryKeys.notificationsUnread(scope),
    enabled,
    staleTime: 25_000,
    refetchInterval: enabled ? refetchInterval : false,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const res = await api.get("/notifications/unread-count", {
        params: { role, userId },
        signal,
      });
      return Number(res.data?.data ?? 0);
    },
  });

  return { listQuery, unreadQuery, role, userId, scope };
}

export function useDashboardStatsQuery(enabled = true) {
  const { scope, isAuthenticated } = useAuthScope();
  return useQuery({
    queryKey: queryKeys.dashboardStats(scope),
    enabled: isAuthenticated && enabled,
    staleTime: 60_000,
    queryFn: ({ signal }) => dashboardService.getDashboardStats({ signal }),
  });
}

export function useRecentCoursesQuery(enabled = true) {
  const { scope, isAuthenticated } = useAuthScope();
  return useQuery({
    queryKey: queryKeys.dashboardRecentCourses(scope),
    enabled: isAuthenticated && enabled,
    staleTime: 60_000,
    queryFn: ({ signal }) => dashboardService.getRecentCourses({ signal }),
  });
}

export function useEnrollmentAnalyticsQuery(period, enabled = true) {
  const { scope, isAuthenticated } = useAuthScope();
  return useQuery({
    queryKey: queryKeys.dashboardEnrollment(scope, period),
    enabled: isAuthenticated && enabled,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => dashboardService.getEnrollmentAnalytics(period, { signal }),
  });
}

export function useCoursesQuery(options = {}) {
  const { scope, isAuthenticated } = useAuthScope();
  const { enabled = true } = options;
  return useQuery({
    queryKey: queryKeys.courses(scope),
    enabled: isAuthenticated && enabled,
    staleTime: 90_000,
    queryFn: async ({ signal }) => (await courseService.getAllCourses({ signal })) || [],
  });
}

export function useCategoriesQuery(options = {}) {
  const { scope, isAuthenticated } = useAuthScope();
  const { enabled = true } = options;
  return useQuery({
    queryKey: queryKeys.categories(scope),
    enabled: isAuthenticated && enabled,
    staleTime: 90_000,
    queryFn: async ({ signal }) => (await categoryService.getAllCategories({ signal })) || [],
  });
}

export function useBatchesQuery(options = {}) {
  const { scope, isAuthenticated } = useAuthScope();
  const { enabled = true } = options;
  return useQuery({
    queryKey: queryKeys.batches(scope),
    enabled: isAuthenticated && enabled,
    staleTime: 90_000,
    queryFn: async ({ signal }) => (await batchService.getBatches({ signal })) || [],
  });
}

export function useAssignmentConflictsQuery(enabled = true) {
  const { scope, role, isAuthenticated } = useAuthScope();
  return useQuery({
    queryKey: queryKeys.assignmentConflicts(scope),
    enabled: isAuthenticated && role === "admin" && enabled,
    staleTime: 90_000,
    queryFn: async ({ signal }) => {
      const res = await trainerService.getAssignmentConflicts({ signal });
      return res?.data || null;
    },
  });
}

export function useQuizzesQuery(studentId = "", options = {}) {
  const { scope, isAuthenticated } = useAuthScope();
  const { enabled = true } = options;
  return useQuery({
    queryKey: queryKeys.quizzes(scope, studentId),
    enabled: isAuthenticated && enabled,
    staleTime: 60_000,
    queryFn: async ({ signal }) => (await quizService.getQuizzes(studentId, { signal })) || [],
  });
}

export function useQuizStatsQuery(options = {}) {
  const { scope, isAuthenticated } = useAuthScope();
  const { enabled = true } = options;
  return useQuery({
    queryKey: queryKeys.quizStats(scope),
    enabled: isAuthenticated && enabled,
    staleTime: 60_000,
    queryFn: ({ signal }) => quizService.getQuizStats({ signal }),
  });
}

export function useStudentQuizStatsQuery(studentId, options = {}) {
  const { scope, isAuthenticated } = useAuthScope();
  const { enabled = true } = options;
  return useQuery({
    queryKey: queryKeys.studentQuizStats(scope, studentId),
    enabled: isAuthenticated && Boolean(studentId) && enabled,
    staleTime: 60_000,
    queryFn: ({ signal }) => quizService.getStudentQuizStats(studentId, { signal }),
  });
}

export function useAssignmentsQuery(studentId = "", options = {}) {
  const { scope, isAuthenticated } = useAuthScope();
  const { enabled = true } = options;
  return useQuery({
    queryKey: studentId
      ? queryKeys.studentAssignments(scope, studentId)
      : queryKeys.trainerAssignments(scope),
    enabled: isAuthenticated && enabled && (!studentId ? true : Boolean(studentId)),
    staleTime: 60_000,
    queryFn: async ({ signal }) => (await assignmentService.getAssignments(studentId || undefined, { signal })) || [],
  });
}

export function useStudentAssignmentStatsQuery(studentId, options = {}) {
  const { scope, isAuthenticated } = useAuthScope();
  const { enabled = true } = options;
  return useQuery({
    queryKey: queryKeys.studentAssignmentStats(scope, studentId),
    enabled: isAuthenticated && Boolean(studentId) && enabled,
    staleTime: 60_000,
    queryFn: ({ signal }) => assignmentService.getStudentAssignmentStats(studentId, { signal }),
  });
}

export function useStudentsAllQuery(options = {}) {
  const { scope, isAuthenticated } = useAuthScope();
  const { enabled = true } = options;
  return useQuery({
    queryKey: queryKeys.studentsAll(scope),
    enabled: isAuthenticated && enabled,
    staleTime: 90_000,
    queryFn: async ({ signal }) => (await assignmentService.getStudents(undefined, { signal })) || [],
  });
}

export function useLearnerStatsQuery(enabled = true) {
  const { scope, isAuthenticated } = useAuthScope();
  return useQuery({
    queryKey: queryKeys.learnerStats(scope),
    enabled: isAuthenticated && enabled,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const res = await studentService.getStudentStats({ signal });
      return res?.data || res;
    },
  });
}

export function useStudentDashboardQuery(options = {}) {
  const { scope, isAuthenticated } = useAuthScope();
  const { enabled = true } = options;
  return useQuery({
    queryKey: queryKeys.studentDashboard(scope),
    enabled: isAuthenticated && enabled,
    staleTime: 45_000,
    queryFn: ({ signal }) => studentService.getStudentDashboard({ signal }),
  });
}

/**
 * Lightly pre-warms shared portal queries on idle or sidebar navigation hover
 * without delaying initial route render.
 */
export function prefetchForRoute(user, targetPath) {
  if (!user?.token || !targetPath) return;
  const scope = getAuthScopeKey(user);

  if (targetPath.startsWith("/courses") || targetPath === "/trainer/courses") {
    queryClient.prefetchQuery({
      queryKey: queryKeys.courses(scope),
      queryFn: ({ signal }) => courseService.getAllCourses({ signal }),
    });
  } else if (targetPath === "/categories") {
    queryClient.prefetchQuery({
      queryKey: queryKeys.categories(scope),
      queryFn: ({ signal }) => categoryService.getAllCategories({ signal }),
    });
  } else if (targetPath === "/batches" || targetPath === "/trainer/batches") {
    queryClient.prefetchQuery({
      queryKey: queryKeys.batches(scope),
      queryFn: ({ signal }) => batchService.getBatches({ signal }),
    });
  } else if (targetPath === "/trainer/quizzes") {
    queryClient.prefetchQuery({
      queryKey: queryKeys.quizzes(scope, ""),
      queryFn: ({ signal }) => quizService.getQuizzes(undefined, { signal }),
    });
    queryClient.prefetchQuery({
      queryKey: queryKeys.quizStats(scope),
      queryFn: ({ signal }) => quizService.getQuizStats({ signal }),
    });
  } else if (targetPath === "/student/assignments") {
    const sid = user.userId || user.id;
    if (sid) {
      queryClient.prefetchQuery({
        queryKey: queryKeys.studentAssignments(scope, sid),
        queryFn: ({ signal }) => assignmentService.getAssignments(sid, { signal }),
      });
    }
  } else if (targetPath === "/student/quizzes") {
    const sid = user.userId || user.id;
    if (sid) {
      queryClient.prefetchQuery({
        queryKey: queryKeys.quizzes(scope, sid),
        queryFn: ({ signal }) => quizService.getQuizzes(sid, { signal }),
      });
    }
  }
}
