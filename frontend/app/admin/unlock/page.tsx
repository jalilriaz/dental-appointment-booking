import { Suspense } from "react";
import { requireAdminElevationCandidate } from "@/lib/auth/permissions";
import AdminUnlockForm from "@/components/admin/AdminUnlockForm";

export default async function AdminUnlockPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await searchParams;
  const user = await requireAdminElevationCandidate(callbackUrl);

  return (
    <Suspense fallback={null}>
      <AdminUnlockForm userName={user.name} userEmail={user.email} />
    </Suspense>
  );
}
