"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { CloseOutlined } from "@mui/icons-material";
import Header from "@/components/admin/Header";

export interface PortalNavItem {
  label: string;
  href: string;
  icon: React.ElementType;
}

export interface PortalNavSection {
  title: string;
  items: PortalNavItem[];
}

interface PortalShellProps {
  navSections: PortalNavSection[];
  portalLabel: string;
  headerLabel: string;
  homeHref: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

/**
 * Unified mobile-first portal shell for Receptionist (/staff), Doctor (/doctor),
 * and Admin (/admin) with Elite Dental Obsidian (#0A0A0A) & Gold (#FFD700) sidebar.
 */
export default function PortalShell({
  navSections,
  portalLabel,
  headerLabel,
  homeHref,
  maxWidthClass = "max-w-[1600px] mx-auto",
  children,
}: PortalShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSidebarOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen]);

  function isActive(href: string): boolean {
    if (href === homeHref) return pathname === homeHref;
    return pathname.startsWith(href);
  }

  return (
    <div className="min-h-screen bg-[#FAFAF9] text-[#111111] overflow-x-clip">
      {/* Mobile Drawer Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Obsidian & Gold Sidebar */}
      <aside
        className={`fixed top-0 left-0 z-50 h-full w-64 bg-[#0A0A0A] border-r border-[#262626] flex flex-col text-neutral-200 transition-transform duration-300 shadow-2xl lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-[#FFD700]/20 shrink-0">
          <Link
            href={homeHref}
            onClick={() => setSidebarOpen(false)}
            className="flex items-center gap-3 group min-w-0"
          >
            <div className="relative size-10 rounded-full overflow-hidden border-2 border-[#FFD700] bg-black shrink-0 shadow-md shadow-[#FFD700]/10 group-hover:scale-105 transition-transform duration-300">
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
              <span className="font-[family-name:var(--font-cinzel)] text-sm font-bold text-white tracking-wider block leading-none truncate">
                ELITE <span className="text-[#FFD700]">DENTAL</span>
              </span>
              <p className="text-[10px] text-[#FFD700]/85 font-semibold tracking-widest uppercase mt-1 truncate">
                {portalLabel}
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center text-neutral-400 hover:text-[#FFD700] hover:bg-white/5 rounded-xl transition-colors cursor-pointer"
          >
            <CloseOutlined sx={{ fontSize: 20 }} />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          {navSections.map((section) => (
            <div key={section.title} className="space-y-1">
              <p className="px-3 pb-1 text-[10px] uppercase tracking-[0.16em] text-neutral-500 font-bold">
                {section.title}
              </p>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const active = isActive(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className={`flex items-center gap-3 px-3 min-h-[44px] py-2.5 rounded-xl text-xs transition-all duration-200 cursor-pointer ${
                        active
                          ? "bg-[#1A1A1A] text-[#FFD700] border border-[#FFD700]/40 shadow-sm font-bold"
                          : "text-neutral-300 hover:bg-white/[0.05] hover:text-white font-medium border border-transparent"
                      }`}
                    >
                      <Icon
                        sx={{
                          fontSize: 19,
                          color: active ? "#FFD700" : "#9CA3AF",
                        }}
                      />
                      <span className="truncate">{item.label}</span>
                      {active && (
                        <span className="ml-auto size-1.5 rounded-full bg-[#FFD700] shrink-0" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="lg:pl-64 flex flex-col min-h-screen min-w-0">
        <Header onMenuClick={() => setSidebarOpen(true)} label={headerLabel} />
        <main className={`flex-1 p-3 sm:p-6 lg:p-8 w-full min-w-0 ${maxWidthClass}`}>
          {children}
        </main>
      </div>
    </div>
  );
}
