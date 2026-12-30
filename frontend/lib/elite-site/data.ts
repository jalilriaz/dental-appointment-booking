export interface ServiceItem {
  slug: string;
  title: string;
  description: string;
  image: string;
  alt: string;
  contain?: boolean;
}

export interface CasePhoto {
  src: string;
  alt: string;
}

export interface BenefitItem {
  icon: string;
  title: string;
  description: string;
}

export interface ReviewItem {
  initial: string;
  name: string;
  role: string;
  text: string;
  source: string;
}

export const HERO_WORDS = [
  "Deserves Excellence.",
  "Deserves Expert Care.",
  "Deserves Beautiful Results.",
  "Deserves Confidence.",
  "Deserves the Best.",
] as const;

export const SERVICES_LIST: ServiceItem[] = [
  {
    slug: "smile-makeovers",
    title: "Smile Makeovers",
    description: "Personalized smile enhancement and treatment planning.",
    image:
      "https://images.squarespace-cdn.com/content/v1/5e974855aa46301336acbe4a/e68bc007-5184-45fd-942e-9bad494fa10b/Smile%2BMakover%2Bwith%2BReplacement%2Bof%2BOld%2BVeneers%2Bwith%2BNew%2BVeneers%2B%288%29.png",
    alt: "Smile makeover dental treatment",
  },
  {
    slug: "full-mouth-rehabilitation",
    title: "Full Mouth Rehabilitation",
    description: "Comprehensive restoration of oral health, function and aesthetics.",
    image:
      "https://clinicadentalcolmenero.es/wp-content/uploads/2022/04/Diseno-sin-titulo-26.png",
    alt: "Full mouth dental rehabilitation",
  },
  {
    slug: "oral-surgery",
    title: "Oral Surgery",
    description: "Wisdom tooth removal and surgical dental procedures.",
    image: "https://images.pexels.com/photos/6529107/pexels-photo-6529107.jpeg",
    alt: "Professional dental procedure",
  },
  {
    slug: "pediatric-dentistry",
    title: "Pediatric Dentistry",
    description: "Gentle dental care for children and growing smiles.",
    image:
      "https://irp.cdn-website.com/a9f02c54/dms3rep/multi/dental-studio-4-kids-lutz-fl-exam.jpg",
    alt: "Pediatric dental examination",
  },
  {
    slug: "cosmetic-dentistry",
    title: "Cosmetic Dentistry",
    description: "Veneers, composite bonding, whitening and smile enhancement.",
    image: "/media/case_03.jpeg",
    alt: "Before-and-after smile photos from the Elite Dental Centre gallery",
    contain: true,
  },
  {
    slug: "orthodontics",
    title: "Orthodontics",
    description: "Dental alignment, braces and bite correction.",
    image: "/media/orthodontics-service.webp",
    alt: "Orthodontics braces and dental alignment",
  },
  {
    slug: "dental-implants",
    title: "Dental Implants",
    description: "Tooth replacement and implant-supported restorations.",
    image:
      "https://cdn-images.vtv.vn/thumb_w/1000/66349b6076cb4dee98746cf1/2025/03/13/2--1---1--52354833955522396224095.jpg",
    alt: "Dental implant restoration",
  },
  {
    slug: "general-dentistry",
    title: "General Dentistry",
    description: "Check-ups, fillings, cleaning and preventive care.",
    image: "https://images.pexels.com/photos/6529107/pexels-photo-6529107.jpeg",
    alt: "Dental care and treatment",
  },
];

export const SMILE_CASES: CasePhoto[] = [
  { src: "/media/case_01.jpeg", alt: "Real dental treatment case 1" },
  { src: "/media/case_02.jpeg", alt: "Real dental treatment case 2" },
  { src: "/media/case_03.jpeg", alt: "Real dental treatment case 3" },
  { src: "/media/case_04.jpeg", alt: "Real dental treatment case 4" },
  { src: "/media/case_05.jpeg", alt: "Real dental treatment case 5" },
  { src: "/media/case_06.jpeg", alt: "Real dental treatment case 6" },
  { src: "/media/case_07.jpeg", alt: "Real dental treatment case 7" },
  { src: "/media/case_08.jpeg", alt: "Real dental treatment case 8" },
  { src: "/media/case_09.jpeg", alt: "Real dental treatment case 9" },
];

export const WHY_CHOOSE_BENEFITS: BenefitItem[] = [
  {
    icon: "✦",
    title: "Personalized Treatment",
    description:
      "Individual treatment planning designed around each patient's dental needs and smile goals.",
  },
  {
    icon: "✧",
    title: "Comprehensive Dental Care",
    description:
      "A wide range of dental services covering preventive, cosmetic and restorative dentistry.",
  },
  {
    icon: "◇",
    title: "Modern Dental Techniques",
    description:
      "Contemporary clinical techniques and equipment focused on quality dental care.",
  },
  {
    icon: "♡",
    title: "Patient-Focused Approach",
    description:
      "Clear communication, patient education and attention to comfort throughout treatment.",
  },
  {
    icon: "✧",
    title: "Long-Term Oral Health",
    description:
      "Focus on dental function, aesthetics and maintaining healthy smiles.",
  },
  {
    icon: "⌖",
    title: "Convenient Location",
    description:
      "Find us in G-8 Markaz, Islamabad for accessible and convenient dental care.",
  },
];

export const INTERNATIONAL_ASSISTANCE_LIST = [
  "Initial online enquiries.",
  "Sharing dental photographs and available records for preliminary review.",
  "Consultation and treatment planning.",
  "Appointment coordination around travel schedules.",
  "Treatment discussions and follow-up arrangements.",
] as const;

export const CLINIC_PHOTOS: CasePhoto[] = [
  {
    src: "/media/2025-12-02.jpg",
    alt: "Elite Dental Centre reception and waiting area in Islamabad",
  },
  { src: "/media/my_clinic_02.jpg", alt: "Elite Dental Centre interior" },
  { src: "/media/my_clinic_03.jpg", alt: "Dental clinic facilities" },
  { src: "/media/my_clinic_04.jpg", alt: "Dental treatment room" },
  { src: "/media/my_clinic_05.jpg", alt: "Elite Dental Centre facilities" },
  { src: "/media/my_clinic_06.jpg", alt: "Modern dental clinic" },
  { src: "/media/my_clinic_07.jpg", alt: "Dental clinic interior" },
  { src: "/media/my_clinic_08.jpg", alt: "Elite Dental Centre equipment" },
  { src: "/media/my_clinic_09.jpg", alt: "Clinic facilities" },
  { src: "/media/my_clinic_10.jpg", alt: "Dental centre treatment area" },
  { src: "/media/my_clinic_11.jpg", alt: "Elite Dental Centre" },
];

export const PATIENT_REVIEWS: ReviewItem[] = [
  {
    initial: "H",
    name: "Hina Aman",
    role: "Patient Review",
    text: "The treatment was handled very gently and explained clearly. The whole experience was comfortable and professional.",
    source: "Google Review",
  },
  {
    initial: "A",
    name: "Ayesha Shahid",
    role: "Patient Review",
    text: "I had a very positive experience at the clinic. The doctor took the time to answer my questions and made me feel at ease throughout the treatment.",
    source: "Google Review",
  },
  {
    initial: "S",
    name: "Sana",
    role: "Patient Review",
    text: "The clinic has a welcoming environment and the staff was very helpful. I appreciated the attention to detail and personalized care.",
    source: "Google Review",
  },
  {
    initial: "H",
    name: "Hamza",
    role: "Patient Review",
    text: "The doctor was professional, patient and very clear about the treatment process. Everything was explained before starting the procedure.",
    source: "Google Review",
  },
  {
    initial: "F",
    name: "Fatima",
    role: "Patient Review",
    text: "I really liked the way my concerns were heard and addressed. The treatment plan was explained in a simple and understandable way.",
    source: "Google Review",
  },
  {
    initial: "R",
    name: "Rida",
    role: "Patient Review",
    text: "A comfortable and pleasant experience from start to finish. I especially appreciated the friendly communication and professional approach.",
    source: "Google Review",
  },
  {
    initial: "Z",
    name: "Zara",
    role: "Patient Review",
    text: "Very happy with the overall experience. The doctor was attentive and made sure I understood the procedure and after-care instructions.",
    source: "Google Review",
  },
];


export interface TreatmentDetail {
  slug: string;
  name: string;
  intro: string;
  options: string[];
  detail: string;
  question: string;
  answer: string;
}

export const TREATMENT_PAGES: Record<string, TreatmentDetail> = {
  "cosmetic-dentistry": {
    slug: "cosmetic-dentistry",
    name: "Cosmetic Dentistry",
    intro:
      "Explore ways to refresh your smile with a personal assessment at Elite Dental Centre in Islamabad.",
    options: [
      "Teeth whitening",
      "Composite bonding",
      "Veneers and aesthetic restorations",
    ],
    detail:
      "A cosmetic consultation begins with understanding what you would like to change about your smile. Your dentist will assess your teeth, gums and existing restorations before discussing suitable options.",
    question: "Which cosmetic treatment is right for me?",
    answer:
      "This depends on your goals, oral health and the condition of your teeth. A consultation helps compare options, maintenance needs and costs before you decide.",
  },
  orthodontics: {
    slug: "orthodontics",
    name: "Orthodontics",
    intro:
      "Discuss tooth alignment, braces and bite concerns with our clinic in G-8 Markaz, Islamabad.",
    options: [
      "Braces consultations",
      "Tooth alignment assessment",
      "Bite assessment and retention planning",
    ],
    detail:
      "Orthodontic planning considers the position of your teeth, your bite and your long-term oral health. The clinic can discuss assessment records, suitable treatment options and the follow-up visits involved.",
    question: "Can I plan braces treatment while living abroad?",
    answer:
      "Orthodontic care needs ongoing reviews. Tell the clinic where you live and how often you can return so that continuity of care can be discussed before starting.",
  },
  "dental-implants": {
    slug: "dental-implants",
    name: "Dental Implants",
    intro:
      "Explore replacement options for missing teeth with an individual implant consultation in Islamabad.",
    options: [
      "Single missing tooth assessment",
      "Multiple missing teeth assessment",
      "Implant-supported restoration planning",
    ],
    detail:
      "An implant consultation reviews your oral health, medical history and the space left by missing teeth. Your dentist will explain any investigations needed, alternatives and the proposed stages before treatment is agreed.",
    question: "Can implant treatment be completed during one visit to Pakistan?",
    answer:
      "The number of visits and time between stages vary. Ask the clinic for an individual plan before booking travel; some cases require healing periods and return visits.",
  },
  "general-dentistry": {
    slug: "general-dentistry",
    name: "General Dentistry",
    intro:
      "Everyday dental care for patients in Islamabad and Rawalpindi, from routine visits to concerns about a tooth.",
    options: [
      "Dental check-ups and oral health assessment",
      "Scaling, polishing and preventive care",
      "Fillings and restorative treatment assessment",
    ],
    detail:
      "A general dental visit is a chance to discuss symptoms, review your oral health and understand any recommended treatment. Your dentist can explain priorities and help you plan ongoing care.",
    question: "What should I bring to my first appointment?",
    answer:
      "Bring any available dental records or recent X-rays and an up-to-date list of medicines. Let the clinic know about relevant medical conditions and your main concerns.",
  },
  "smile-makeovers": {
    slug: "smile-makeovers",
    name: "Smile Makeovers",
    intro:
      "Plan a smile that suits you through a personalised consultation at Elite Dental Centre.",
    options: [
      "Smile goals and aesthetic assessment",
      "Discussion of whitening, bonding and restorations",
      "A staged plan based on your needs",
    ],
    detail:
      "A smile makeover is an individual plan rather than a single procedure. The consultation looks at your smile goals alongside the health and function of your teeth, then explores which treatments may be appropriate.",
    question: "Will I need veneers for a smile makeover?",
    answer:
      "Not necessarily. Your dentist will discuss options based on your teeth and goals. Ask about the amount of tooth preparation, alternatives and future maintenance for each option.",
  },
  "full-mouth-rehabilitation": {
    slug: "full-mouth-rehabilitation",
    name: "Full Mouth Rehabilitation",
    intro:
      "Discuss a coordinated care plan for multiple dental concerns, with attention to comfort, function and appearance.",
    options: [
      "Comprehensive dental and bite assessment",
      "Review of damaged, worn or missing teeth",
      "Phased restorative planning",
    ],
    detail:
      "When several teeth need attention, a coordinated plan helps you understand the order of care. Assessment may involve further records or investigations before treatment options, stages and costs can be discussed.",
    question: "How is a full mouth treatment plan prepared?",
    answer:
      "The dentist first reviews your concerns, medical history and oral health. Any necessary investigations inform a written discussion of options, priorities, expected visits and maintenance.",
  },
  "oral-surgery": {
    slug: "oral-surgery",
    name: "Oral Surgery",
    intro:
      "Arrange an assessment for wisdom teeth, tooth removal and other surgical dental concerns in Islamabad.",
    options: [
      "Wisdom tooth assessment",
      "Tooth extraction consultation",
      "Surgical care and follow-up planning",
    ],
    detail:
      "Before a surgical procedure, your dentist will review your symptoms, medical history and any investigations needed. You can discuss the proposed procedure, alternatives, risks and aftercare before making a decision.",
    question: "Can I return to work or travel immediately?",
    answer:
      "Recovery and travel advice depend on the procedure and your individual circumstances. Discuss your schedule with the treating dentist before arranging surgery or flights.",
  },
  "pediatric-dentistry": {
    slug: "pediatric-dentistry",
    name: "Pediatric Dentistry",
    intro:
      "Dental visits for children and growing smiles, with time to discuss parents' questions and oral health habits.",
    options: [
      "Children's dental check-ups",
      "Preventive care discussions",
      "Assessment of dental pain, decay and developing teeth",
    ],
    detail:
      "A child's visit focuses on their current dental needs and helping them become familiar with dental care. Parents can discuss brushing routines, diet, previous experiences and any concerns about growing teeth.",
    question: "How can I prepare my child for a visit?",
    answer:
      "Use calm, positive language and tell the clinic about any anxiety or additional needs beforehand. Bring relevant health information and allow time for your child's questions.",
  },
  "overseas-patients": {
    slug: "overseas-patients",
    name: "Overseas Patients",
    intro:
      "Planning dental care in Islamabad from the UK, US, Australia or elsewhere? Start with a conversation before you travel.",
    options: [
      "Contact the clinic with your dental concerns and travel dates",
      "Discuss an initial consultation and assessment needs",
      "Confirm the proposed stages, costs and follow-up arrangements",
    ],
    detail:
      "Tell the clinic where you live, how long you expect to stay and what you hope to address. Any preliminary discussion is subject to an in-person examination. Ask for a written treatment plan and confirm appointment availability before booking travel.",
    question: "What should I confirm before booking my trip?",
    answer:
      "Confirm assessment requirements, expected visits, healing intervals, estimated costs and follow-up after you return home. Treatment times and suitability cannot be guaranteed before examination.",
  },
};

export const TREATMENT_CASE_PHOTOS: Record<string, CasePhoto[]> = {
  "cosmetic-dentistry": [
    { src: "/media/case_02.jpeg", alt: "Selected smile restoration case" },
    { src: "/media/case_07.jpeg", alt: "Selected whitening case" },
  ],
  orthodontics: [
    { src: "/media/case_08.jpeg", alt: "Selected tooth alignment case" },
  ],
  "smile-makeovers": [
    { src: "/media/case_03.jpeg", alt: "Selected smile transformation" },
    { src: "/media/case_05.jpeg", alt: "Selected restorative smile case" },
  ],
};

export const GALLERY_IMAGES: CasePhoto[] = SMILE_CASES.map((item, idx) => ({
  src: item.src,
  alt: `Dental case ${idx + 1}`,
}));
