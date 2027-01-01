"use client";

import React, { useEffect, useRef, useState } from "react";
import { fetchApi } from "@/lib/api-client";
import { PATIENT_REVIEWS, type ReviewItem } from "@/lib/elite-site/data";
import FeedbackModal from "./FeedbackModal";

interface ApiReview {
  id?: string;
  name?: string;
  patientName?: string;
  rating?: number;
  treatmentName?: string;
  comment?: string;
}

export default function ReviewsCarousel({ hiddenMessage }: { hiddenMessage?: string }) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [reviews, setReviews] = useState<ReviewItem[]>(PATIENT_REVIEWS);
  const [modalOpen, setModalOpen] = useState(false);
  const [hidden, setHidden] = useState(false);

  // Admin can switch reviews off in Settings
  useEffect(() => {
    fetch("/api/settings/public")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setHidden(data?.settings?.publicContent?.showReviewsOnWeb === false))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadApprovedReviews() {
      try {
        const res = await fetchApi("/api/feedback", { credentials: "include" });
        if (!res.ok) return;
        const data = await res.json();
        if (!isMounted || !Array.isArray(data?.reviews) || data.reviews.length === 0) {
          return;
        }

        const approvedFromDb: ReviewItem[] = (data.reviews as ApiReview[])
          .filter((r) => (r.comment || "").trim().length > 0)
          .map((r) => {
            const displayName = (r.name || r.patientName || "Patient").trim();
            const starsCount = Math.max(1, Math.min(5, Number(r.rating) || 5));
            return {
              initial: displayName.charAt(0).toUpperCase() || "P",
              name: displayName,
              role: r.treatmentName || "Verified Patient",
              text: r.comment!.trim(),
              source: `${"★".repeat(starsCount)} · Verified Review`,
            };
          });

        const seen = new Set(
          approvedFromDb.map((r) => `${r.name.toLowerCase()}::${r.text.toLowerCase()}`)
        );
        const fallback = PATIENT_REVIEWS.filter(
          (r) => !seen.has(`${r.name.toLowerCase()}::${r.text.toLowerCase()}`)
        );

        setReviews([...approvedFromDb, ...fallback]);
      } catch {
        // Keep static reviews if backend is unavailable
      }
    }

    loadApprovedReviews();
    return () => {
      isMounted = false;
    };
  }, []);

  const getStep = () => {
    const track = trackRef.current;
    if (!track) return 380;
    const firstCard = track.querySelector<HTMLElement>(".review-card");
    return firstCard ? firstCard.offsetWidth + 20 : 380;
  };

  const handleScroll = () => {
    const track = trackRef.current;
    if (!track) return;
    const step = getStep();
    if (step > 0) {
      setActiveIndex(Math.round(track.scrollLeft / step));
    }
  };

  const scrollByStep = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollBy({ left: direction * getStep(), behavior: "smooth" });
  };

  const scrollToIndex = (index: number) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollTo({ left: index * getStep(), behavior: "smooth" });
    setActiveIndex(index);
  };

  if (hidden) {
    return hiddenMessage ? <p style={{ padding: "6rem 1.5rem", textAlign: "center" }}>{hiddenMessage}</p> : null;
  }

  return (
    <section id="reviews" className="reviews-section">
      <div className="reviews-container">
        <div className="reviews-header">
          <div className="reviews-label">PATIENT REVIEWS</div>
          <h2>
            What Our Patients <span>Have to Say</span>
          </h2>
          <p>
            Discover what patients have shared about their experience at Elite
            Dental Centre.
          </p>
        </div>

        <div className="reviews-summary">
          <div className="clinic-logo-box">
            <div className="clinic-logo-circle">E</div>
            <div className="clinic-name">Elite Dental Centre</div>
          </div>

          <div className="rating-box">
            <div className="rating-stars">★★★★★</div>
            <div className="rating-text">Google &amp; Verified Reviews</div>
          </div>

          <div className="reviews-summary-actions">
            <button
              type="button"
              className="write-review-btn"
              onClick={() => setModalOpen(true)}
            >
              Share Feedback
            </button>
            <a
              href="https://www.google.com/search?q=Elite+Dental+%26+Aesthetic+Centre+Islamabad+reviews"
              target="_blank"
              rel="noopener noreferrer"
              className="write-review-btn write-review-btn-outline"
            >
              Write Google Review
            </a>
          </div>
        </div>

        <div className="reviews-wrapper">
          <button
            className="review-arrow review-prev"
            type="button"
            aria-label="Previous reviews"
            onClick={() => scrollByStep(-1)}
          >
            &#10094;
          </button>

          <div
            className="reviews-track"
            id="reviewsTrack"
            ref={trackRef}
            onScroll={handleScroll}
          >
            {reviews.map((review, idx) => (
              <article className="review-card" key={`${review.name}-${idx}`}>
                <div className="review-top">
                  <div className="review-avatar">{review.initial}</div>
                  <div className="review-user">
                    <h3>{review.name}</h3>
                    <span>{review.role}</span>
                  </div>
                  <div className="google-mark">G</div>
                </div>

                <div className="review-stars">★★★★★</div>
                <p>{review.text}</p>
                <span className="review-source">{review.source}</span>
              </article>
            ))}
          </div>

          <button
            className="review-arrow review-next"
            type="button"
            aria-label="Next reviews"
            onClick={() => scrollByStep(1)}
          >
            &#10095;
          </button>
        </div>

        <div className="review-dots" id="reviewDots">
          {reviews.map((review, index) => (
            <button
              key={`${review.name}-dot-${index}`}
              type="button"
              className={activeIndex === index ? "active" : ""}
              aria-label={`Review ${index + 1}`}
              onClick={() => scrollToIndex(index)}
            />
          ))}
        </div>
      </div>

      <FeedbackModal isOpen={modalOpen} onClose={() => setModalOpen(false)} />
    </section>
  );
}
