"use client";

import React, { useEffect, useState } from "react";
import { fetchApi } from "@/lib/api-client";
import { CloseIcon, StarIcon } from "./Icons";

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PROCEDURES = [
  "Cosmetic Dentistry",
  "Orthodontics",
  "Dental Implants",
  "General Dentistry",
  "Smile Makeovers",
  "Full Mouth Rehabilitation",
  "Oral Surgery",
  "Pediatric Dentistry",
];

export default function FeedbackModal({ isOpen, onClose }: FeedbackModalProps) {
  const [rating, setRating] = useState(5);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [procedure, setProcedure] = useState(PROCEDURES[0]);
  const [comment, setComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      document.addEventListener("keydown", onKeyDown);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (comment.trim().length < 5) {
      setError("Please write at least 5 characters about your experience.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetchApi("/api/feedback", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim() || undefined,
          rating,
          treatmentName: procedure,
          comment: comment.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to submit feedback.");
      }

      setSuccessMessage(
        "Thank you! Your feedback has been submitted to our admin team for approval before appearing on the website."
      );
      setName("");
      setEmail("");
      setComment("");
      setRating(5);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Submission failed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="elite-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Share Your Feedback"
      onClick={onClose}
    >
      <div className="elite-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="elite-modal-header">
          <div>
            <span className="elite-modal-eyebrow">PATIENT FEEDBACK</span>
            <h3>Share Your Experience</h3>
          </div>
          <button
            type="button"
            className="elite-modal-close"
            aria-label="Close modal"
            onClick={onClose}
          >
            <CloseIcon size={18} />
          </button>
        </div>

        {successMessage ? (
          <div className="elite-modal-success">
            <p>{successMessage}</p>
            <button type="button" className="elite-modal-submit" onClick={onClose}>
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="elite-modal-form">
            <div className="elite-field">
              <label>Your Rating</label>
              <div className="elite-rating-picker">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    className={star <= rating ? "active" : ""}
                    onClick={() => setRating(star)}
                    aria-label={`Rate ${star} stars`}
                  >
                    <StarIcon size={22} />
                  </button>
                ))}
              </div>
            </div>

            <div className="elite-field">
              <label htmlFor="fb-name">Full Name *</label>
              <input
                id="fb-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ayesha Khan"
                required
              />
            </div>

            <div className="elite-field">
              <label htmlFor="fb-email">Email (Optional)</label>
              <input
                id="fb-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>

            <div className="elite-field">
              <label htmlFor="fb-procedure">Treatment</label>
              <select
                id="fb-procedure"
                value={procedure}
                onChange={(e) => setProcedure(e.target.value)}
              >
                {PROCEDURES.map((proc) => (
                  <option key={proc} value={proc}>
                    {proc}
                  </option>
                ))}
              </select>
            </div>

            <div className="elite-field">
              <label htmlFor="fb-comment">Your Review *</label>
              <textarea
                id="fb-comment"
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Tell us about your visit and care..."
                required
              />
            </div>

            {error && <p className="elite-modal-error">{error}</p>}

            <button
              type="submit"
              className="elite-modal-submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Submitting..." : "Submit Feedback for Approval"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
