import React from "react";
import AppLayout from "@/app/layouts/AppLayout";
import NotificationsPage from "@/shared/components/NotificationsPage";
import { useAuth } from "@/features/auth/context/AuthContext";

export default function TrainerNotifications() {
  const { user } = useAuth();
  return (
    <AppLayout>
      <NotificationsPage role={user?.role || "trainer"} userId={user?.userId || user?.id || "t1"} />
    </AppLayout>
  );
}
