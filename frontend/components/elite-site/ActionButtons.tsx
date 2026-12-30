import React from "react";
import { ELITE_CLINIC } from "@/lib/elite-site/routes";

interface ActionButtonsProps {
  whatsappLabel?: string;
  whatsappText?: string;
  callLabel?: string;
}

export default function ActionButtons({
  whatsappLabel = "Book on WhatsApp",
  whatsappText,
  callLabel = `Call ${ELITE_CLINIC.phoneDisplay}`,
}: ActionButtonsProps) {
  const whatsappHref = whatsappText
    ? `${ELITE_CLINIC.whatsappBase}?text=${encodeURIComponent(whatsappText)}`
    : ELITE_CLINIC.whatsappBase;

  return (
    <div className="t-actions">
      <a
        className="t-btn t-primary"
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
      >
        {whatsappLabel}
      </a>
      <a className="t-btn" href={ELITE_CLINIC.phoneHref}>
        {callLabel}
      </a>
    </div>
  );
}
