"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ELITE_CLINIC, siteAnchor, siteHref } from "@/lib/elite-site/routes";
import {
  ArrowRightIcon,
  BarsIcon,
  CloseIcon,
  GlobeIcon,
  HomeIcon,
  ImagesIcon,
  PortalIcon,
  StarIcon,
  ToothIcon,
  UserIcon,
} from "./Icons";

const MENU_ITEMS = [
  {
    label: "Overseas Patients",
    href: siteHref("/treatments", { service: "overseas-patients" }),
    icon: GlobeIcon,
  },
  {
    label: "Home",
    href: siteHref(),
    icon: HomeIcon,
  },
  {
    label: "About Us",
    href: siteAnchor("about-us"),
    icon: UserIcon,
  },
  {
    label: "Procedures",
    href: siteHref("/treatments"),
    icon: ToothIcon,
  },
  {
    label: "Clinical cases",
    href: siteAnchor("smile-gallery"),
    icon: ImagesIcon,
  },
  {
    label: "Reviews",
    href: siteAnchor("reviews"),
    icon: StarIcon,
  },
  {
    label: "Portal",
    href: "/login",
    icon: PortalIcon,
  },
];

export default function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <header className="elite-header" id="header">
        <div className="header-logo">
          <Link href={siteHref()} aria-label={ELITE_CLINIC.name}>
            <Image
              src={ELITE_CLINIC.logoPath}
              alt="Elite dental Logo"
              width={75}
              height={75}
              priority
            />
          </Link>
        </div>

        <div className="header-icons">
          <button
            type="button"
            className="menu-icon-btn"
            onClick={() => setMenuOpen(true)}
            aria-label="Open Menu"
            aria-expanded={menuOpen}
          >
            <BarsIcon size={24} />
          </button>
        </div>
      </header>

      <div id="menu" className={`elite-menu ${menuOpen ? "open" : ""}`} aria-hidden={!menuOpen}>
        <div className="menu-top">
          <div className="menu-logo">
            <Link href={siteHref()} onClick={() => setMenuOpen(false)}>
              <Image
                src={ELITE_CLINIC.logoPath}
                alt="Elite dental logo"
                width={180}
                height={180}
              />
            </Link>
          </div>

          <button
            type="button"
            className="menu-close"
            onClick={() => setMenuOpen(false)}
            aria-label="Close Menu"
          >
            <CloseIcon size={20} />
          </button>
        </div>

        <div className="menu-content">
          <div className="menu-section">
            <h3>Menu</h3>
            {MENU_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div className="menu-item" key={item.label}>
                  <Link href={item.href} onClick={() => setMenuOpen(false)}>
                    <span>
                      <Icon className="menu-left-icon" size={18} />
                      {item.label}
                    </span>
                    <ArrowRightIcon className="arrow" size={16} />
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
