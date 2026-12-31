"use client";

import { useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { fetchApi } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AuthShell from "@/components/shared/AuthShell";
import {
  AutorenewOutlined,
  VisibilityOutlined,
  VisibilityOffOutlined,
  ArrowBackOutlined,
  CheckCircleOutlineOutlined,
  KeyOutlined,
} from "@mui/icons-material";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  if (!token) {
    return (
      <div className="text-center py-4 space-y-4">
        <div className="size-14 rounded-2xl bg-[#FFFDF2] border border-[#EADBC1] text-[#9A6B00] flex items-center justify-center mx-auto shadow-xs">
          <KeyOutlined sx={{ fontSize: 28 }} />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[#111111]">Missing or Expired Token</h2>
          <p className="text-xs text-neutral-600 leading-relaxed max-w-sm mx-auto">
            This password reset link is invalid, expired, or already used. Please request a fresh reset link to continue.
          </p>
        </div>
        <Button asChild className="w-full h-11 bg-[#0A0A0A] hover:bg-black text-[#FFD700] border border-[#FFD700]/50 text-xs font-bold uppercase tracking-wider rounded-xl cursor-pointer">
          <Link href="/forgot-password" className="inline-flex items-center gap-1.5">
            <ArrowBackOutlined sx={{ fontSize: 16 }} />
            <span>Request New Reset Link</span>
          </Link>
        </Button>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (password !== confirmPassword) {
      setMessage("Passwords do not match");
      setStatus("error");
      return;
    }

    if (password.length < 6) {
      setMessage("Password must be at least 6 characters");
      setStatus("error");
      return;
    }

    setStatus("loading");
    setMessage("");

    try {
      const res = await fetchApi("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password }),
        headers: { "Content-Type": "application/json" },
      });

      const data = await res.json();

      if (res.ok) {
        setStatus("success");
        setMessage("Your clinical staff password has been reset successfully.");
        setTimeout(() => router.push("/login"), 2500);
      } else {
        setStatus("error");
        setMessage(data.error || "Failed to reset password. The link may have expired.");
      }
    } catch {
      setStatus("error");
      setMessage("Something went wrong. Please verify your connection and try again.");
    }
  }

  if (status === "success") {
    return (
      <div className="text-center space-y-4 py-2">
        <div className="p-4 bg-[#FFFDF2] text-[#111111] border border-[#EADBC1] rounded-xl text-xs font-semibold space-y-2">
          <div className="flex items-center justify-center gap-1.5 text-[#8A5E00]">
            <CheckCircleOutlineOutlined sx={{ fontSize: 20 }} />
            <span className="font-bold">Password Updated</span>
          </div>
          <p className="text-[11px] text-neutral-700 leading-relaxed">{message}</p>
          <p className="text-[10px] text-[#8A5E00] font-medium">
            Redirecting to login portal in 2.5 seconds...
          </p>
        </div>
        <Button asChild className="w-full h-11 bg-[#0A0A0A] hover:bg-black text-[#FFD700] border border-[#FFD700]/50 text-xs font-bold uppercase tracking-wider rounded-xl cursor-pointer">
          <Link href="/login">Sign In With New Password</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="password" className="text-neutral-700 text-xs font-bold uppercase tracking-wider">
          New Password <span className="text-red-500">*</span>
        </Label>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            required
            className="h-11 bg-white border-[#D6D0C4] text-[#111111] text-sm pr-11 focus:border-[#CA8A04] rounded-xl"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-400 hover:text-[#111111] cursor-pointer transition-colors"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? (
              <VisibilityOffOutlined sx={{ fontSize: 18 }} />
            ) : (
              <VisibilityOutlined sx={{ fontSize: 18 }} />
            )}
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="confirmPassword" className="text-neutral-700 text-xs font-bold uppercase tracking-wider">
          Confirm New Password <span className="text-red-500">*</span>
        </Label>
        <div className="relative">
          <Input
            id="confirmPassword"
            type={showConfirmPassword ? "text" : "password"}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            required
            className="h-11 bg-white border-[#D6D0C4] text-[#111111] text-sm pr-11 focus:border-[#CA8A04] rounded-xl"
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
            className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-400 hover:text-[#111111] cursor-pointer transition-colors"
            aria-label={showConfirmPassword ? "Hide password" : "Show password"}
          >
            {showConfirmPassword ? (
              <VisibilityOffOutlined sx={{ fontSize: 18 }} />
            ) : (
              <VisibilityOutlined sx={{ fontSize: 18 }} />
            )}
          </button>
        </div>
      </div>

      {status === "error" && (
        <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 p-3 rounded-xl font-medium">
          {message}
        </div>
      )}

      <Button
        type="submit"
        className="w-full h-11 bg-[#0A0A0A] hover:bg-black text-[#FFD700] border border-[#FFD700]/50 hover:border-[#FFD700] font-bold text-xs uppercase tracking-wider rounded-xl shadow-md active:scale-[0.98] transition-all cursor-pointer"
        disabled={status === "loading"}
      >
        {status === "loading" && <AutorenewOutlined sx={{ fontSize: 16 }} className="mr-2 animate-spin" />}
        {status === "loading" ? "Updating Password..." : "Update Password & Continue"}
      </Button>

      <div className="pt-2 text-center">
        <Link
          href="/login"
          className="text-xs font-semibold text-neutral-600 hover:text-[#8A5E00] inline-flex items-center gap-1 min-h-[40px] transition-colors"
        >
          <ArrowBackOutlined sx={{ fontSize: 14 }} />
          <span>Cancel and return to login</span>
        </Link>
      </div>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell
      badgeText="Credential Reset"
      title="Set New Password"
      subtitle="Create a strong password for your clinical portal account."
    >
      <Suspense
        fallback={
          <div className="text-center py-6">
            <AutorenewOutlined sx={{ fontSize: 24 }} className="animate-spin text-[#9A6B00] mx-auto" />
          </div>
        }
      >
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
