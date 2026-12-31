import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ELITE_CLINIC, siteAnchor, siteHref } from "@/lib/elite-site/routes";
import { InstagramIcon, PhoneIcon, WhatsAppIcon } from "./Icons";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-container">
        {/* ABOUT */}
        <div className="footer-column">
          <Image
            src={ELITE_CLINIC.logoPath}
            alt={ELITE_CLINIC.name}
            width={120}
            height={120}
            className="footer-logo"
          />

          <p className="footer-description">
            Elite Dental Centre provides personalized dental care with a focus on
            comfort, quality, and confident smiles.
          </p>

          <div className="footer-social">
            <a
              href={ELITE_CLINIC.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
            >
              <InstagramIcon size={18} />
            </a>

            <a
              href={ELITE_CLINIC.whatsappBase}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp"
            >
              <WhatsAppIcon size={18} />
            </a>

            <a href={ELITE_CLINIC.phoneHref} aria-label="Phone">
              <PhoneIcon size={18} />
            </a>
          </div>

          <a
            className="follow-btn"
            href={ELITE_CLINIC.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <InstagramIcon size={16} />
            Follow Us
          </a>
        </div>

        {/* QUICK LINKS */}
        <div className="footer-column">
          <h3>Quick Links</h3>

          <ul className="footer-links">
            <li>
              <Link href={siteHref()}>Home</Link>
            </li>
            <li>
              <Link href={siteAnchor("about-us")}>About Us</Link>
            </li>
            <li>
              <Link href={siteHref("/treatments")}>Procedures</Link>
            </li>
            <li>
              <Link href={siteHref("/gallery")}>Gallery</Link>
            </li>
            <li>
              <Link href={siteAnchor("reviews")}>Reviews</Link>
            </li>
            <li>
              <Link href="/login">Staff / Doctor Login</Link>
            </li>
          </ul>
        </div>

        {/* CONTACT */}
        <div className="footer-column">
          <h3>Contact Us</h3>

          <div className="contact-item">
            <strong>Islamabad Clinic:</strong>{" "}
            <a
              href={ELITE_CLINIC.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Address: {ELITE_CLINIC.address}
            </a>
          </div>

          <div className="contact-item">
            <a href={ELITE_CLINIC.phoneHref}>
              PHONE: {ELITE_CLINIC.phoneDisplay}
            </a>
          </div>

          <div className="contact-item">
            <a
              href={ELITE_CLINIC.whatsappBase}
              target="_blank"
              rel="noopener noreferrer"
            >
              WHATSAPP: {ELITE_CLINIC.phoneDisplay}
            </a>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        © 2026 <strong>{ELITE_CLINIC.name}</strong>. All Rights Reserved.
      </div>
    </footer>
  );
}
