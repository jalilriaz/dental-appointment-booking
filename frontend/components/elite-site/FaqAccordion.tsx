import React from "react";

export interface FaqItem {
  question: string;
  answer: string;
  defaultOpen?: boolean;
}

interface FaqAccordionProps {
  heading: string;
  items: FaqItem[];
}

export default function FaqAccordion({ heading, items }: FaqAccordionProps) {
  return (
    <section className="t-section">
      <h2>{heading}</h2>
      {items.map((item) => (
        <details key={item.question} open={item.defaultOpen}>
          <summary>{item.question}</summary>
          <p>{item.answer}</p>
        </details>
      ))}
    </section>
  );
}
