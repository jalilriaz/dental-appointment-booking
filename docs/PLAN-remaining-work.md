# Plan: remaining work

Date: 2026-12-31 · Branch: `feat/elite-dental-website`

IDs (M-8, S-11 and so on) refer to `AUDIT-full-system-and-ui.md`. Items marked **[T]** there were traced from code and not re-checked, so confirm each one before fixing it.

## Already done

| Area | Findings | Commit |
|---|---|---|
| Account takeover and data exposure | S-1 to S-4, S-6, S-7, S-9, S-12, S-14, S-15, file part of S-5 | `6c81561` |
| Website self-booking removal | | `4dc6ec4` |
| Money P0s | M-1 to M-7, M-9 | `fef814d` |
| Discount cap gaps, stale plan id at booking | C-2 | `c52e0bf` |
| Medical alerts, repeat visits at Rs 0 | C-1, C-3 | `c0039be` |
| Discounted plans, refunds, ledger duplicates | M-8, M-11 | `a353a7b` |
| Dashboard checkout, next visit, receivables, reports, daily closing | M-10, M-12–M-14, F-10, F-11 | `c5ff850` |
| Cross-site requests, login limits, doctor money data | S-10, S-11, S-13 | `32f48b5` |

## Step 1: Close out the current work (done)

Cap fixes committed (`c52e0bf`), money scenarios added as `pnpm test:money`, and checkout, instalment, invoice, receipt and walk-in booking clicked through on test data. That found and fixed a receipt that took a discount off twice.

Still yours to do: rebuild and restart the server on port 3000.

## Step 2: Things only you can do or decide

Do these early, because later steps wait on them.

| Need | Blocks |
|---|---|
| Replace the database password, JWT secret, cron secret and seeded account passwords (S-5). They remain in git history. | Real use |
| Which branch owns the database schema, and is there a production database? (D-1) | Any schema change |
| Which phone number is correct: 0303 5080011 or 0314 5475528? (W-1) | Step 6 |
| Should reception always choose "new treatment" or "session of a plan"? (C-3) | Step 3 |
| Are reception and doctors mainly on phones or tablets? | Step 8 |
| Are the "Google Review" quotes real and permitted, and are there your own treatment photos? (W-5, W-6) | Step 6 |

## Step 3: Patient safety and money

In this order:

| Item | Work | Check |
|---|---|---|
| D-1 | Bring the missing migrations across (after your decision) | Empty-database deploy matches the live one |

## Step 4: Remaining security

- Confirm the login cookie works on your hosting (S-16). Logins now last until 8 PM (S-8 done, not committed).
- Upload file types, cron secret in the URL, raw errors in responses (P2-16, P2-17).
- Add role and ownership cases to `test:routes`, and make CI use pnpm (P2-18).

**Done when:** each has a failing-case test that now passes.

## Step 5: Daily workflow bugs

- **Appointments:** booking past times and holidays, cancelling finished visits, missing actions after arrival, one-tap "Missed" (F-1 to F-6).
- **Buttons that do nothing:** waitlist "Notify", WhatsApp retry, "Save & Print" (F-7 to F-9).
- **Registration and search:** F-12 to F-16.
- **Doctor screens:** F-17, F-18, F-23, F-24.
- **Staff and admin panels:** F-19 to F-22, F-25 to F-27.
- **Dates:** use Karachi time everywhere (F-28, P2-1, P2-2).

## Step 6: Public site quick fixes

Phone number, sticky header, call button above the fold, local images, honest ratings, search engine basics (W-1 to W-7). Promotion of `/site` to `/` is a separate step afterwards, using the checklist in audit §6.5.

## Step 7: Design system

1. Fix the body font: remove the undefined Geist variable in `globals.css`. This is small and can be done at any time.
2. Add the colour tokens, then replace hard-coded colours area by area.
3. Shared page header, card, table, dialog and empty state.
4. Fix the failing contrast pairs (audit §4.3).

## Step 8: Mobile

44px targets and 16px inputs, bottom navigation, cards instead of wide tables, checkout as a bottom sheet, step-by-step walk-in booking, installable app.

## Step 9: Cleanup

Split the largest files as they are touched, delete unused components (audit §6.4), merge duplicate APIs one feature at a time, finish the optional items in `PLAN-remove-website-booking.md`, and remove old WhatsApp wording (P2-19). The remaining P2 items fit here.

## How each step is delivered

One commit per step or smaller, both type-checks and the tests passing, money and permission changes tried on a throwaway database copy. Frontend lint currently checks nothing.
