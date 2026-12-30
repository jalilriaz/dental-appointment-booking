"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HERO_WORDS } from "@/lib/elite-site/data";
import { ELITE_CLINIC, siteHref } from "@/lib/elite-site/routes";
import { PhoneIcon, StarIcon, ToothIcon, WhatsAppIcon } from "./Icons";

export default function HeroConsultation() {
  const [displayedWord, setDisplayedWord] = useState<string>("");
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let wordIndex = 0;
    let charIndex = 0;
    let deleting = false;
    let timerId: ReturnType<typeof setTimeout>;

    const tick = () => {
      const currentWord = HERO_WORDS[wordIndex];
      if (!deleting) {
        charIndex += 1;
        setDisplayedWord(currentWord.substring(0, charIndex));
        if (charIndex === currentWord.length) {
          deleting = true;
          timerId = setTimeout(tick, 1800);
          return;
        }
      } else {
        charIndex -= 1;
        setDisplayedWord(currentWord.substring(0, charIndex));
        if (charIndex === 0) {
          deleting = false;
          wordIndex = (wordIndex + 1) % HERO_WORDS.length;
        }
      }
      timerId = setTimeout(tick, deleting ? 45 : 75);
    };

    tick();
    return () => clearTimeout(timerId);
  }, []);

  const toggleVideo = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  return (
    <section className="consultation-section">
      <video
        ref={videoRef}
        id="smile-background"
        className="smile-background"
        aria-hidden="true"
        muted
        loop
        playsInline
        preload="auto"
      >
        <source src="/media/smile-background.mp4" type="video/mp4" />
      </video>

      <button
        type="button"
        className="smile-motion-toggle"
        id="smile-motion-toggle"
        onClick={toggleVideo}
      >
        {isPlaying ? "Pause background video" : "Play background video"}
      </button>

      <div className="consultation-label consultation-brand">
        {ELITE_CLINIC.name}
      </div>

      <div className="consultation-container">
        {/* LEFT SIDE */}
        <div className="consultation-info">
          <h2>
            Your Smile,
            <br />
            <span className="changing-word">{displayedWord}</span>
          </h2>

          <p className="consultation-description">
            At Elite Dental Centre, we combine general, restorative and cosmetic
            dental care for patients in Islamabad and those visiting from
            overseas. Experience personalized care, comfort, and beautiful
            results tailored to your needs.
          </p>

          <div className="consultation-quote">
            “Where Beautiful Smiles Meet Timeless Confidence.”
          </div>

          <div className="consultation-features">
            <div className="feature-item">
              <div className="feature-icon">
                <ToothIcon size={16} />
              </div>
              <div className="feature-text">
                <h4>Advanced Dental Care</h4>
                <p>Complete dental solutions for healthy, beautiful smiles.</p>
              </div>
            </div>

            <div className="feature-item">
              <div className="feature-icon">
                <span aria-hidden="true" style={{ fontSize: 16, fontWeight: 700 }}>
                  ✦
                </span>
              </div>
              <div className="feature-text">
                <h4>Cosmetic Dentistry</h4>
                <p>Discuss whitening, bonding and smile restoration options.</p>
              </div>
            </div>

            <div className="feature-item">
              <div className="feature-icon">
                <span aria-hidden="true" style={{ fontSize: 16, fontWeight: 700 }}>
                  ♥
                </span>
              </div>
              <div className="feature-text">
                <h4>Patient-Centred Care</h4>
                <p>Your comfort, confidence, and satisfaction come first.</p>
              </div>
            </div>

            <div className="feature-item">
              <div className="feature-icon">
                <StarIcon size={16} />
              </div>
              <div className="feature-text">
                <h4>Personalized Experience</h4>
                <p>Care and treatment plans designed around your needs.</p>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT SIDE CARD */}
        <div className="consultation-form-wrapper">
          <div className="consultation-form-card">
            <div className="form-header">
              <span className="form-header-label">{ELITE_CLINIC.name}</span>
              <h3>Request Your Consultation</h3>
              <p>
                Take the first step towards a healthier smile and enhanced
                confidence. Our team is ready to assist you.
              </p>
            </div>

            <div className="appointment-contact" id="appointment-contact">
              <p className="appointment-contact-note">
                Contact our team on WhatsApp or by phone to request an
                appointment. Please send your message in WhatsApp; the clinic
                will confirm your appointment directly.
              </p>

              <a
                className="consultation-btn"
                href={`${ELITE_CLINIC.whatsappBase}?text=Hello%20Elite%20Dental%20Centre%2C%20I%20would%20like%20to%20request%20a%20dental%20appointment.`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>Request an Appointment on WhatsApp</span>
                <WhatsAppIcon size={16} />
              </a>

              <a
                className="consultation-btn consultation-btn-secondary"
                href={ELITE_CLINIC.phoneHref}
              >
                <span>Call {ELITE_CLINIC.phoneDisplay}</span>
                <PhoneIcon size={15} />
              </a>

              <p className="appointment-overseas-note">
                <Link
                  href={siteHref("/treatments", { service: "overseas-patients" })}
                >
                  Visiting Islamabad from overseas?
                </Link>{" "}
                Share your planned travel dates with the clinic before arranging
                your visit.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
