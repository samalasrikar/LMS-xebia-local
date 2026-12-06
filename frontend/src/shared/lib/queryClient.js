import { QueryClient } from "@tanstack/react-query";

const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 409, 422]);

/**
 * Shared React Query client with scoped caching, zero window-focus bursts,
 * and fast error surfacing for client/auth errors.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: (failureCount, error) => {
        const status = error?.response?.status;
        if (status && NON_RETRYABLE_STATUSES.has(status)) {
          return false;
        }
        return failureCount < 1;
      },
    },
    mutations: {
      retry: false,
    },
  },
});

/**
 * Derive a deterministic cache-isolation key segment for the current authenticated identity.
 * Ensures switching accounts or roles never reads another user's cached query results.
 *
 * @param {object|null|undefined} user
 * @returns {string}
 */
export function getAuthScopeKey(user) {
  if (!user || !user.token) return "anon";
  const role = String(user.role || "guest").toLowerCase();
  const id = String(user.userId || user.id || user.email || "self").trim();
  const contentPerm = role === "trainer" ? `:ce=${user.canEditCourseContent ? 1 : 0}` : "";
  return `${role}:${id}${contentPerm}`;
}

export const queryKeys = {
  root: (scope) => ["lms", scope],
  notificationsFeed: (scope, category = "all", size = 50) => [
    "lms",
    scope,
    "notifications",
    "feed",
    category,
    size,
  ],
  notificationsUnread: (scope) => ["lms", scope, "notifications", "unread-count"],
  dashboardStats: (scope) => ["lms", scope, "dashboard", "stats"],
  dashboardRecentCourses: (scope) => ["lms", scope, "dashboard", "recent-courses"],
  dashboardEnrollment: (scope, period) => ["lms", scope, "dashboard", "enrollment", period],
  courses: (scope) => ["lms", scope, "courses"],
  courseDetail: (scope, courseId) => ["lms", scope, "courses", "detail", String(courseId || "")],
  categories: (scope) => ["lms", scope, "categories"],
  categoryDetail: (scope, categoryId) => ["lms", scope, "categories", "detail", String(categoryId || "")],
  modules: (scope, courseId = "all") => ["lms", scope, "modules", String(courseId || "all")],
  batches: (scope) => ["lms", scope, "batches"],
  assignmentConflicts: (scope) => ["lms", scope, "trainers", "assignment-conflicts"],
  learners: (scope, params = {}) => ["lms", scope, "learners", "list", params],
  learnerStats: (scope) => ["lms", scope, "learners", "stats"],
  studentsAll: (scope) => ["lms", scope, "students", "all"],
  trainers: (scope, params = {}) => ["lms", scope, "trainers", "list", params],
  trainerStats: (scope) => ["lms", scope, "trainers", "stats"],
  trainerAssignments: (scope) => ["lms", scope, "assignments", "list", "trainer"],
  studentAssignments: (scope, studentId) => [
    "lms",
    scope,
    "assignments",
    "student",
    String(studentId || ""),
  ],
  studentAssignmentStats: (scope, studentId) => [
    "lms",
    scope,
    "assignments",
    "student-stats",
    String(studentId || ""),
  ],
  assignmentDetail: (scope, assignmentId) => [
    "lms",
    scope,
    "assignments",
    "detail",
    String(assignmentId || ""),
  ],
  submissions: (scope, params = {}) => ["lms", scope, "submissions", "list", params],
  submissionDetail: (scope, submissionId) => [
    "lms",
    scope,
    "submissions",
    "detail",
    String(submissionId || ""),
  ],
  gradebookStats: (scope, params = {}) => ["lms", scope, "submissions", "stats", params],
  quizzes: (scope, studentId = "") => [
    "lms",
    scope,
    "quizzes",
    "list",
    studentId ? String(studentId) : "scoped",
  ],
  quizStats: (scope) => ["lms", scope, "quizzes", "stats"],
  studentQuizStats: (scope, studentId) => [
    "lms",
    scope,
    "quizzes",
    "student-stats",
    String(studentId || ""),
  ],
  quizResultsAll: (scope) => ["lms", scope, "quizzes", "results"],
  quizResultStudent: (scope, quizId, studentId) => [
    "lms",
    scope,
    "quizzes",
    "student-result",
    String(quizId || ""),
    String(studentId || ""),
  ],
  eventsPaginated: (scope, page = 0, size = 10) => ["lms", scope, "events", "page", page, size],
  eventDetail: (scope, eventId) => ["lms", scope, "events", "detail", String(eventId || "")],
  eventRegistrations: (scope, eventId) => ["lms", scope, "events", "registrations", String(eventId || "")],
  studentEvents: (scope, page = 0, size = 100) => ["lms", scope, "events", "catalog", page, size],
  studentDashboard: (scope) => ["lms", scope, "student", "dashboard"],
  studentProgress: (scope) => ["lms", scope, "student", "progress"],
  studentCourseWorkspace: (scope, courseId) => [
    "lms",
    scope,
    "student",
    "workspace",
    String(courseId || ""),
  ],
  studentGrades: (scope, params = {}) => ["lms", scope, "grades", "list", params],
  studentGradeStats: (scope, studentId) => ["lms", scope, "grades", "stats", String(studentId || "")],
  studentCertificates: (scope, params = {}) => ["lms", scope, "certificates", "list", params],
  studentDownloads: (scope, params = {}) => ["lms", scope, "downloads", params],
  studentAnalytics: (scope) => ["lms", scope, "student", "analytics"],
  contentLibrary: (scope) => ["lms", scope, "content-library"],
};

const SCOPE_TO_SEGMENTS = {
  notifications: ["notifications"],
  courses: ["courses", "dashboard", "categories", "student", "content-library", "quizzes", "assignments"],
  curriculum: ["courses", "modules", "dashboard", "student", "content-library"],
  modules: ["modules", "courses", "dashboard", "student"],
  categories: ["categories", "courses", "dashboard"],
  batches: ["batches", "trainers", "learners", "students", "courses", "assignments", "quizzes", "student"],
  students: ["learners", "students", "batches", "dashboard", "student"],
  learners: ["learners", "students", "batches", "dashboard", "student"],
  trainers: ["trainers", "batches", "courses", "dashboard", "student"],
  assignments: ["assignments", "submissions", "student"],
  submissions: ["submissions", "assignments", "grades", "student"],
  quizzes: ["quizzes", "student"],
  events: ["events", "student"],
  progress: ["student", "progress", "courses", "grades"],
  grades: ["grades", "certificates", "student"],
  "content-library": ["content-library", "courses", "modules"],
};

/**
 * Invalidate matching React Query caches when mutations publish data sync events.
 * Preserves existing cached views until background refetch settles.
 *
 * @param {string[]} scopes
 */
export function invalidateQueriesForSyncScopes(scopes = []) {
  const segmentSet = new Set();
  (Array.isArray(scopes) ? scopes : [scopes]).forEach((scope) => {
    const mapped = SCOPE_TO_SEGMENTS[scope];
    if (mapped) {
      mapped.forEach((seg) => segmentSet.add(seg));
    } else if (scope) {
      segmentSet.add(String(scope));
    }
  });

  if (segmentSet.size === 0) return;

  queryClient.invalidateQueries({
    predicate: (query) => {
      const key = query.queryKey;
      if (!Array.isArray(key) || key[0] !== "lms") return false;
      const domainSegment = key[2];
      return domainSegment ? segmentSet.has(domainSegment) : false;
    },
  });
}
