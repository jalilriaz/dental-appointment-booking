import React from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import ActionButtons from "@/components/elite-site/ActionButtons";
import FaqAccordion from "@/components/elite-site/FaqAccordion";
import {
  TREATMENT_CASE_PHOTOS,
  TREATMENT_PAGES,
} from "@/lib/elite-site/data";
import { ELITE_CLINIC, siteHref } from "@/lib/elite-site/routes";

interface TreatmentsPageProps {
  searchParams: Promise<{ service?: string }>;
}

export async function generateMetadata({
  searchParams,
}: TreatmentsPageProps): Promise<Metadata> {
  const { service } = await searchParams;
  const key = typeof service === "string" ? service : "";
  const detail = key ? TREATMENT_PAGES[key] : undefined;

  const title = detail
    ? `${detail.name}${key === "overseas-patients" ? " | Dental Care in Islamabad" : " in Islamabad"} | Elite Dental Centre`
    : key
      ? "Page not found | Elite Dental Centre"
      : "Dental Treatments in Islamabad | Elite Dental Centre";

  const description = detail
    ? detail.intro
    : "Explore dental treatments at Elite Dental Centre, G-8 Markaz, Islamabad. Contact the clinic to discuss appointments and care for local and overseas patients.";

  return { title, description };
}

export default async function TreatmentsPage({
  searchParams,
}: TreatmentsPageProps) {
  const { service } = await searchParams;
  const key = typeof service === "string" ? service : "";
  const p = key ? TREATMENT_PAGES[key] : undefined;
  const isNotFound = key !== "" && !p;
  const selectedPhotos = key ? TREATMENT_CASE_PHOTOS[key] ?? [] : [];

  const title = p
    ? `${p.name}${key === "overseas-patients" ? " | Dental Care in Islamabad" : " in Islamabad"}`
    : isNotFound
      ? "Page not found"
      : "Dental Treatments in Islamabad";

  const description = p
    ? p.intro
    : "Explore dental treatments at Elite Dental Centre, G-8 Markaz, Islamabad. Contact the clinic to discuss appointments and care for local and overseas patients.";

  const otherTreatments = Object.values(TREATMENT_PAGES).filter(
    (item) => item.slug !== key
  );

  return (
    <div className="treatments-page">
      <div className="t-wrap">
        <div className="t-crumb">
          <Link href={siteHref()}>Home</Link> /{" "}
          <Link href={siteHref("/treatments")}>Dental care</Link>
          {p ? ` / ${p.name}` : ""}
        </div>

        <section className="t-hero">
          <span className="t-eyebrow">Personalised dental care · Islamabad</span>
          <h1>{title}</h1>
          <p className="t-lead">{description}</p>
          <ActionButtons
            whatsappLabel={
              key === "overseas-patients"
                ? "WhatsApp us your travel dates"
                : "Book on WhatsApp"
            }
            whatsappText={
              key === "overseas-patients"
                ? "Hello Elite Dental Centre, I am visiting Islamabad. My planned travel dates are: "
                : undefined
            }
          />
        </section>

        {key === "orthodontics" && (
          <figure className="t-hero-photo">
            <Image
              src="/media/orthodontics-service.webp"
              alt="Orthodontic braces and dental alignment consultation at Elite Dental Centre"
              width={1120}
              height={440}
              priority
            />
            <figcaption>
              Orthodontic alignment and bite consultations in G-8 Markaz,
              Islamabad.
            </figcaption>
          </figure>
        )}

        {p && (
          <section className="t-section t-columns">
            <div>
              <h2>
                {key === "overseas-patients"
                  ? "Plan your visit with clarity"
                  : "Start with an individual assessment"}
              </h2>
              <p className="t-muted">{p.detail}</p>
              <p className="t-note">
                Treatment suitability, timing and costs are confirmed after
                assessment. Your plan should include options, risks,
                alternatives and ongoing care.
              </p>
            </div>
            <div>
              <h2>
                {key === "overseas-patients"
                  ? "Before you travel"
                  : "What you can discuss"}
              </h2>
              <ul>
                {p.options.map((option) => (
                  <li key={option}>{option}</li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {selectedPhotos.length > 0 && p && (
          <section className="t-section" aria-label="Selected clinical cases">
            <span className="t-eyebrow">From our clinical gallery</span>
            <h2 style={{ marginTop: 16 }}>Selected {p.name} cases</h2>
            <div className="t-case-grid">
              {selectedPhotos.map((photo) => (
                <figure className="t-case-photo" key={photo.src}>
                  <Image
                    src={photo.src}
                    alt={photo.alt}
                    width={540}
                    height={540}
                    loading="lazy"
                  />
                  <figcaption>{photo.alt}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        {p && (
          <section className="t-section">
            <h2>Your next steps</h2>
            <div className="t-grid">
              <article className="t-card">
                <span className="t-number">01 / GET IN TOUCH</span>
                <h3>Tell us your concerns</h3>
                <p>
                  Contact the clinic to ask about appointments. Overseas
                  patients can include their planned travel dates.
                </p>
              </article>
              <article className="t-card">
                <span className="t-number">02 / CONSULTATION</span>
                <h3>Understand your options</h3>
                <p>
                  An examination and any necessary records help your dentist
                  explain appropriate choices.
                </p>
              </article>
              <article className="t-card">
                <span className="t-number">03 / PLAN YOUR CARE</span>
                <h3>Make an informed decision</h3>
                <p>
                  Discuss proposed stages, costs, follow-up and maintenance
                  before agreeing to treatment.
                </p>
              </article>
            </div>
          </section>
        )}

        {p && (
          <FaqAccordion
            heading="Questions before your visit"
            items={[
              { question: p.question, answer: p.answer, defaultOpen: true },
              {
                question: "How do I arrange an appointment?",
                answer:
                  "Call or WhatsApp +92 303 5080011. The clinic will confirm availability and appointment details directly.",
              },
              {
                question: "How much will treatment cost?",
                answer:
                  "Fees depend on your assessment and the treatment agreed. Ask for a written estimate covering the planned stages and follow-up.",
              },
            ]}
          />
        )}

        <section className="t-section">
          <h2>{p ? "Explore more dental care" : "Explore our treatments"}</h2>
          <div className="t-grid">
            {otherTreatments.map((item) => (
              <article className="t-card" key={item.slug}>
                <h3>{item.name}</h3>
                <p>{item.intro}</p>
                <Link href={siteHref("/treatments", { service: item.slug })}>
                  Learn more →
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section className="t-contact" id="appointment">
          <span className="t-eyebrow">Visit {ELITE_CLINIC.name}</span>
          <h2 style={{ marginTop: 16 }}>Let&apos;s plan your dental visit.</h2>
          <p>{ELITE_CLINIC.shortAddress}</p>
          <p>
            Local and overseas enquiries:{" "}
            <a href={ELITE_CLINIC.phoneHref}>{ELITE_CLINIC.phoneDisplay}</a>
          </p>
          <div className="t-actions">
            <a
              className="t-btn t-primary"
              href={ELITE_CLINIC.whatsappBase}
              target="_blank"
              rel="noopener noreferrer"
            >
              Request an appointment
            </a>
            <a
              className="t-btn"
              href={ELITE_CLINIC.googleSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Find our clinic
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
