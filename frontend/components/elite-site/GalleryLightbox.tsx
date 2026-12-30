"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import type { CasePhoto } from "@/lib/elite-site/data";

interface GalleryLightboxProps {
  images: CasePhoto[];
}

export default function GalleryLightbox({ images }: GalleryLightboxProps) {
  const [selected, setSelected] = useState<CasePhoto | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    if (selected) {
      document.addEventListener("keydown", onKeyDown);
    }
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selected]);

  return (
    <>
      <div className="gallery-grid">
        {images.map((item) => (
          <button
            type="button"
            className="gallery-item"
            key={item.src}
            onClick={() => setSelected(item)}
            aria-label={`View ${item.alt}`}
          >
            <Image
              src={item.src}
              alt={item.alt}
              width={400}
              height={320}
              loading="lazy"
            />
          </button>
        ))}
      </div>

      {selected && (
        <div
          className="gallery-lightbox active"
          role="dialog"
          aria-modal="true"
          aria-label="Expanded dental case"
          onClick={() => setSelected(null)}
        >
          <button
            type="button"
            className="gallery-close"
            aria-label="Close"
            onClick={() => setSelected(null)}
          >
            &times;
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={selected.src}
            alt={selected.alt}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
