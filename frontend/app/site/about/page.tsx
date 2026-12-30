import React from "react";
import type { Metadata } from "next";
import AboutSection from "@/components/elite-site/AboutSection";

export const metadata: Metadata = {
  title: "About Us | Dr. Shehryar Akhtar | Elite Dental Centre",
  description:
    "Meet Dr. Shehryar Akhtar, Dental Surgeon & Orthodontist, CEO of Elite Dental Centre in G-8 Markaz, Islamabad.",
};

export default function AboutPage() {
  return <AboutSection />;
}
