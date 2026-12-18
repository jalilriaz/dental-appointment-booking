import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import InventoryAdminPanel from "@/features/operations/InventoryAdminPanel";

export const dynamic = "force-dynamic";

export default async function InventoryPage() {
    await requireRole(["ADMIN"], { callbackUrl: "/admin/inventory" });

    const items = await prisma.inventory.findMany({
        orderBy: { itemName: "asc" },
    });

    return (
        <InventoryAdminPanel
            initialItems={items.map((i) => ({
                ...i,
                updatedAt: i.updatedAt.toISOString(),
            }))}
        />
    );
}
