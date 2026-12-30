import React from "react";
import Image from "next/image";
import {
  CLINIC_PHOTOS,
  INTERNATIONAL_ASSISTANCE_LIST,
  WHY_CHOOSE_BENEFITS,
} from "@/lib/elite-site/data";
import { ELITE_CLINIC } from "@/lib/elite-site/routes";

export default function WhyChooseUsSection() {
  return (
    <section className="elite-why-international" id="why-elite">
      <div className="elite-main">
        <div className="elite-heading">
          <span>WHY ELITE DENTAL CENTRE</span>
          <h2>Exceptional Care. Confident Smiles.</h2>
          <p>
            Discover patient-focused dental care combining professional
            expertise, modern techniques and personalized treatment planning.
          </p>
        </div>

        <div className="elite-benefits">
          {WHY_CHOOSE_BENEFITS.map((benefit) => (
            <div className="elite-benefit" key={benefit.title}>
              <span className="benefit-icon" aria-hidden="true">
                {benefit.icon}
              </span>
              <h3>{benefit.title}</h3>
              <p>{benefit.description}</p>
            </div>
          ))}
        </div>

        <div className="elite-international">
          <div className="elite-international-content">
            <span className="international-label">INTERNATIONAL PATIENTS</span>
            <h2>Your Dental Care Journey, From Anywhere in the World.</h2>
            <p>
              Living in the UK, USA, Australia or elsewhere overseas? Elite
              Dental Centre welcomes international patients seeking dental
              treatment in Islamabad.
            </p>
            <h3>We Can Assist With:</h3>
            <ul>
              {INTERNATIONAL_ASSISTANCE_LIST.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="elite-clinic-gallery">
            {CLINIC_PHOTOS.map((photo, index) => (
              <div className="elite-clinic-photo" key={photo.src}>
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  width={index === 0 ? 600 : 300}
                  height={index === 0 ? 270 : 175}
                  loading="lazy"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="elite-international-cta">
          <h2>Plan Your Dental Visit to Islamabad</h2>
          <p>
            Contact our team to discuss your dental needs and arrange your
            consultation.
          </p>
          <a
            href={`${ELITE_CLINIC.whatsappBase}?text=Hello%20Elite%20Dental%20Centre%2C%20I%20am%20an%20international%20patient%20and%20would%20like%20to%20enquire%20about%20dental%20treatment.`}
            className="elite-whatsapp-button"
            target="_blank"
            rel="noopener noreferrer"
          >
            Enquire on WhatsApp →
          </a>
        </div>
      </div>
    </section>
  );
}
