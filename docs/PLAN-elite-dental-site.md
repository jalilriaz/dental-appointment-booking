# Plan: Elite Dental Centre PHP-to-Next.js Conversion (`/site`)

> **Mode:** Planning Only (No application code written yet)  
> **Branch:** `feat/elite-dental-website`  
> **Source:** `/home/loadex/Downloads/elite-dental/public_html/`  
> **Target Namespace:** `frontend/app/site/` & `frontend/components/elite-site/`

---

## 1. Goal & Isolation Principles

Convert `https://elitedentalcentrepk.com/` from PHP into a modular, reusable, high-performance Next.js App Router implementation under `/site`—preserving the **exact visual design and content** while keeping all existing Next.js public pages (`/`, `/about`, `/services`, `/doctors`, `/contact`, `/feedback`) and portals (`/admin`, `/doctor`, `/staff`, `/login`, `/api`) **100% untouched**.

### Non-Negotiable Architecture Rules
1. **Zero Cross-Imports:** `app/site/` and `components/elite-site/` will never import from existing public components (`Navbar`, `Footer`, `SmileShowcase`, etc.), so deleting old public pages later cannot break builds.
2. **Scoped Styling:** All ported styles are scoped under `.elite-site-root` in `frontend/app/site/elite-site.css` (and component CSS modules where helpful), preventing any CSS collision with Tailwind v4 / `globals.css` / portals.
3. **One-Line Switchover:** All internal links use `SITE_BASE = "/site"` from `frontend/lib/elite-site/routes.ts`. Promoting `/site` to `/` later requires moving `app/site/*` and changing `SITE_BASE = ""`.

---

## 2. Route & File Map

| PHP Source | Next.js Route | Purpose |
| :--- | :--- | :--- |
| `index.php` | `frontend/app/site/page.tsx` | Full Home landing page (Hero, About, Services, Cases, Why Choose Us, Reviews) |
| `treatments.php` | `frontend/app/site/treatments/page.tsx` | Dynamic treatment directory & `?service=<slug>` detail view |
| `elite-dental-services.php` | `frontend/app/site/services/page.tsx` | Services overview page |
| `about-us.php` | `frontend/app/site/about/page.tsx` | About Us / Doctor profile page |
| `cases.php` | `frontend/app/site/cases/page.tsx` | Clinical smile transformations page |
| `gallery.php` | `frontend/app/site/gallery/page.tsx` | Full photo gallery with interactive lightbox |
| `reviews.php` | `frontend/app/site/reviews/page.tsx` | Patient reviews page |
| `why-choose-us.php` | `frontend/app/site/why-choose-us/page.tsx` | Why Choose Elite Dental page |

---

## 3. Reusable Component & Optimization Design

### A. Shared Data & Config (`frontend/lib/elite-site/`)
- `routes.ts`: `SITE_BASE` constant and typed route builders (`siteHref("/treatments", { service: "dental-implants" })`).
- `data.ts`: Typed datasets extracted from `treatments.php`, `cases.php`, `gallery.php`, `reviews.php`, and clinic contact/social metadata.

### B. Reusable UI Components (`frontend/components/elite-site/`)
- **Layout & Navigation (Client only where interactive):**
  - `SiteHeader.tsx` (`'use client'`): Desktop nav + mobile slide-out drawer, `elite_new_logo.jpeg`, active-link state.
  - `SiteFooter.tsx` (Server): Clinic address (Doctors Plaza, G-8 Markaz), map link, quick links, social & contact links.
  - `WhatsAppFloat.tsx` (Server/Client): Floating WhatsApp button from `whatsapp.php`.
- **Reusable Building Blocks:**
  - `SectionHeading.tsx`: Standardized eyebrow + Cinzel heading + optional subtitle.
  - `ActionButtons.tsx`: Reusable primary WhatsApp + secondary Call CTA pair.
  - `TreatmentCard.tsx` & `CaseCard.tsx`: Reusable cards shared between Home, Treatments, and Cases.
  - `FaqAccordion.tsx` (`'use client'`): Accessible `<details>`/accordion component.
  - `ReviewsCarousel.tsx` (`'use client'`): Interactive review slider with dot indicators.
  - `GalleryLightbox.tsx` (`'use client'`): Grid + modal lightbox with keyboard (`Escape`, arrows) support.
  - `HeroConsultation.tsx` (`'use client'`): Background video + motion toggle + appointment CTA.
- **Section Wrappers (composed on Home & standalone routes):**
  - `AboutSection.tsx`, `ServicesSection.tsx`, `CasesSection.tsx`, `WhyChooseUsSection.tsx`, `ReviewsSection.tsx`.

### C. Performance & SEO Optimizations
1. **`next/font/google`:** Load `Cinzel` (500, 700) and `Poppins` (300, 400, 500, 600) in `frontend/app/site/layout.tsx` for zero CLS and self-hosted font delivery.
2. **`next/image`:** Copy all 23 files from `public_html/media/` to `frontend/public/media/` and render with proper `sizes`, `priority` on above-the-fold images, and lazy loading below the fold.
3. **Zero External Font Awesome CDN:** Replace Font Awesome `<link>` with inline SVGs / `lucide-react` icons already bundled in `package.json`.
4. **Server-First Rendering:** Keep pages and static sections as React Server Components; push `'use client'` strictly to interactive leaf components.
5. **Dynamic Metadata:** `generateMetadata` on `/site/treatments` (per `?service=...`) and static `metadata` on all other `/site/*` routes.

---

## 4. Phased Task Breakdown

### Phase 1: Assets, Foundation & Layout
- [ ] Copy `~/Downloads/elite-dental/public_html/media/*` → `frontend/public/media/`
- [ ] Create `frontend/lib/elite-site/routes.ts` & `frontend/lib/elite-site/data.ts`
- [ ] Create `frontend/app/site/elite-site.css` (scoped under `.elite-site-root`)
- [ ] Create `frontend/app/site/layout.tsx` (`Cinzel` + `Poppins` via `next/font/google`, `SiteHeader`, `SiteFooter`, `WhatsAppFloat`)

### Phase 2: Reusable Sections & Home Page (`/site`)
- [ ] Build `HeroConsultation.tsx`, `AboutSection.tsx`, `ServicesSection.tsx`, `CasesSection.tsx`, `WhyChooseUsSection.tsx`, `ReviewsCarousel.tsx`
- [ ] Assemble `frontend/app/site/page.tsx` matching `index.php`

### Phase 3: Inner Pages
- [ ] Build `frontend/app/site/treatments/page.tsx` (directory + `?service=<slug>` detail view + `FaqAccordion` + dynamic `generateMetadata`)
- [ ] Build `frontend/app/site/gallery/page.tsx` with `GalleryLightbox.tsx`
- [ ] Build `about/page.tsx`, `services/page.tsx`, `cases/page.tsx`, `reviews/page.tsx`, `why-choose-us/page.tsx`

### Phase 4: Verification & Visual QA
- [ ] Run `pnpm --filter frontend exec tsc --noEmit` and `pnpm --filter frontend run lint`
- [ ] Run `pnpm --filter frontend run build`
- [ ] Visual side-by-side comparison of `/site` & `/site/treatments` against `https://elitedentalcentrepk.com/` (desktop & mobile)
