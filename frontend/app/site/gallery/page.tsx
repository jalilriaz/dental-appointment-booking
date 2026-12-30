import React from "react";
import type { Metadata } from "next";
import GalleryLightbox from "@/components/elite-site/GalleryLightbox";
import { GALLERY_IMAGES } from "@/lib/elite-site/data";
import { ELITE_CLINIC } from "@/lib/elite-site/routes";

export const metadata: Metadata = {
  title: "Dental Smile Gallery in Islamabad | Elite Dental Centre",
  description:
    "View selected dental cases from Elite Dental Centre in Islamabad. Explore our smile gallery and arrange a consultation to discuss your own treatment options.",
};

export default function GalleryPage() {
  return (
    <div className="gallery-page-wrapper">
      <section className="gallery-page">
        <div className="gallery-container">
          <div className="gallery-header">
            <span>ELITE DENTAL CENTRE</span>
            <h1>
              Our Smile <strong>Gallery</strong>
            </h1>
            <p>
              Real Cases. Beautifully Restored Smiles. Explore selected dental
              cases showcasing orthodontics, cosmetic dentistry and restorative
              treatments.
            </p>
          </div>

          <GalleryLightbox images={GALLERY_IMAGES} />
        </div>
      </section>

      <div className="gallery-footer">
        <h2>Ready to Transform Your Smile?</h2>
        <p>Book your consultation with Elite Dental Centre.</p>
        <a href={ELITE_CLINIC.phoneHref} className="gallery-contact">
          Contact Us
        </a>
      </div>
    </div>
  );
}
