# Plan: Remove Automated WhatsApp AI Bot & n8n Integration

> **Mode:** Planning Only (No code modified yet)  
> **Backup Verified:** Branch `backup/whatsapp-n8n-integration` (`7fc02c7`) & Tag `v1-with-whatsapp-n8n` pushed to `origin`

---

## 1. Backup Status (Verified)
- **Git Branch:** `backup/whatsapp-n8n-integration` (local & `origin`, pointing to `7fc02c7`)
- **Git Tag:** `v1-with-whatsapp-n8n` (annotated tag on `main` `7fc02c7`, pushed to `origin`)
- **Recovery:** Any deleted file or workflow can be restored anytime with:
  ```bash
  git checkout backup/whatsapp-n8n-integration -- <file-path>
  ```

---

## 2. What Stays Untouched
1. **All `wa.me` Click-to-Chat Links on `/site`:**
   - `WhatsAppFloat.tsx`, `HeroConsultation.tsx`, `WhyChooseUsSection.tsx`, `SiteFooter.tsx`, `ActionButtons.tsx` — users continue to be redirected directly to `https://wa.me/923035080011`.
2. **Prisma Schema & Historical Data:**
   - Keep existing `NotificationLog` table and `WHATSAPP_BOT` enum values in `schema.prisma` so historical appointments/logs remain valid with zero risky database migrations.
3. **Email Notifications:**
   - Keep all Nodemailer / email notification flows intact.

---

## 3. Removal Plan (Efficient & Zero-Breakage)

### A. Auto-Replying WhatsApp AI Bot (Backend + n8n Workflows)
- **[DELETE]** `backend/src/routes/bot.routes.ts`
- **[DELETE]** `backend/src/lib/auth-bot.ts`
- **[MODIFY]** `backend/src/index.ts` — remove `import botRoutes` and `app.use('/api/bot', botRoutes)`.
- **[DELETE]** Root n8n workflow files:
  - `n8n-workflow-updated.json`
  - `n8n-workflow-updated.backup.json`
  - `n8n-workflow-meta-templates.backup.json`

### B. Automated Booking Confirmation via n8n
- **[DELETE]** `backend/src/lib/n8n.ts`
- **[MODIFY]** `backend/src/lib/bookingService.ts` — remove `dispatchN8nBookingWebhook` import and call (lines 9, 623–680), keeping DB booking and email confirmation intact.

### C. Automated Precautions Sending via n8n
- **[MODIFY]** `backend/src/routes/appointments.routes.ts` — remove n8n webhook dispatch on precautions (around lines 1390–1444); keep `whatsappUrl` (`wa.me`) builder if manual WhatsApp Web redirect is desired.
- **[MODIFY]** `frontend/components/shared/SendPrecautionsModal.tsx` — remove n8n webhook dispatch & `n8nError` state, keeping the direct `wa.me` link (`Open WhatsApp Web`).

### D. Portal Notification Transports
- **[MODIFY]** `frontend/lib/services/notificationTransports.ts` — remove `N8N_WEBHOOK_URL` dispatch for the `WHATSAPP` channel (retain `EMAIL` transport cleanly).
- **[CHECK]** `frontend/lib/services/notifications.ts`, `waitlist.ts`, `doctorLeave.ts`, `app/actions/billing.ts` — ensure no runtime errors if `WHATSAPP` transport is skipped/disabled.

### E. Environment Variables (Manual)
- Remove/comment `N8N_WEBHOOK_URL`, `BOT_API_KEY`, and WhatsApp Cloud API keys from `backend/.env` / `frontend/.env` after saving a private offline copy.

---

## 4. Verification Checklist (After Implementation)
1. `pnpm --filter backend exec tsc --noEmit` (or `pnpm --filter backend run build`)
2. `pnpm --filter frontend exec tsc --noEmit`
3. `pnpm --filter frontend run lint`
4. `pnpm --filter frontend run build`
5. Confirm all `wa.me` buttons on `/site` redirect to `https://wa.me/923035080011`.
