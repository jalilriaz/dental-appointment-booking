"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import LockOutlined from "@mui/icons-material/LockOutlined";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlined from "@mui/icons-material/VisibilityOffOutlined";
import ArrowBackOutlined from "@mui/icons-material/ArrowBackOutlined";
import AdminPanelSettingsOutlined from "@mui/icons-material/AdminPanelSettingsOutlined";
import { fetchApi } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface AdminUnlockFormProps {
  userName: string;
  userEmail: string | null;
}

export default function AdminUnlockForm({ userName, userEmail }: AdminUnlockFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const rawCallback = searchParams.get("callbackUrl") || "/admin";
  const callbackUrl = rawCallback.startsWith("/admin") && rawCallback !== "/admin/unlock" ? rawCallback : "/admin";

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError("Please enter your password.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const res = await fetchApi("/api/auth/elevate-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setError(data.error || "Incorrect password.");
        setBusy(false);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["auth-me"] });
      router.push(callbackUrl);
      router.refresh();
    } catch {
      setError("Connection error. Please try again.");
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-200/90 bg-white shadow-xl p-7 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-2xl bg-[#0B1528] p-2 flex items-center justify-center shrink-0">
              <Image src="/logo.svg" alt="Elite Dental" width={24} height={24} className="w-full h-full object-contain" />
            </div>
            <div>
              <span className="font-black text-sm text-slate-900 block leading-none">
                ELITE <span className="text-teal-600">DENTAL</span>
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700">
                Admin Elevation
              </span>
            </div>
          </div>
          <div className="size-10 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center">
            <LockOutlined sx={{ fontSize: 20 }} />
          </div>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl font-black text-slate-900 tracking-tight">Re-enter password for Admin mode</h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            Signed in as <span className="font-bold text-slate-800">{userName}</span>
            {userEmail ? ` (${userEmail})` : ""}. Business & governance pages unlock for 15 minutes of activity.
          </p>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="elevate-password" className="text-xs font-bold text-slate-700">
              Account Password
            </Label>
            <div className="relative">
              <Input
                id="elevate-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                autoFocus
                className="pr-10 h-11 rounded-xl border-slate-200 focus-visible:ring-teal-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? <VisibilityOffOutlined sx={{ fontSize: 18 }} /> : <VisibilityOutlined sx={{ fontSize: 18 }} />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            disabled={busy}
            className="w-full h-11 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <AdminPanelSettingsOutlined sx={{ fontSize: 18 }} />
            <span>{busy ? "Verifying..." : "Switch to Admin Mode"}</span>
          </Button>
        </form>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
          <Link
            href="/doctor"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-teal-700 transition-colors"
          >
            <ArrowBackOutlined sx={{ fontSize: 15 }} />
            <span>Back to Doctor Workspace</span>
          </Link>
          <span className="text-[11px] font-semibold text-slate-400">15 min auto-lock</span>
        </div>
      </div>
    </div>
  );
}
