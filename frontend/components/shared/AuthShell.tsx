"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowBackOutlined,
  VerifiedUserOutlined,
  LocationOnOutlined,
  AccessTimeOutlined,
  ShieldOutlined,
  Star,
} from "@mui/icons-material";

interface AuthShellProps {
  title: string;
  subtitle: string;
  badgeText?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Shared split-screen authentication shell styled after Elite Dental Centre
 * (Obsidian #0A0A0A, Signature Gold #FFD700, Warm Ivory #FAFAF9).
 */
export default function AuthShell({
  title,
  subtitle,
  badgeText = "Clinical Portal",
  children,
  footer,
}: AuthShellProps) {
  return (
    <div className="min-h-screen bg-[#FAFAF9] flex flex-col md:flex-row">
      {/* Mobile-First Obsidian Header (< md) */}
      <header className="md:hidden bg-[#0A0A0A] text-white px-4 py-3.5 border-b border-[#FFD700]/30 flex items-center justify-between gap-3">
        <Link href="/site" className="flex items-center gap-3 min-w-0">
          <div className="relative size-10 rounded-full overflow-hidden border-2 border-[#FFD700] shrink-0 bg-black">
            <Image
              src="/media/elite_new_logo.jpeg"
              alt="Elite Dental Centre Logo"
              fill
              className="object-cover"
              sizes="40px"
              priority
            />
          </div>
          <div className="min-w-0">
            <span className="font-[family-name:var(--font-cinzel)] text-sm font-bold tracking-wider text-white block truncate">
              ELITE <span className="text-[#FFD700]">DENTAL</span>
            </span>
            <span className="text-[10px] uppercase tracking-[0.18em] text-[#FFD700]/80 block truncate">
              Islamabad • G-8 Markaz
            </span>
          </div>
        </Link>
        <Link
          href="/site"
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl border border-[#FFD700]/30 bg-white/5 text-xs font-semibold text-[#FFD700] hover:bg-[#FFD700] hover:text-black transition-colors shrink-0"
        >
          <ArrowBackOutlined sx={{ fontSize: 15 }} />
          <span>Site</span>
        </Link>
      </header>

      {/* Desktop Left Showcase (md+) */}
      <aside className="hidden md:flex md:w-1/2 lg:w-5/12 bg-gradient-to-br from-[#000000] via-[#0A0A0A] to-[#141414] text-white p-8 lg:p-10 xl:p-12 flex-col justify-between relative overflow-hidden border-r border-[#FFD700]/20">
        <div className="absolute -top-28 -left-28 size-96 bg-[#FFD700]/[0.07] rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-28 -right-28 size-96 bg-[#CA8A04]/[0.08] rounded-full blur-3xl pointer-events-none" />

        {/* Top: Back Link & Brand Identity */}
        <div className="relative z-10 space-y-6">
          <Link
            href="/site"
            className="inline-flex items-center gap-2.5 text-neutral-400 hover:text-[#FFD700] transition-colors text-xs font-semibold uppercase tracking-wider group"
          >
            <span className="size-8 rounded-full bg-white/5 border border-[#FFD700]/30 flex items-center justify-center group-hover:bg-[#FFD700] group-hover:text-black transition-colors text-[#FFD700]">
              <ArrowBackOutlined sx={{ fontSize: 16 }} />
            </span>
            <span>Back to Clinic Site</span>
          </Link>

          <div className="flex items-center gap-4">
            <div className="relative size-14 rounded-full overflow-hidden border-2 border-[#FFD700] shadow-lg shadow-[#FFD700]/10 shrink-0 bg-black">
              <Image
                src="/media/elite_new_logo.jpeg"
                alt="Elite Dental Centre Logo"
                fill
                className="object-cover"
                sizes="56px"
                priority
              />
            </div>
            <div>
              <span className="font-[family-name:var(--font-cinzel)] text-xl font-bold text-white tracking-wider block">
                ELITE <span className="text-[#FFD700]">DENTAL</span>
              </span>
              <span className="text-[10px] tracking-[0.2em] uppercase font-semibold text-[#FFD700]/80 block mt-0.5">
                Centre of Aesthetic &amp; Implant Dentistry
              </span>
            </div>
          </div>
        </div>

        {/* Center: Lead Surgeon & Clinic Highlights */}
        <div className="relative z-10 my-6 space-y-4">
          <div className="rounded-2xl bg-white/[0.04] border border-[#FFD700]/25 p-5 backdrop-blur-md shadow-2xl">
            <div className="flex items-center gap-4">
              <div className="relative size-20 rounded-xl overflow-hidden border-2 border-[#FFD700]/60 shadow-lg shrink-0">
                <Image
                  src="/media/dr_photo.jpeg"
                  alt="Dr. Shehryar Akhtar - Lead Dental Surgeon"
                  fill
                  className="object-cover object-top"
                  sizes="80px"
                  priority
                />
              </div>
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFD700]/15 text-[#FFD700] border border-[#FFD700]/30 text-[10px] font-bold uppercase tracking-wider">
                  <VerifiedUserOutlined sx={{ fontSize: 12 }} />
                  Lead Surgeon
                </div>
                <h3 className="font-[family-name:var(--font-cinzel)] text-base font-bold text-white tracking-wide">
                  Dr. Shehryar Akhtar
                </h3>
                <p className="text-xs text-neutral-400">BDS, RDS • Implantologist</p>
                <div className="flex items-center gap-0.5 text-[#FFD700] pt-0.5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} sx={{ fontSize: 13 }} />
                  ))}
                  <span className="text-[11px] font-semibold text-neutral-300 ml-1.5">
                    4.9 (840+ Reviews)
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[#FFD700] font-semibold">
                <LocationOnOutlined sx={{ fontSize: 15 }} />
                <span>Location</span>
              </div>
              <p className="text-neutral-300 leading-relaxed">
                Doctors Plaza, G-8 Markaz, Islamabad
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[#FFD700] font-semibold">
                <AccessTimeOutlined sx={{ fontSize: 15 }} />
                <span>Clinic Hours</span>
              </div>
              <p className="text-neutral-300 leading-relaxed">
                Mon – Sat: 12:00 PM – 8:00 PM
              </p>
            </div>
          </div>
        </div>

        {/* Bottom: Security Notice */}
        <div className="relative z-10 flex items-center justify-between text-[11px] text-neutral-400 border-t border-white/10 pt-4">
          <span className="inline-flex items-center gap-1.5">
            <ShieldOutlined sx={{ fontSize: 14, color: "#FFD700" }} />
            Encrypted Role-Based Access
          </span>
          <span className="text-[#FFD700]/80 font-medium">Elite Dental PK</span>
        </div>
      </aside>

      {/* Right Form Panel */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8 lg:p-12">
        <div className="w-full max-w-md space-y-6">
          <div className="bg-white border border-[#EADBC1] rounded-2xl shadow-xl shadow-black/[0.04] p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FFFDF2] border border-[#EADBC1] text-[#8A5E00] text-[11px] font-bold uppercase tracking-wider">
                {badgeText}
              </span>
              <h1 className="font-[family-name:var(--font-cinzel)] text-2xl sm:text-3xl font-bold text-[#111111] tracking-tight">
                {title}
              </h1>
              <p className="text-sm text-neutral-600">{subtitle}</p>
            </div>

            {children}
          </div>

          {footer && <div className="text-center text-xs text-neutral-500">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
