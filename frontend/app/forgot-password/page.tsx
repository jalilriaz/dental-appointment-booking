"use client";

import { useState } from "react";
import Link from "next/link";
import { fetchApi } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AuthShell from "@/components/shared/AuthShell";
import {
  AutorenewOutlined,
  ArrowBackOutlined,
  CheckCircleOutlineOutlined,
  LockResetOutlined,
} from "@mui/icons-material";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const [resetLink, setResetLink] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("loading");
    setMessage("");
    setResetLink(null);

    try {
      const res = await fetchApi("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
        headers: { "Content-Type": "application/json" },
      });

      const data = await res.json();

      if (res.ok) {
        setStatus("success");
        setMessage(data.message || "A secure reset link has been sent to your email address.");
        if (data.resetLink) {
          setResetLink(data.resetLink);
        }
      } else {
        setStatus("error");
        setMessage(data.error || "Something went wrong. Please verify your email.");
      }
    } catch {
      setStatus("error");
      setMessage("Failed to send request. Please check your network connection.");
    }
  }

  return (
    <AuthShell
      badgeText="Account Recovery"
      title="Forgot Password?"
      subtitle="Enter your registered clinical email address and we'll send you a secure link to reset your credentials."
    >
      {status === "success" ? (
        <div className="text-center space-y-4">
          <div className="p-4 bg-[#FFFDF2] text-[#111111] border border-[#EADBC1] rounded-xl text-xs font-semibold leading-relaxed">
            <CheckCircleOutlineOutlined
              sx={{ fontSize: 24, color: "#9A6B00" }}
              className="mx-auto mb-1.5 block"
            />
            {message}
          </div>

          {resetLink && (
            <div className="p-4 bg-amber-50/90 border border-amber-200/90 rounded-xl text-left space-y-2.5">
              <div className="flex items-center gap-1.5 text-amber-900 text-xs font-bold uppercase tracking-wider">
                <LockResetOutlined sx={{ fontSize: 16 }} />
                <span>Demo Environment Reset Helper</span>
              </div>
              <p className="text-xs text-amber-900 leading-relaxed">
                SMTP credentials are not configured for demo accounts. Proceed directly with your generated reset token:
              </p>
              <a
                href={resetLink}
                className="inline-flex items-center justify-center gap-1.5 w-full min-h-[44px] py-2 bg-[#0A0A0A] hover:bg-black text-[#FFD700] border border-[#FFD700]/40 rounded-xl text-xs font-bold transition-colors"
              >
                <LockResetOutlined sx={{ fontSize: 16 }} />
                <span>Open Reset Password Form →</span>
              </a>
            </div>
          )}

          <Button
            asChild
            className="w-full h-11 bg-[#0A0A0A] hover:bg-black text-[#FFD700] border border-[#FFD700]/50 font-bold text-xs uppercase tracking-wider rounded-xl shadow-md cursor-pointer"
          >
            <Link href="/login">Back to Login</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label
              htmlFor="email"
              className="text-neutral-700 font-bold text-xs uppercase tracking-wider"
            >
              Registered Email Address
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="name@elitedentalcentrepk.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={status === "loading"}
              className="h-11 bg-white border border-[#D6D0C4] text-[#111111] placeholder:text-neutral-400 focus:border-[#CA8A04] focus:ring-[#CA8A04]/20 rounded-xl text-sm"
            />
          </div>

          {status === "error" && (
            <div className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl font-medium">
              {message}
            </div>
          )}

          <Button
            type="submit"
            disabled={status === "loading"}
            className="w-full h-11 bg-[#0A0A0A] hover:bg-black text-[#FFD700] border border-[#FFD700]/50 hover:border-[#FFD700] font-bold text-xs uppercase tracking-wider rounded-xl shadow-md active:scale-[0.98] transition-all duration-200 cursor-pointer"
          >
            {status === "loading" ? (
              <div className="flex items-center justify-center gap-2">
                <AutorenewOutlined className="animate-spin" sx={{ fontSize: 16 }} />
                <span>Sending Link...</span>
              </div>
            ) : (
              "Send Reset Link"
            )}
          </Button>

          <div className="pt-2 text-center">
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] text-xs font-semibold text-neutral-600 hover:text-[#8A5E00] transition-colors"
            >
              <ArrowBackOutlined sx={{ fontSize: 14 }} />
              <span>Return to Login</span>
            </Link>
          </div>
        </form>
      )}
    </AuthShell>
  );
}
