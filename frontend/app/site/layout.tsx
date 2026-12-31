import React from "react";
import type { Metadata } from "next";
import { Cinzel, Cormorant_Garamond, Poppins } from "next/font/google";
import SiteHeader from "@/components/elite-site/SiteHeader";
import SiteFooter from "@/components/elite-site/SiteFooter";
import SiteNoticeBanner from "@/components/elite-site/SiteNoticeBanner";
import WhatsAppFloat from "@/components/elite-site/WhatsAppFloat";
import "./elite-site.css";

const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-cinzel",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Elite Dental Centre | Dental Clinic in Islamabad",
  description:
    "Elite Dental Centre provides personalized dental care in G-8 Markaz, Islamabad with a focus on comfort, quality, and confident smiles.",
};

export default function EliteSiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`elite-site-root ${cinzel.variable} ${cormorant.variable} ${poppins.variable}`}
    >
      <SiteNoticeBanner />
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
      <WhatsAppFloat />
    </div>
  );
}
