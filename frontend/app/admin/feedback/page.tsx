import { requireRole } from "@/lib/auth/permissions";
import { getFeedbackDashboardData } from "@/lib/services/feedbackAdmin";
import FeedbackPanel from "@/features/polish/FeedbackPanel";

export const dynamic = "force-dynamic";

export default async function AdminFeedbackPage() {
    await requireRole(["ADMIN"], { callbackUrl: "/admin/feedback" });
    const data = await getFeedbackDashboardData();
    return <FeedbackPanel initialReviews={data.reviews} />;
}
