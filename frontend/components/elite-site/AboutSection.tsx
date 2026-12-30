import React from "react";
import Image from "next/image";

export default function AboutSection() {
  return (
    <section id="about-us" className="doctor-section">
      <div className="doctor-container">
        <h2 className="doctor-section-title">Meet Your Dentist</h2>

        <div className="doctor-profile">
          <div className="doctor-image">
            <Image
              src="/media/dr_photo.jpeg"
              alt="Dr. Shehryar Akhtar - Dental Surgeon"
              width={300}
              height={400}
            />
          </div>

          <div className="doctor-details">
            <h1>Dr. Shehryar Akhtar</h1>
            <h3>Dental Surgeon &amp; Orthodontist</h3>
            <p className="doctor-qualification">
              BDS | MDS Orthodontist / Speciality Registrar | Certification in
              Restorative Dentistry
            </p>
            <p className="doctor-position">CEO, Elite Dental Centre</p>
          </div>
        </div>

        <div className="doctor-introduction">
          <h2>Introduction:</h2>
          <p>
            Dr. Shehryar Akhtar is dedicated to delivering comprehensive dental
            care with a focus on orthodontics, restorative dentistry and smile
            aesthetics.
          </p>
          <p>
            His approach combines careful diagnosis, individualized treatment
            planning and modern clinical techniques to help patients achieve
            healthy, functional and confident smiles.
          </p>
          <p className="doctor-tagline">
            Every smile is different. Every treatment plan should be too.
          </p>
        </div>
      </div>
    </section>
  );
}
