import prisma from "@/lib/prisma";

export type FeatureKey = "waitlist";

/** Checks whether an optional clinic feature is enabled in SystemSettings. */
export async function isFeatureEnabled(key: FeatureKey): Promise<boolean> {
    if (key === "waitlist") {
        const settings = await prisma.systemSettings.findUnique({
            where: { id: "settings" },
            select: { waitlistEnabled: true },
        });
        return Boolean(settings?.waitlistEnabled);
    }
    return false;
}
