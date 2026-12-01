"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import AdminPanelSettingsOutlined from "@mui/icons-material/AdminPanelSettingsOutlined";
import MedicalServicesOutlined from "@mui/icons-material/MedicalServicesOutlined";
import { fetchApi } from "@/lib/api-client";

interface ModeSwitchButtonProps {
  isDualDoctorAdmin?: boolean;
  isAdminElevated?: boolean;
  inAdminWorkspace?: boolean;
}

export default function ModeSwitchButton({
  isDualDoctorAdmin,
  isAdminElevated,
  inAdminWorkspace,
}: ModeSwitchButtonProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [exiting, setExiting] = useState(false);

  if (!isDualDoctorAdmin) return null;

  if (inAdminWorkspace && isAdminElevated) {
    const handleExitAdmin = async () => {
      if (exiting) return;
      setExiting(true);
      try {
        const res = await fetchApi("/api/auth/de-elevate-admin", { method: "POST" });
        if (!res.ok) throw new Error("Failed to exit admin mode");
        await queryClient.invalidateQueries({ queryKey: ["auth-me"] });
        toast.success("Returned to Doctor mode");
        router.push("/doctor");
        router.refresh();
      } catch {
        toast.error("Could not return to Doctor mode");
        setExiting(false);
      }
    };

    return (
      <button
        type="button"
        onClick={handleExitAdmin}
        disabled={exiting}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 transition-all cursor-pointer disabled:opacity-60"
      >
        <MedicalServicesOutlined sx={{ fontSize: 15 }} />
        <span>{exiting ? "Switching..." : "Back to Doctor"}</span>
      </button>
    );
  }

  return (
    <Link
      href="/admin"
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 shadow-xs transition-all"
    >
      <AdminPanelSettingsOutlined sx={{ fontSize: 15 }} />
      <span>Switch to Admin</span>
    </Link>
  );
}
