import React from "react";
import type { Metadata } from "next";
import HeroConsultation from "@/components/elite-site/HeroConsultation";
import AboutSection from "@/components/elite-site/AboutSection";
import ServicesSection from "@/components/elite-site/ServicesSection";
import CasesSection from "@/components/elite-site/CasesSection";
import WhyChooseUsSection from "@/components/elite-site/WhyChooseUsSection";
import ReviewsCarousel from "@/components/elite-site/ReviewsCarousel";
import LocationHoursSection from "@/components/elite-site/LocationHoursSection";

export const metadata: Metadata = {
  title: "Elite Dental Centre | Dental Clinic in Islamabad",
  description:
    "Dental care in G-8 Markaz, Islamabad: cosmetic dentistry, braces, implants and family dental care. Contact Elite Dental Centre to arrange a consultation.",
};

export default function EliteSiteHomePage() {
  return (
    <>
      <HeroConsultation />
      <AboutSection />
      <ServicesSection />
      <CasesSection />
      <WhyChooseUsSection />
      <ReviewsCarousel />
      <LocationHoursSection />
    </>
  );
}
