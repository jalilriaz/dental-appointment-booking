import React from "react";
import type { Metadata } from "next";
import ReviewsCarousel from "@/components/elite-site/ReviewsCarousel";

export const metadata: Metadata = {
  title: "Patient Reviews | Elite Dental Centre",
  description:
    "Discover what patients have shared about their experience at Elite Dental Centre in Islamabad.",
};

export default function ReviewsPage() {
  return <ReviewsCarousel hiddenMessage="Patient reviews are not being shown at the moment." />;
}
