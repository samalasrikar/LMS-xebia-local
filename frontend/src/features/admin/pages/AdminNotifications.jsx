import React from "react";
import AppLayout from "@/app/layouts/AppLayout";
import NotificationsPage from "@/shared/components/NotificationsPage";
import { useAuth } from "@/features/auth/context/AuthContext";

export default function AdminNotifications() {
  const { user } = useAuth();
  return (
    <AppLayout>
      <NotificationsPage role={user?.role || "admin"} userId={user?.userId || user?.id || "a1"} />
    </AppLayout>
  );
}
