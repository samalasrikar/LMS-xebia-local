import React from "react";
import NotificationsPage from "@/shared/components/NotificationsPage";
import { useAuth } from "@/features/auth/context/AuthContext";

export default function StudentNotifications() {
  const { user } = useAuth();
  return <NotificationsPage role={user?.role || "student"} userId={user?.userId || user?.id || "s4"} />;
}
