import React from "react";
import NotificationsPage from "@/shared/components/NotificationsPage";
import { useAuth } from "@/features/auth/context/AuthContext";

export default function ManagerNotifications() {
  const { user } = useAuth();
  return <NotificationsPage role={user?.role || "manager"} userId={user?.userId || user?.id || "m1"} />;
}
