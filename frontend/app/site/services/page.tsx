import React from "react";
import type { Metadata } from "next";
import ServicesSection from "@/components/elite-site/ServicesSection";

export const metadata: Metadata = {
  title: "Our Dental Services | Elite Dental Centre",
  description:
    "Comprehensive dental care designed to restore, protect and enhance your smile at Elite Dental Centre, Islamabad.",
};

export default function ServicesPage() {
  return <ServicesSection />;
}
