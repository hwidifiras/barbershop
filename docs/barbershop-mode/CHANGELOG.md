# Barbershop mode: changelog

Every pull request that changes behaviour under [`SPEC.md`](./SPEC.md) adds an entry here
in the same PR. Newest first. Keep entries factual: what changed, which files, which
phase, how it was verified, and confirmation that non-barbershop types are unaffected.

Older entries (up to 2026-12-01): [`changelog/until-2026-12-01.md`](./changelog/until-2026-12-01.md). When this file
passes ~300 lines, move the oldest month to `changelog/` the same way and link it here.

## 2026-12-06 — Docs: topic index, release queue, changelog archive

- New `README.md` (topic → SPEC section → main code), `HANDOFF.md` §0 release queue + the day's decisions, entries up to 2026-12-01 moved to `changelog/until-2026-12-01.md` (this file was 500+ lines). `CLAUDE.md`: Claude may run SQL in `barber-test`; pointers to the index. No code change.

## 2026-12-06 — Separate test database for previews (audit fix 5)

- New free Supabase project `barber-test` (eu-west-1), built from `supabase/migrations/` without the scheduled jobs (007, 047, cron lines of 051). Vercel Preview now has its own Supabase address, anon key and service key; Production unchanged. Verified: a preview answers 404 for `/book/anoirmadhioub` (cannot see real data); production still shows the shop after the settings change. Docs: `CLAUDE.md` rule 6, `HANDOFF.md` §4. No code change, no production migration.
- Fix 8 also refuses the first name followed by digits ("yessine2024") when the login differs (2 more tests).

## 2026-12-06 — Barber password rules (audit fix 8)

- When the owner creates or resets a barber login, the password is refused if it is too common, digits only, one repeated character, or the barber's login or first name (still at least 8 characters). Message: "Mot de passe trop facile à deviner…". Barbers can charge sales and see client phones, so a guessable password mattered.
- Files: `lib/barber-access.ts` (`passwordProblem`), `app/(dashboard)/settings/access-actions.ts`, `lib/barbershop-fr.ts`, `tests/unit/barber-access.spec.ts` (4 new tests). Existing passwords are not touched. No migration.

## 2026-12-06 — No SVG logos (audit fix 7)

- The shop logo upload accepts PNG, JPG and WebP only (an SVG file can carry scripts). Checked first: no shop has an SVG logo. Files: `app/api/business/logo/route.ts`, `app/(dashboard)/settings/settings-tabs.tsx` (file picker), `messages/*.json` (format hint). No migration.

## 2026-12-05 — Browser protections (audit fix 6)

- Every page now sends `X-Frame-Options: SAMEORIGIN` (no other site can show ours inside a frame), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and `Permissions-Policy` blocking camera, microphone and location (no screen uses them; copy-to-clipboard and phone notifications are not affected).
- File: `next.config.js` (also corrects an outdated comment about CLAUDE.md). No migration.

## 2026-12-05 — Online booking checks the chosen barber (audit fix 4)

- `/api/book` refuses a barber who is not an active barber of the shop (`barber_unavailable`, 409). Before, a request sent without the page could book a deactivated barber or another shop's barber. The page says "Ce barbier n'est plus disponible en ligne. Choisissez un autre barbier." and reloads the barbers.
- Files: `app/api/book/route.ts`, `app/book/[slug]/barber-booking.tsx`, `lib/barbershop-fr.ts`. Applies to every business type (the legacy page only offers active barbers too). No migration. Checked first: no booking has a barber from another shop.
- Verified: tsc, unit tests (302), node tests, check:i18n, eslint (no new warning).

## 2026-12-05 — Online bookings only in the offered days (audit fix 3, SPEC 4.29)

- `/api/book` refuses a time already passed (5 min grace) or a day beyond the page's 14 days (+1 day slack); before, a request sent without the page could book yesterday or 2030. The page shows "Cet horaire n'est plus disponible…" and reloads the times.
- Files: `lib/barbershop-booking-window.ts` (+ `tests/unit/barbershop-booking-window.spec.ts`), `app/api/book/route.ts`, `app/book/[slug]/barber-booking.tsx` (uses the shared 14 days), `lib/barbershop-fr.ts`. No migration. Checked first: no such booking exists in the data.
- Verified: tsc, unit tests (302, 6 new), node tests, check:i18n, eslint (no new warning).

## 2026-12-05 — One completed sale per visit (audit fix 2, migration 058)

- The database refuses a second completed sale for the same visit (double tap on weak 4G, browser back button, owner and barber at once): unique index `transactions_one_completed_per_appointment`. A cancelled sale ("Annuler la vente", kridi rollback) does not count. Walk-in sales without a visit are not affected.
- Encaisser now says "Ce rendez-vous est déjà encaissé." (owner) / "Déjà encaissé." (barber) instead of failing silently; any other failure on the owner's cash screen shows "Impossible d'enregistrer la vente…" (it showed nothing before).
- Files: `supabase/migrations/058_one_sale_per_visit.sql`, `app/(dashboard)/pos/pos-terminal.tsx`, `app/moi/actions.ts`, `lib/barbershop-fr.ts`. Checked first: no visit has two completed sales.
- Verified: tsc, unit tests, node tests, eslint (no new warning).

## 2026-12-05 — Fake-booking flood guard (SPEC 4.28)

- `/api/book` refuses a new number once the shop got 15 new clients in an hour or 60 in a day, and a known number after 2 online bookings in a day; counted in the database (the old per-connection limit was per server instance on Vercel). One "Réservations inhabituelles" notification per hour to the owner's phone only (`sendPushToBusiness` option `ownerOnly`).
- Files: `lib/barbershop-flood.ts` (+ `tests/unit/barbershop-flood.spec.ts`), `app/api/book/route.ts`, `app/book/[slug]/barber-booking.tsx`, `lib/push.ts`, `lib/barbershop-push.ts`, `lib/barbershop-fr.ts`. No migration.
- Verified: tsc, unit tests (296, 6 new), node tests, check:i18n, eslint (no new warning).

## 2026-12-05 — Pilot rules written down (docs only)

- New `CLAUDE.md` at the root: hard rules for every AI session now that a real shop is live (no production writes, owner's OK before any merge, migrations first and additive, previews share the production database, no secrets), architecture, database rules, definition of done.
- `HANDOFF.md` rewritten for the current state (pilot, hosting, untested features, audit plan, known issues); `STATUS.md` gains 4.23-4.27 and phase 5 marked done; `SPEC.md` sections 4.25-4.27 moved next to 4.24 (text unchanged). No code, no migration.

## 2026-12-05 — "Autre heure" in the late-close question (SPEC 4.19)

- "Malik a fini à quelle heure ?" now offers "Autre heure…" (a time box pre-filled with 10 min ago, any time up to now) instead of the fixed "Il y a 10 min". `customEndMs()` in lib/barbershop-delay.ts (unit-tested), components/barbershop/end-time-sheet.tsx. No migration.

## 2026-12-05 — Owner pre-selected on the booking page (SPEC 4.27)

- The booking page selects the shop's first barber (the owner) by default, listed first; Settings lets the shop pick another barber or "Premier disponible". Migration 057.

## 2026-12-05 — One visit a week; online move requests approved by the shop (SPEC 4.26)

- A known client with a coming visit within 7 days (before or after) can only ask to move it; the new time is held until the owner (or the barber, with the right) accepts or refuses. No answer: the shop's automatic choice (default accept after 2 h, in Settings).
- Same main service within 7 days of a done visit is refused online (call the salon); another service is fine.
- "Mon rendez-vous" shows the request state. Migration 056 (`move_of`, `move_state`, `move_due_at`, `move_auto_action`, `move_auto_minutes`, `decide_move()`).

## 2026-12-05 — Fixed slots: last hour bookable for coupe + soin (SPEC 4.21)

- The last hour (e.g. 19:00 when closing at 20:00) is offered for an overflowing combo (up to 30 min past closing), like every other hour. Longer visits still must end by closing.

## 2026-12-04 — Online booking opening date (SPEC 4.25)

- Settings: "Réservations en ligne à partir du" date. Before it, the booking page announces the opening and only offers days from that date; the server refuses earlier dates. Migration 055 adds `businesses.booking_opens_on`.

## Entry template

```
### YYYY-MM-DD: short title (PR #N, phase X)
- **What changed:** …
- **Where:** files / routes
- **Barbershop vs standard:** how it differs; standard types unaffected because …
- **Data/migrations:** none | file name and what it does
- **Spec section(s):** 4.x
- **Verified:** tsc / check:i18n / tests / viewports checked
- **Notes / follow-ups:** …
```
