import React from "react";
import Image from "next/image";
import Link from "next/link";
import { SMILE_CASES } from "@/lib/elite-site/data";
import { siteHref } from "@/lib/elite-site/routes";

export default function CasesSection() {
  return (
    <section className="smile-transformations" id="smile-gallery">
      <div className="smile-container">
        <div className="smile-gallery-heading">
          <span className="smile-eyebrow">OUR PATIENT RESULTS</span>
          <h2>Smile Transformations</h2>
        </div>

        <div className="smile-gallery">
          <div className="smile-gallery-track">
            {SMILE_CASES.map((item) => (
              <div className="smile-case" key={item.src}>
                <Image
                  src={item.src}
                  alt={item.alt}
                  width={420}
                  height={380}
                  loading="lazy"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="smile-gallery-content">
          <h2>Real Cases. Beautifully Restored Smiles.</h2>
          <p>
            Explore selected dental cases showcasing orthodontic treatment,
            cosmetic dentistry, restorative procedures and comprehensive smile
            rehabilitation.
          </p>
          <Link href={siteHref("/gallery")} className="smile-gallery-button">
            Explore Our Smile Gallery
            <span>→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
