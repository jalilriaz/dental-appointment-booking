export const SITE_BASE = "/site";

export function siteHref(path = "", query?: Record<string, string | undefined>): string {
  const normalized = path.startsWith("/") ? path : path ? `/${path}` : "";
  const base = `${SITE_BASE}${normalized}` || "/";

  if (!query) return base;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function siteAnchor(hash: string): string {
  const clean = hash.startsWith("#") ? hash.slice(1) : hash;
  return `${SITE_BASE}#${clean}`;
}

export const ELITE_CLINIC = {
  name: "Elite Dental Centre",
  phoneDisplay: "+92 303 5080011",
  phoneHref: "tel:+923035080011",
  whatsappBase: "https://wa.me/923035080011",
  instagramUrl: "https://instagram.com/elitedental_aestheticscentre/",
  mapsUrl:
    "https://www.google.com/maps/search/?api=1&query=Elite+Dental+Centre+Doctors+Plaza+G-8+Markaz+Islamabad",
  mapsDirectionsUrl:
    "https://www.google.com/maps/dir/?api=1&destination=Elite+Dental+%26+Aesthetic+Centre+G-8+Markaz+Islamabad",
  mapsEmbedUrl:
    "https://maps.google.com/maps?q=Elite+Dental+%26+Aesthetic+Centre,+G-8+Markaz,+Islamabad&t=&z=16&ie=UTF8&iwloc=&output=embed",
  hoursWeekdays: "12:00 PM – 8:00 PM (Mon – Sat)",
  hoursSunday: "Sunday: Closed",
  googleSearchUrl:
    "https://www.google.com/search?q=elite+dental+%26+aesthetic+centre+islamabad",
  address:
    "first floor office no, Doctors plaza, 6 Markaz Rd, next to islamabad diagnostic centre, G-8/2 G 8 Markaz G-8, Islamabad, 44220, Pakistan",
  shortAddress:
    "First floor, Doctors Plaza, 6 Markaz Road, next to Islamabad Diagnostic Centre, G-8 Markaz, Islamabad, Pakistan.",
  logoPath: "/media/elite_new_logo.jpeg",
} as const;
