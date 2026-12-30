import React from "react";
import Link from "next/link";
import { SERVICES_LIST } from "@/lib/elite-site/data";
import { siteHref } from "@/lib/elite-site/routes";

export default function ServicesSection() {
  return (
    <section className="dental-services" id="elite-dental-services">
      <div className="dental-services-container">
        <div className="services-heading">
          <span>OUR EXPERTISE</span>
          <h2>
            Our Dental <strong>Services</strong>
          </h2>
          <p className="services-explore-link">
            <Link href={siteHref("/treatments")}>
              Explore all dental treatments →
            </Link>
          </p>
          <p>
            Comprehensive dental care designed to restore, protect and enhance
            your smile.
          </p>
        </div>

        <div className="services-grid">
          {SERVICES_LIST.map((service) => (
            <div className="service-card" key={service.slug}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={service.image}
                alt={service.alt}
                loading="lazy"
                style={
                  service.contain
                    ? { objectFit: "contain", background: "#141414" }
                    : undefined
                }
              />
              <h3>
                <Link href={siteHref("/treatments", { service: service.slug })}>
                  {service.title}
                </Link>
              </h3>
              <p>{service.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
