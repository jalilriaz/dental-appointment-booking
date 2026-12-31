"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { fetchApi } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AuthShell from "@/components/shared/AuthShell";
import { clinicInfo } from "@/app/constants/mockData";
import {
  VisibilityOutlined,
  VisibilityOffOutlined,
  WhatsApp,
} from "@mui/icons-material";

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  // Only same-site paths: an absolute or protocol-relative URL would send the user elsewhere after sign-in.
  const rawCallbackUrl = searchParams.get("callbackUrl");
  const callbackUrl = rawCallbackUrl && /^\/(?![\/\\])[^\t\r\n]*$/.test(rawCallbackUrl) ? rawCallbackUrl : null;

  // Prevent browser back button from showing cached authenticated pages after logout
  useEffect(() => {
    window.history.replaceState(null, "", window.location.href);
    const handlePopState = () => {
      window.history.pushState(null, "", window.location.href);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetchApi("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
        headers: { "Content-Type": "application/json" },
      });

      const data = await res.json();

      if (res.ok && data.success) {
        if (data.user?.mustChangePassword) {
          router.push("/change-password");
        } else if (callbackUrl) {
          router.push(callbackUrl);
        } else if (data.user.role === "ADMIN") {
          router.push("/admin");
        } else if (data.user.role === "STAFF") {
          router.push("/staff");
        } else if (data.user.role === "DOCTOR") {
          router.push("/doctor");
        } else {
          setError("Patient web portal has moved to WhatsApp. Please message us on WhatsApp to manage your visits.");
          setLoading(false);
          return;
        }
        router.refresh();
      } else {
        setError(data.error || "Invalid email or password");
        setLoading(false);
      }
    } catch {
      setError("Something went wrong. Please check your connection.");
      setLoading(false);
    }
  }

  return (
    <AuthShell
      badgeText="Staff & Clinical Access"
      title="Portal Sign In"
      subtitle="Sign in with your reception, doctor, or administrator credentials."
    >
      {/* Patient Notice Banner */}
      <div className="p-4 rounded-xl bg-[#FFFDF2] border border-[#EADBC1] text-center space-y-2">
        <p className="text-[11px] font-bold text-[#8A5E00] uppercase tracking-wider">
          Are you a patient?
        </p>
        <p className="text-xs text-neutral-700 leading-relaxed">
          Book, reschedule, or manage your visits directly with our team on WhatsApp.
        </p>
        <a
          href={`https://wa.me/${clinicInfo.whatsapp}?text=${encodeURIComponent(
            "Hi, I am a patient and would like to manage my appointments"
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-full bg-[#0A0A0A] hover:bg-black text-[#FFD700] border border-[#FFD700]/50 text-xs font-bold shadow-xs active:scale-95 transition-all cursor-pointer"
        >
          <WhatsApp sx={{ fontSize: 15 }} />
          <span>Chat on WhatsApp</span>
        </a>
      </div>

      {/* Login Form */}
      <form onSubmit={handleLogin} className="space-y-4">
        <div className="space-y-1.5">
          <Label
            htmlFor="email"
            className="text-neutral-700 font-bold text-xs uppercase tracking-wider"
          >
            Email
          </Label>
          <Input
            id="email"
            type="email"
            placeholder="name@elitedentalcentrepk.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="h-11 bg-white border border-[#D6D0C4] text-[#111111] placeholder:text-neutral-400 focus:border-[#CA8A04] focus:ring-[#CA8A04]/20 rounded-xl text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label
              htmlFor="password"
              className="text-neutral-700 font-bold text-xs uppercase tracking-wider"
            >
              Password
            </Label>
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-[#8A5E00] hover:text-[#111111] transition-colors"
            >
              Forgot Password?
            </Link>
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="h-11 pr-11 bg-white border border-[#D6D0C4] text-[#111111] placeholder:text-neutral-400 focus:border-[#CA8A04] focus:ring-[#CA8A04]/20 rounded-xl text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-400 hover:text-[#111111] cursor-pointer"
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

        {error && (
          <div className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl font-medium">
            {error}
          </div>
        )}

        <Button
          type="submit"
          className="w-full h-11 bg-[#0A0A0A] hover:bg-black text-[#FFD700] border border-[#FFD700]/50 hover:border-[#FFD700] font-bold text-xs uppercase tracking-wider rounded-xl shadow-md active:scale-[0.98] transition-all duration-200 cursor-pointer"
          disabled={loading}
        >
          {loading ? (
            <div className="flex items-center justify-center gap-2">
              <div className="size-4 rounded-full border-2 border-[#FFD700]/30 border-t-[#FFD700] animate-spin shrink-0" />
              <span>Signing In...</span>
            </div>
          ) : (
            "Sign In to Portal"
          )}
        </Button>
      </form>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAFAF9] flex items-center justify-center">
          <div className="size-8 rounded-full border-3 border-[#FFD700]/30 border-t-[#111111] animate-spin shrink-0" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
