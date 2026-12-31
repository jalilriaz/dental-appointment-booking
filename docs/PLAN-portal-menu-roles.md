# Plan: Add Portal Button to Hamburger Menu & Verify Role Login

> **Mode:** Planning Only (No code modified yet)  
> **Scope:** Strictly add the **Portal** entry inside `/site`'s hamburger menu (`SiteHeader.tsx`) linking to `/login`, with zero changes to `/admin`, `/staff`, `/reception`, `/doctor`, or `/login`.

---

## 1. Existing Role Login Flow (Already Built — No Changes Needed)
In `frontend/app/login/page.tsx`, credential login (`POST /api/auth/login`) already routes each role automatically:
- **`ADMIN`** → `/admin` (Admin Panel)
- **`STAFF`** (Staff / Reception) → `/staff` (`/reception` also rewrites to `/staff` in `next.config.ts`)
- **`DOCTOR`** → `/doctor` (Doctor Panel)

---

## 2. Proposed Changes (Minimal & Isolated)
1. **[MODIFY] `frontend/components/elite-site/Icons.tsx`**
   - Add a `ShieldLockIcon` / `PortalIcon` SVG (24×24, matching the existing icon set).
2. **[MODIFY] `frontend/components/elite-site/SiteHeader.tsx`**
   - Add a **`Portal`** item (or styled button/link) inside the full-screen hamburger menu (`MENU_ITEMS` or a dedicated footer CTA inside `.menu-section`) pointing to `/login` (`Staff / Doctor / Admin Portal`).
   - Clicking **Portal** closes the menu drawer (`setMenuOpen(false)`) and navigates to `/login`.
3. **No other changes:**
   - Do not modify `/login`, `/admin/*`, `/staff/*`, `/doctor/*`, or any other `/site` section.

---

## 3. Verification Plan
1. Run `pnpm --filter frontend exec tsc --noEmit` to confirm zero TypeScript errors.
2. Verify in browser at `/site`:
   - Open hamburger menu → click **Portal** → lands on `/login`.
   - Test credential login for **Admin** (`/admin`), **Staff/Reception** (`/staff`), and **Doctor** (`/doctor`).
