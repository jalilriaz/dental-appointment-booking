"use client";

import React, { useRef, useState } from "react";
import { PATIENT_REVIEWS } from "@/lib/elite-site/data";

export default function ReviewsCarousel() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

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
            <div className="rating-text">Google Reviews</div>
          </div>

          <a
            href="https://www.google.com/search?q=Elite+Dental+%26+Aesthetic+Centre+Islamabad+reviews"
            target="_blank"
            rel="noopener noreferrer"
            className="write-review-btn"
          >
            Write a Review
          </a>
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
            {PATIENT_REVIEWS.map((review) => (
              <article className="review-card" key={review.name}>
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
          {PATIENT_REVIEWS.map((review, index) => (
            <button
              key={review.name}
              type="button"
              className={activeIndex === index ? "active" : ""}
              aria-label={`Review ${index + 1}`}
              onClick={() => scrollToIndex(index)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
