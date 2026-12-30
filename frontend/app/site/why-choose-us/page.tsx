import React from "react";
import type { Metadata } from "next";
import WhyChooseUsSection from "@/components/elite-site/WhyChooseUsSection";

export const metadata: Metadata = {
  title: "Why Choose Us | International Patients | Elite Dental Centre",
  description:
    "Patient-focused dental care for local and international patients at Elite Dental Centre in G-8 Markaz, Islamabad.",
};

export default function WhyChooseUsPage() {
  return <WhyChooseUsSection />;
}
