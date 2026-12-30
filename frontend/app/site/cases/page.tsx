import React from "react";
import type { Metadata } from "next";
import CasesSection from "@/components/elite-site/CasesSection";

export const metadata: Metadata = {
  title: "Smile Transformations | Clinical Cases | Elite Dental Centre",
  description:
    "Real cases and beautifully restored smiles from Elite Dental Centre in Islamabad.",
};

export default function CasesPage() {
  return <CasesSection />;
}
