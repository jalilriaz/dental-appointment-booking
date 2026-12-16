"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  KeyboardArrowDownOutlined,
  CheckCircleOutlineOutlined,
  LockResetOutlined,
  LogoutOutlined,
  VerifiedUserOutlined,
} from "@mui/icons-material";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface UserProfileMenuProps {
  profileRef: React.RefObject<HTMLDivElement | null>;
  profileOpen: boolean;
  setProfileOpen: (open: boolean) => void;
  isStaffMode: boolean;
  staffName: string;
  staffRoleLabel: string;
  staffSubtitle: string;
  adminName: string;
  adminRole: string;
  adminImage: string | null;
  roleBadgeLabel: string;
  accessBadgeLabel: string;
  loggingOut: boolean;
  onLogout: () => void;
}

export default function UserProfileMenu({
  profileRef,
  profileOpen,
  setProfileOpen,
  isStaffMode,
  staffName,
  staffRoleLabel,
  staffSubtitle,
  adminName,
  adminRole,
  adminImage,
  roleBadgeLabel,
  accessBadgeLabel,
  loggingOut,
  onLogout,
}: UserProfileMenuProps) {
  const [avatarError, setAvatarError] = useState(false);

  return (
    <div className="relative" ref={profileRef}>
      <button
        type="button"
        onClick={() => setProfileOpen(!profileOpen)}
        aria-expanded={profileOpen}
        aria-haspopup="menu"
        className="flex items-center gap-2 p-1 sm:px-2 sm:py-1 rounded-xl hover:bg-slate-100/80 border border-transparent hover:border-slate-200/80 transition-all cursor-pointer max-w-[196px]"
      >
        {isStaffMode ? (
          <>
            <div className="size-8 rounded-xl bg-teal-600 text-white font-black text-xs flex items-center justify-center ring-1 ring-teal-500/30 shrink-0">
              {getInitials(staffName)}
            </div>
            <div className="hidden sm:flex flex-col text-left min-w-0 max-w-[124px]">
              <span className="text-xs font-black text-slate-900 leading-none truncate">
                {staffName}
              </span>
              <span className="text-[10px] text-teal-700 font-bold uppercase tracking-wider leading-tight mt-0.5 truncate">
                {staffRoleLabel}
              </span>
            </div>
          </>
        ) : (
          <>
            {adminImage && !avatarError ? (
              <div className="relative size-8 rounded-xl overflow-hidden ring-1 ring-teal-500/30 bg-teal-600 shrink-0">
                <Image
                  src={adminImage}
                  alt={adminName}
                  fill
                  onError={() => setAvatarError(true)}
                  className="object-cover object-top"
                  sizes="32px"
                />
              </div>
            ) : (
              <div className="size-8 rounded-xl bg-teal-600 text-white font-bold text-xs flex items-center justify-center shrink-0 ring-1 ring-teal-500/30">
                {getInitials(adminName)}
              </div>
            )}
            <div className="hidden sm:flex flex-col text-left min-w-0 max-w-[124px]">
              <span className="text-xs font-black text-slate-900 leading-none truncate">
                {adminName}
              </span>
              <span className="text-[10px] text-teal-700 font-bold uppercase tracking-wider leading-tight mt-0.5 truncate">
                {roleBadgeLabel}
              </span>
            </div>
          </>
        )}
        <KeyboardArrowDownOutlined sx={{ fontSize: 16 }} className="text-slate-400 hidden sm:block shrink-0" />
      </button>

      {profileOpen &&
        (isStaffMode ? (
          <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white border border-slate-200 shadow-xl p-3 z-50 space-y-2 animate-in fade-in slide-in-from-top-2 duration-150">
            <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-200/80 flex items-center gap-2.5">
              <div className="size-9 rounded-lg bg-teal-600 text-white font-black text-xs flex items-center justify-center shrink-0 border border-teal-500/40">
                {getInitials(staffName)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <span className="text-xs font-extrabold text-slate-900 truncate block">
                    {staffName}
                  </span>
                  <VerifiedUserOutlined sx={{ fontSize: 12, color: "#0d9488" }} />
                </div>
                <span className="text-[11px] text-slate-500 font-medium block truncate">
                  {staffSubtitle}
                </span>
                <span className="text-[10px] text-teal-700 font-bold block truncate mt-0.5">
                  On Duty · G-8 Markaz
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              disabled={loggingOut}
              className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 bg-rose-50/50 hover:bg-rose-50 hover:text-rose-700 border border-rose-200/70 transition-colors cursor-pointer w-full disabled:opacity-60"
            >
              <LogoutOutlined sx={{ fontSize: 16 }} />
              <span>{loggingOut ? "Signing Out..." : "Sign Out Session"}</span>
            </button>
          </div>
        ) : (
          <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white border border-slate-200 shadow-xl py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
            <div className="px-4 py-3 border-b border-slate-100">
              <p className="text-xs font-black text-slate-900">{adminName}</p>
              <p className="text-[11px] text-slate-500">{adminRole}</p>
              <div className="inline-flex items-center gap-1.5 mt-2 px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-[10px] font-bold text-teal-700">
                <CheckCircleOutlineOutlined sx={{ fontSize: 12 }} />
                <span>{accessBadgeLabel}</span>
              </div>
            </div>

            <div className="py-1">
              <Link
                href="/change-password"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-teal-700 transition-colors"
              >
                <LockResetOutlined sx={{ fontSize: 16 }} />
                <span>Change password</span>
              </Link>
            </div>

            <div className="border-t border-slate-100 pt-1 mt-1">
              <button
                type="button"
                onClick={onLogout}
                disabled={loggingOut}
                className="flex items-center gap-2.5 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors w-full text-left cursor-pointer disabled:opacity-60"
              >
                <LogoutOutlined sx={{ fontSize: 16 }} />
                <span>{loggingOut ? "Signing out..." : "Sign out session"}</span>
              </button>
            </div>
          </div>
        ))}
    </div>
  );
}
