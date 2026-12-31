import React from "react";
import { ELITE_CLINIC } from "@/lib/elite-site/routes";

export default function LocationHoursSection() {
  return (
    <section className="elite-location-section" id="location">
      <div className="elite-location-container">
        <div className="elite-location-grid">
          <div className="elite-location-info">
            <span className="elite-location-eyebrow">VISIT OUR CLINIC</span>
            <h2>Conveniently Located in G-8 Markaz, Islamabad</h2>
            <p className="elite-location-lead">
              {ELITE_CLINIC.shortAddress}
            </p>

            <div className="elite-hours-card">
              <h3>Working Hours</h3>
              <div className="elite-hours-row">
                <span>Monday – Saturday</span>
                <strong>12:00 PM – 8:00 PM</strong>
              </div>
              <div className="elite-hours-row elite-hours-closed">
                <span>Sunday</span>
                <strong>Closed</strong>
              </div>
            </div>

            <div className="elite-location-actions">
              <a
                href={ELITE_CLINIC.mapsDirectionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="elite-map-btn"
              >
                Navigate on Google Maps →
              </a>
            </div>
          </div>

          <div className="elite-map-frame">
            <iframe
              title="Elite Dental & Aesthetic Centre Islamabad Location Map"
              src={ELITE_CLINIC.mapsEmbedUrl}
              width="100%"
              height="100%"
              style={{ border: 0 }}
              allowFullScreen={false}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
