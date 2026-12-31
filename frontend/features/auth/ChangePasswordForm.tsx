"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import AuthShell from "@/components/shared/AuthShell";
import { fetchApi } from "@/lib/api-client";

export default function ChangePasswordForm({ userName, forced }: { userName: string; forced: boolean }) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetchApi("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Password change failed");
      toast.success("Password updated");
      router.push(data.role === "ADMIN" ? "/admin" : data.role === "DOCTOR" ? "/doctor" : "/staff");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Password change failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthShell
      badgeText="Security Update"
      title="Set Personal Password"
      subtitle={
        forced
          ? `${userName}, you must change your temporary password before continuing.`
          : `Update account password for ${userName}.`
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="currentPassword" className="text-neutral-700 text-xs font-bold uppercase tracking-wider">
            Current / Temporary Password
          </Label>
          <Input
            id="currentPassword"
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="h-11 bg-white border-[#D6D0C4] text-[#111111] focus:border-[#CA8A04] rounded-xl text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="newPassword" className="text-neutral-700 text-xs font-bold uppercase tracking-wider">
            New Password (min 8 characters)
          </Label>
          <Input
            id="newPassword"
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="h-11 bg-white border-[#D6D0C4] text-[#111111] focus:border-[#CA8A04] rounded-xl text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword" className="text-neutral-700 text-xs font-bold uppercase tracking-wider">
            Confirm New Password
          </Label>
          <Input
            id="confirmPassword"
            type="password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="h-11 bg-white border-[#D6D0C4] text-[#111111] focus:border-[#CA8A04] rounded-xl text-sm"
          />
        </div>
        <Button
          type="submit"
          disabled={saving}
          className="w-full h-11 bg-[#0A0A0A] hover:bg-black text-[#FFD700] border border-[#FFD700]/50 hover:border-[#FFD700] font-bold text-xs uppercase tracking-wider rounded-xl shadow-md cursor-pointer disabled:opacity-50"
        >
          {saving ? "Saving..." : "Update Password & Continue"}
        </Button>
      </form>
    </AuthShell>
  );
}
