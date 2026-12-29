import { requireRole } from "@/lib/auth/permissions";
import { getPaginatedNotificationLogs } from "@/lib/data/notificationLogs";
import NotificationLogPanel from "@/features/operations/NotificationLogPanel";

export default async function AdminNotificationsPage() {
    await requireRole(["ADMIN"], { callbackUrl: "/admin/notifications" });

    const initial = await getPaginatedNotificationLogs({ page: 1, limit: 15 });

    return (
        <NotificationLogPanel
            initialLogs={initial.logs}
            initialTotal={initial.total}
            initialCounts={initial.counts}
            pageSize={initial.limit}
        />
    );
}
