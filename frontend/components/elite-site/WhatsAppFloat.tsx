import React from "react";
import { ELITE_CLINIC } from "@/lib/elite-site/routes";
import { WhatsAppIcon } from "./Icons";

export default function WhatsAppFloat() {
  return (
    <a
      href={ELITE_CLINIC.whatsappBase}
      className="whatsapp-float"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="WhatsApp Chat"
    >
      <WhatsAppIcon size={32} />
    </a>
  );
}
