/**
 * Resolves the target route for an in-app notification based on role and target metadata.
 * @param {object} notification
 * @param {string} fallbackRole
 * @returns {string|null}
 */
export function resolveNotificationRoute(notification, fallbackRole = "student") {
  const targetType = notification?.targetType;
  const targetId = notification?.targetId;
  if (!targetType || !targetId) {
    return null;
  }

  const recipientRole = String(notification?.recipientRole || fallbackRole || "student").toLowerCase();
  const typeKey = String(targetType).toLowerCase();

  if (recipientRole === "trainer") {
    switch (typeKey) {
      case "assignment":
        return `/trainer/gradebook?assignmentId=${encodeURIComponent(targetId)}&type=Assignments&view=completed`;
      case "submission":
        return `/trainer/assignments/review/${encodeURIComponent(targetId)}`;
      case "quiz":
      case "assessment":
        return `/trainer/quizzes?quizId=${encodeURIComponent(targetId)}`;
      case "course":
        return `/trainer/courses/${encodeURIComponent(targetId)}`;
      case "batch":
        return `/trainer/batches?q=${encodeURIComponent(targetId)}`;
      case "event":
        return `/trainer/events/${encodeURIComponent(targetId)}`;
      default:
        return null;
    }
  }

  if (recipientRole === "admin") {
    switch (typeKey) {
      case "course":
        return `/courses/${encodeURIComponent(targetId)}`;
      case "category":
        return `/categories/${encodeURIComponent(targetId)}`;
      case "batch":
        return `/admin/batches?q=${encodeURIComponent(targetId)}`;
      case "event":
        return `/admin/events/edit/${encodeURIComponent(targetId)}`;
      default:
        return null;
    }
  }

  switch (typeKey) {
    case "assignment":
      return `/student/assignments/${encodeURIComponent(targetId)}`;
    case "quiz":
      return notification?.title?.toLowerCase().includes("result")
        ? `/student/quizzes/${encodeURIComponent(targetId)}/result`
        : "/student/quizzes";
    case "grade":
      return "/student/grades";
    case "course":
      return `/student/courses/${encodeURIComponent(targetId)}`;
    case "event":
      return `/student/events/${encodeURIComponent(targetId)}`;
    case "assessment":
      return "/student/assessments";
    default:
      return null;
  }
}
