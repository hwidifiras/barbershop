# Barbershop mode: changelog

Every pull request that changes behaviour under [`SPEC.md`](./SPEC.md) adds an entry here
in the same PR. Newest first. Keep entries factual: what changed, which files, which
phase, how it was verified, and confirmation that non-barbershop types are unaffected.

## 2026-12-10 — Fixed service categories (SPEC 4.39, SCOPE §6 step S1)

- Owner's decision: categories are picked from a fixed list of 9 (Coupes · Barbe & rasage · Coiffage · Soins visage · Soins cheveux · Couleur · Épilation · Enfants · Mariage & événements), never typed. Réglages → Prestations: a list, required to save; services without one show "À classer".
- Booking page: fixed headings in a fixed order; services not converted yet keep their typed group (a shop with no codes looks exactly as before); an old "Coupes" joins the fixed "Coupes".
- Sign-up starters come sorted into categories.
- Migration **068** `services.category_key` (additive, nullable, checked against the list). **Before merging** (the booking page and Réglages read the column). Applied in barber-test 2026-12-10.
- Files: `lib/barbershop-categories.ts` (+ `tests/unit/barbershop-categories.spec.ts`), `components/settings/barbershop-services.tsx`, `app/book/[slug]/page.tsx`, `app/book/[slug]/barber-booking.tsx`, `app/(dashboard)/settings/page.tsx`, `lib/barbershop-onboarding.ts` (+ test), `lib/barbershop-fr.ts`, `lib/supabase/database.types.ts`.
- Verified: tsc, vitest 440, node tests 42, i18n. Non-barbershop types unaffected (their services form and booking page are not touched; the column stays empty).

## 2026-12-10 — "Non encaissés" page: unpaid visits never vanish (SPEC 4.38)

- Owner's request: "Terminé, pas encaissé" visits stay N days in Aujourd'hui's "À encaisser" box (Réglages → Salon, 2 days by default), then wait on a new page **Non encaissés** (Plus menu, with a count; link under the box) until handled, instead of disappearing after 7 days.
- Second part of the page, **Pas clôturés**: visits of an earlier day nobody marked (still confirmed / pending), with Encaisser / Absent / Annuler (undo on the banner).
- One button "Encaisser" for Terminé visits (the Encaisser sheet covers kridi, Sme77, offert). Owner only.
- Migration **067** `businesses.unpaid_days` (additive, default 2, 1..30; the code uses 2 before it runs). Applied in barber-test 2026-12-10.
- Files: `lib/barbershop-unpaid.ts` (+ tests), `app/(dashboard)/non-encaisses/` (page, list, actions), `barber-today.tsx`, `today-view.tsx`, `app/(dashboard)/layout.tsx`, `components/layout/barber-shell.tsx`, `components/settings/barbershop-shop-card.tsx`, settings page/tabs, `charge-actions.ts` (refreshes the page), `proxy.ts` (route protected), `lib/barbershop-fr.ts`, `database.types.ts`.

## 2026-12-09 — Encaisser sheet: "Sme77" (forgive the rest, no kridi) (SPEC 4.37)

- Owner's request: a **Sme77** checkbox in the owner's Encaisser sheet. It appears only when a lower amount is typed; checked, the missing part is forgiven instead of becoming kridi. Typed 0 + Sme77 = offert. Walk-ins without a client file can now pay less with Sme77.
- The forgiven amount is kept on the sale: migration **066** `transactions.forgiven` (additive, default 0, never negative). Applied in barber-test 2026-12-09; production before publishing #12. Ordinary sales never send the column.
- Files: `lib/barbershop-charge.ts` (`planCharge` `forgive`), `app/(dashboard)/dashboard/charge-actions.ts`, `components/barbershop/charge-sheet.tsx`, `lib/barbershop-fr.ts`, `lib/supabase/database.types.ts`, `supabase/migrations/066_sale_forgiven.sql`, tests in `tests/unit/barbershop-charge.spec.ts` (8 new).

## 2026-12-09 — "Encaisser" sheet for the owner, instead of the full Caisse (SPEC 4.37)

- Aujourd'hui (row, "À encaisser" box, "Ce client a terminé ?") and the Agenda: Encaisser opens a sheet on the same page: client and lines already filled, Total, Montant reçu, Encaisser / Tout en kridi. Owner tools: "Changer la prestation" (started visits only, price recalculated by the server, the visit records what was really done) and "+ Remise". "Ajouter un produit" (full Caisse) only when the products module is on.
- No migration. Server action `app/(dashboard)/dashboard/charge-actions.ts` (owner session, own shop, one sale per visit), maths `lib/barbershop-charge.ts` + `tests/unit/barbershop-charge.spec.ts`, sheet `components/barbershop/charge-sheet.tsx`, `today-view.tsx`, `agenda-view.tsx`, `lib/barbershop-fr.ts`. Barbers' /moi and the full Caisse unchanged.

## 2026-12-09 — Contact numbers: WhatsApp 58 874 825 everywhere, two numbers for calls

- Owner's decision: the official WhatsApp is **+216 58 874 825**; for phone calls both **58 874 825** and **26 19 22 19** are shown (each taps to call).
- Home page footer, Conditions and Confidentialité pages, booking page footer. `lib/brand.ts`: `WHATSAPP_PHONE`, `WHATSAPP_LINK`, `CALL_PHONES` (replace `CONTACT_PHONE`/`CONTACT_WHATSAPP` and `SALES_*`). Test `tests/unit/brand.spec.ts`. No migration.

## 2026-12-09 — Booking page footer: WhatsApp contact for other barbers

- Owner's request (growth): barbers who open a shop's public booking page can contact We Discipline. The footer now reads "Propulsé par H J’aime · We Discipline" and, under it, a small link "Vous êtes barbier ? Le même outil pour votre salon · WhatsApp +216 58 874 825" (owner's sales number, `SALES_PHONE`; the landing/terms pages keep `CONTACT_PHONE`).
- The link opens WhatsApp (`SALES_WHATSAPP`, `lib/brand.ts`) with a ready message that names the shop, so the owner knows which page the contact came from (`makerWhatsAppLink`, test `tests/unit/brand.spec.ts`).
- Small and grey, at the very bottom: it does not get in the way of clients booking. No migration, no database change.
- Files: `lib/brand.ts`, `lib/barbershop-fr.ts`, `app/book/[slug]/barber-booking.tsx`, `barber-booking.module.css`.

## 2026-12-09 — Notification list in the bell: always on, switch removed (SPEC 4.35)

- Owner's decision: the bell list is on for everyone, even people who did not turn on phone notifications. The "Liste des notifications (cloche)" switch is gone from Réglages → Salon; phone-notification taps always go through `/n/<id>`. The **Activer** button in Réglages → Notifications is unchanged.
- Still safe before migration 064: the list only appears once the `shop_events` table exists.
- The bell number also counts what is still **À traiter**: red while something is new, **orange** once all is seen but a move or a closing is still waiting; it goes away only when handled (`bellBadge`, `lib/barbershop-events.ts`, `components/barbershop/alerts-bell.tsx`, tests).
- Files: `lib/shop-events.ts`, `components/settings/barbershop-shop-card.tsx`, `lib/barbershop-fr.ts`, SPEC 4.35, HANDOFF.

## 2026-12-08 — Notification list in the bell, off by default (SPEC 4.35)

- With Réglages → Salon → **Liste des notifications (cloche)** on, the bell shows the last 7 days of phone notifications (new online bookings, move requests, automatic move answers, "Ce client a terminé ?", unusual bookings) with a number for unseen ones. **À traiter** stays on top until really handled (read live from the visit), then shows "Acceptée", "Clôturé", etc.
- Every tap (bell or phone) goes through `/n/<id>`: checks the state at that moment, opens the action screen only if there is still something to do, otherwise the day with "Déjà traité : …". Barbers land on their own screen (fixes a tapped barber notification losing which client it was about). Seen/handled notifications are cleared from the phone's bar.
- **Migration 064** (`shop_events`, `shop_event_reads`, `businesses.notif_center`), server only, additive. Safe either way: before 064 the phone notifications go out as before and the switch stays off.
- Files: `lib/barbershop-events.ts`, `lib/shop-events.ts`, `app/n/[id]/route.ts`, `components/barbershop/bell-actions.ts`, `components/barbershop/alerts-bell.tsx`, `components/barbershop/done-notice.tsx`, `components/layout/header.tsx`, `app/sw.ts`, `app/api/book/route.ts`, `app/api/cron/barber-nudge/route.ts`, `lib/barbershop-move.ts`, `app/moi/page.tsx`, `app/moi/barber-home.tsx`, `app/(dashboard)/dashboard/today-view.tsx`, settings tabs + shop card, `lib/barbershop-fr.ts`, `database.types.ts`, test `barbershop-events.spec.ts`.

## 2026-12-08 — Header bell shows whether this phone gets notifications (SPEC 4.34)

- The bell at the top of the screens was only a link to Réglages → Notifications. It now shows a **red dot** while this phone can receive "Nouveau RDV" but doesn't yet, and a tap opens a small panel to turn notifications on right there (iPhone steps / "blocked" help included). "Pas sur cet appareil" hides the dot on that device. Also on the barber's /moi top bar.
- The Today banner, the settings card and the bell stay in step (re-check after a change and when the app comes back to the screen).
- No migration, no switch. Legacy (non-barbershop) screens keep the old link.
- Files: `components/barbershop/alerts-bell.tsx` (new), `components/layout/shell-mode.tsx` (new), `components/layout/header.tsx`, `app/(dashboard)/layout.tsx`, `app/moi/barber-home.tsx`, `components/settings/push-card.tsx`, `lib/barbershop-push.ts`, `lib/barbershop-fr.ts`, test `barbershop-push.spec.ts`.

## 2026-12-07 — "Ce client a terminé ?" pop-up (SPEC 4.33)

- On the barber's phone (/moi) and on Aujourd'hui: 5 minutes after a visit's planned end, if it is still open, a pop-up asks "Ali a terminé ?" with Terminé / Encaisser / Plus tard (10 min). Keeps the queue, the delay estimate and the takings right.
- **Off by default**: Réglages → Salon → Rappel « Ce client a terminé ? ». **Migration 063** (`businesses.close_popup`, default off). Safe either way: before 063 runs, the switch can't be saved and the pop-up stays off; nothing else is affected.
- Files: `lib/barbershop-close-reminder.ts`, `lib/barbershop-close-popup-flag.ts`, `components/barbershop/close-popup.tsx`, settings page/tabs, shop card, `barber-today.tsx`, `app/moi/page.tsx`, `database.types.ts`, `app/moi/barber-home.tsx`, `app/(dashboard)/dashboard/today-view.tsx`, `lib/barbershop-fr.ts`, test `barbershop-close-reminder.spec.ts`.

## 2026-12-06 — Queue view never shows how many visits are done

- Owner's rule: clients must not count the barber's finished visits (it reveals his takings). The client's "File d'attente aujourd'hui" and the public "En ce moment au salon" now always show 2 ✓ once at least one visit is done (none before; owner changed 3 to 2 the same day), and the "n terminé(s)" text is gone. The server sends only 0 or 2 (`DONE_SHOWN`), so the real number is not in the page data either. Was live for Nouri milano's clients through the phone lookup (delay estimate on).
- Files: `lib/barbershop-delay.ts`, `app/book/[slug]/queue-strip.tsx`, `lib/barbershop-fr.ts`, `tests/unit/barbershop-delay.spec.ts` (1 new test), `SPEC.md` 4.17. No migration. Non-barbershop types unaffected.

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

## Log

### 2026-12-01: public brand is H J'aime by We Discipline
- New French home page, conditions and privacy pages; link preview image, titles, descriptions, sitemap and every visible "Pronto" replaced. Old /es, /fr and /refund pages redirect. `lib/brand.ts` holds the identity. LICENSE keeps the original notice (MIT).
- No migration.

### 2026-12-01: barber logins (SPEC 4.24)
- Owner creates, limits, suspends and deletes barber logins; barbers use /moi with only their own visits.
- **Data/migrations:** 054 (`my_business_ids` owner only; `employees.access_login`, `access_rights`).
- **Verified:** tsc, eslint, unit tests (269), a database check that a non-owner login sees no rows, production build. Not checked: a real barber login on a phone.

### 2026-12-01: small audit items and sign-up protection (batch 5)
- "Reporter" on Today's list; sales history without payment methods for barbershops (cash only); short barber names in the sheets; barbershop Agenda used on computers too.
- Sign-up: hidden honeypot field, names containing links refused, 5 sign-ups per hour per connection; shops that never finished setup have no public booking page.
- No migration.

### 2026-11-30: cancel a sale, safer deletions, loyal-client finishing (batch 4)
- **"Annuler la vente"** in Recettes (SPEC 4.23): `void_sale()` marks the sale refunded, removes its kridi, recalculates the client's totals and puts the visit back to "à encaisser"; refused if that kridi was already partly repaid. The payment screen's rollback now marks the sale refunded (it had no delete right, so the sale stayed).
- **Deleting a barber or service** is refused while it has coming visits or loyal clients. Deleting a client also removes their coming loyal visits.
- **Today** warns about loyal dates "à replacer". Clearer labels on "Rendez-vous fixe".
- **Data/migrations:** 053 (`void_sale`). Not tested against the database (writes from this session are blocked).

### 2026-11-30: misleading and dead controls removed (batch 3)
- Settings: no "Facturation" tab for barbershops (it described a self-hosted install); "Notifications" shows only the phone notifications (email/WhatsApp/bots and automatic messages are not sent yet).
- The bell opens the notification settings; "Ajoutez vos barbiers" opens the Barbiers tab.
- **Where:** `settings/settings-tabs.tsx`, `components/layout/header.tsx`, `dashboard/today-view.tsx`. No migration.

### 2026-11-30: dead ends found in the screen audit (batch 2)
- **Walk-in** ("Client sans RDV") no longer offers an absent barber or a day off.
- **"À encaisser (n)"** on Today: visits marked Terminé but not paid, last 7 days, with Encaisser.
- **Absent / Annuler** can be undone (banner), and "Rétablir le rendez-vous" on the visit (Today and Agenda); refused if the time was taken meanwhile.
- **Fidèles:** a date the client has since booked leaves "À replacer"; a client with a rhythm shows it with "Modifier" instead of "Rendre fidèle".
- **Where:** `dashboard/{barber-today,today-view}.tsx`, `booking/agenda-view.tsx`, `crm/{fideles-view.tsx,[id]/page.tsx}`, `lib/barbershop-fr.ts`. No migration.
- **Verified:** tsc, eslint (no new warnings), tests, production build. Not checked on a phone.

### 2026-11-30: security update and cross-shop reads removed
- **What changed:** Next.js 16.3.2 -> 16.4.6 (critical remote-code-execution advisories) and `npm audit fix`; 0 critical left. Migration 052 removes the public read policies on employees, services and business_hours (any account could read every shop's barbers, phones and emails). The booking page and /api/book read them with the service role. Also added the missing `-- anon:` comment in 050 (grants-rule test).
- **Remaining advisories (high, not changed):** serwist build tools, nodemailer (no email provider configured), xlsx (inventory import/export), zod 3, undici/ws (transitive); they need major upgrades.
- **Verified:** tsc, eslint (no new warnings), unit tests (264), node tests (26), production build.

### 2026-11-30: loyal clients with a repeating visit (SPEC 4.22)
- **What changed:** "Rendre fidèle" on a client, "Fidèles" tab (Modifier / Pause / Arrêter, "À replacer"), badge in Agenda and Aujourd'hui, "Changer cette date et les suivantes".
- **Where:** `supabase/migrations/051_recurring_bookings.sql`, `lib/barbershop-recurring*.ts`, `components/barbershop/{recurring-sheet,make-loyal-button}.tsx`, `app/(dashboard)/crm/*`, `booking/agenda-view.tsx`, `dashboard/{barber-today,today-view}.tsx`, `lib/barbershop-fr.ts`, types.
- **Data/migrations:** 051 (tables, columns, generator, nightly job). Tested in a rolled-back transaction on the live database.
- **Verified:** tsc, eslint (no new warnings), check:i18n, unit tests (264). Not checked: a real week with a real loyal client.

### 2026-11-30: fixed hourly slots for online bookings (SPEC 4.21)
- **What changed:** new switch "Créneaux fixes toutes les heures". When on, online times follow the hourly grid (10:00, 11:00…); 15-min visits alone (barbe, brushing) get x:45; coupe + soin may overflow into the next hour (max 30 min, never twice in a row) without blocking it. The barber's own bookings stay free.
- **Where:** `supabase/migrations/050_fixed_slots.sql`, `lib/barbershop-grid.ts` (+ `tests/unit/barbershop-grid.spec.ts`), `app/book/[slug]/{page.tsx,barber-booking.tsx}`, `app/api/book/route.ts`, `components/settings/barbershop-shop-card.tsx`, `app/(dashboard)/settings/{page.tsx,settings-tabs.tsx}`, `lib/barbershop-fr.ts`, `lib/supabase/database.types.ts`
- **Data/migrations:** 050 adds `businesses.fixed_slots` (default false), `appointments.blocks_until`, `get_booked_slots_grid()`, and updates `check_slot_availability` (conflicts use `coalesce(blocks_until, ends_at)`; moving a visit clears it). Tested first in a rolled-back transaction on the live database (next hour bookable after an overflow, status changes fine, same pair refused without `blocks_until`, Reporter clears it).
- **Verified:** tsc, eslint (no new warnings), check:i18n, unit tests (260, 16 new), production build. Not checked: a real day with the switch on.

### 2026-11-30: shop hours vs. barbers' days off
- **What happened:** Nouri milano never closes; Anoir rests on Wednesday and Yessine on Monday. The sign-up default (Tuesday–Saturday) had left Monday closed for the whole shop, so nobody could book Anoir on Monday, and Settings did not make the difference clear.
- **What changed:** Settings → Salon "Horaires du salon" explains that a closed day closes it for everyone and that a barber's rest day is set in Barbiers; each day lists who rests ("Repos : Yessine H"); closed days say "Salon fermé : aucun barbier ne peut être réservé ce jour-là". In Barbiers, the day-off buttons show the shop's closed days struck through, with a line "Salon fermé ce jour-là : lundi". New shops start open every day.
- **Data:** at the owner's request, Nouri milano's Monday opened 10:00–20:00 (Yessine keeps Monday as his day off).
- **Where:** `app/(dashboard)/settings/settings-tabs.tsx`, `components/settings/barbershop-shop-card.tsx`, `lib/barbershop-onboarding.ts` (+ test), `lib/barbershop-fr.ts`
- **Verified:** tsc, eslint (no new warnings), unit tests, production build.

### 2026-11-30: booking refused after the shop changed its hours (bug)
- **What happened:** a new shop (Nouri milano) changed its hours (09:00–19:00 → 10:00–20:00) while its booking page was open. The page still offered the old times; the server correctly refused the chosen time ("outside opening hours") but the client only saw "Une erreur s'est produite" and the old times stayed on screen.
- **What changed:** when the server refuses a time because of the hours, the page says "Le salon a modifié ses horaires…" (or "Le salon est fermé ce jour-là"), reloads the hours from the server and shows that day's up-to-date times. `/api/book` now logs these refusals (date, time, reason) so the next one is visible in the logs.
- **Where:** `app/book/[slug]/barber-booking.tsx`, `app/api/book/route.ts`, `lib/barbershop-fr.ts`
- **Verified:** tsc, eslint (no new warnings), unit tests, production build; the refusal rule checked against the shop's real hours (09:00 Tuesday valid with the old hours, refused with the new; Monday refused as closed).

### 2026-11-29: Modules tab becomes "Produits" for barbershops
- **What changed:** with the barbershop-only product, Settings' "Modules" tab is renamed "Produits" and shows a single switch, "Je vends des produits" (stock and product sales). The other-business presets (Salon, Boutique, Café, Tous les modules) and the switches for bookings, clients, cash and notifications are hidden; saving always keeps those four on.
- **Where:** `app/(dashboard)/settings/settings-tabs.tsx`, `lib/barbershop-fr.ts`
- **Data/migrations:** none.
- **Verified:** tsc, eslint (no new warnings), production build.

### 2026-11-29: absences, closures and regular days off (SPEC 4.20)
- **What changed:** Agenda "Absence" (whole shop or one barber, days or hours, note); grey blocks in the Agenda and on Aujourd'hui with "Supprimer"; closed days marked in the week view; after saving, the clients already booked are listed with one-tap WhatsApp and Reporter. Settings: weekly day off per barber (L M M J V S D) and the list of absences to come. Booking page, "Nouveau RDV" and "Reporter" no longer offer those times; online bookings in them are refused; "N'importe quel barbier" skips absent barbers.
- **Where:** `supabase/migrations/048_time_off.sql`, `lib/barbershop-absence.ts` (+ `tests/unit/barbershop-absence.spec.ts`), `app/(dashboard)/booking/{absence-sheet.tsx,agenda-view.tsx,barber-agenda.tsx,postpone-sheet.tsx}`, `app/(dashboard)/dashboard/{barber-today.tsx,today-view.tsx}`, `components/settings/{barbershop-shop-card.tsx,upcoming-absences.tsx}`, `app/(dashboard)/settings/{page.tsx,settings-tabs.tsx}`, `app/api/book/route.ts`, `lib/barbershop-fr.ts`, `lib/supabase/database.types.ts`
- **Barbershop vs standard:** the screens are barbershop only. The database rules apply to every shop but change nothing without absences or days off.
- **Data/migrations:** 048 adds `time_off` (RLS per shop), `employees.days_off`, `barber_unavailable()`, and replaces `get_booked_slots` (3-argument version) and `check_slot_availability` with the same signatures. Tested first in a rolled-back transaction on the live database (absence blocks slots, online booking refused, manual allowed, "anyone" goes to the other barber, day off blocks the day, invalid day refused).
- **Verified:** tsc, eslint (no new warnings), check:i18n, unit tests (244, 15 new), production build, screenshot of the Absence sheet at 390 px. Not checked: a real absence with real bookings.
- **Follow-up (migration 049):** `barber_unavailable()` switched to SECURITY INVOKER after the Supabase security advisor flagged it.

### 2026-11-29: barbershop-only product (settings locked)
- **What changed:** `PRODUCT_VERTICAL = 'barbershop'` in `lib/vertical.ts`. Sign-up no longer asks the business type (first step "Votre salon": name + booking link) and the server always creates a barbershop. In barbershop mode, Settings hides "Type d'activité" and the "Mode barbershop" switch. Set the constant to null to bring the multi-type SaaS back; its code is unchanged.
- **Where:** `lib/vertical.ts`, `app/onboarding/{OnboardingWizard.tsx,actions.ts}`, `app/(dashboard)/settings/settings-tabs.tsx`, `messages/fr.json` (2 sign-up texts)
- **Data/migrations:** none. Existing shops keep their type.
- **Verified:** tsc, eslint (no new warnings), check:i18n, production build.

### 2026-11-29: real end time on late taps, delay shown to new bookings (SPEC 4.19)
- **What changed:** Terminé / Encaisser tapped 15+ min after the planned end asks "Malik a fini à quelle heure ?" (on time / 10 min ago / now) so a forgotten tap is not taken for a delay; the "Ce client a terminé ?" notification now opens Today on that visit with this question. The booking page marks today's slots that would start late ("~+45 min") and explains "Votre rendez-vous commencera vers 15:45"; "N'importe quel barbier" goes to the least-delayed free barber. Follows the delay switch.
- **Where:** `lib/barbershop-delay.ts` (+ tests), `components/barbershop/end-time-sheet.tsx` (new), `app/(dashboard)/dashboard/today-view.tsx`, `app/(dashboard)/booking/agenda-view.tsx`, `lib/barbershop-nudge.ts` (+ test), `app/book/[slug]/{page.tsx,barber-booking.tsx,barber-booking.module.css}`, `lib/barbershop-fr.ts`
- **Barbershop vs standard:** barbershop screens only. No migration (`closed_at` exists since 045).
- **Verified:** tsc, eslint (no new warnings), check:i18n, unit tests (229, 9 new + 1 changed), production build, screenshots of the slot tags and the question at 390 px. Not checked: a real late tap and a real booking during a delay.

### 2026-11-29: short barber names in the Agenda and Today
- **What changed:** the Agenda barber filter shows "Firas H" for "Firas Houidi" and "Mohamed AK" for "Mohamed Amine kassis" (first word, then initials), and wraps instead of scrolling sideways. The barber after each appointment in the list uses the same short name. Full name on long-press/hover (title).
- **Where:** `lib/barbershop-name.ts` (+ `tests/unit/barbershop-name.spec.ts`), `app/(dashboard)/booking/agenda-view.tsx`, `app/(dashboard)/dashboard/today-view.tsx` (same chips)
- **Barbershop vs standard:** Agenda is barbershop only. No migration.
- **Verified:** tsc, eslint, unit tests.

### 2026-11-28: reminders to close visits (SPEC 4.18)
- **What changed:** Today shows a gold "Ce client a terminé ?" card with Encaisser / Terminé / Absent on every visit past its end and still open (no sound). A phone notification "Ce client a terminé ?" is sent when a visit is still open 20 min after its end and the same barber's next client is due within 60 min; one per client, at most one per shop every 30 min; tap opens the payment screen.
- **Where:** `app/(dashboard)/dashboard/today-view.tsx`, `lib/barbershop-nudge.ts` (+ `tests/unit/barbershop-nudge.spec.ts`), `app/api/cron/barber-nudge/route.ts`, `supabase/migrations/047_barber_nudge_cron.sql`, `lib/barbershop-fr.ts`
- **Barbershop vs standard:** the endpoint skips non-barbershop shops; Today is barbershop only.
- **Data/migrations:** 047 enables pg_cron and pg_net and schedules `barber-nudge` every 5 min. Vault secret `nudge_cron_secret` and Vercel env `NUDGE_CRON_SECRET` (sensitive, production) created outside the repo. Dedup rows in `notification_log` (`overdue_nudge`/`push`).
- **Verified:** tsc, eslint (no new warnings), check:i18n, unit tests (217, 11 new), production build, endpoint rejects calls without the token, cron job runs and gets 200. Not checked: a real notification on a phone during a real overdue visit.

### 2026-11-28: queue view for clients and on the booking page (SPEC 4.17)
- **What changed:** with the delay switch on, a client checking today's appointment sees "File d'attente aujourd'hui": markers for finished (✓), in the chair (✂), waiting clients and "Vous", plus "2 clients avant vous." / "C'est votre tour !". A second switch (off by default) shows "En ce moment au salon" at the top of the booking page: per barber "En coupe"/"Disponible", delay from 15 min, markers, waiting and finished counts. Counts only, never names. The delay switch's hint now mentions "Terminé" too.
- **Where:** `supabase/migrations/046_public_queue.sql`, `lib/barbershop-delay.ts` (`queueFor`, `queueNow`, + tests), `app/book/[slug]/queue-strip.tsx` (new), `app/book/[slug]/{my-appointments.tsx,page.tsx,barber-booking.tsx,barber-booking.module.css}`, `app/api/book/lookup/route.ts`, `components/settings/barbershop-shop-card.tsx`, `app/(dashboard)/settings/{page.tsx,settings-tabs.tsx}`, `lib/barbershop-fr.ts`, `lib/supabase/database.types.ts`
- **Barbershop vs standard:** barbershop booking page and settings only.
- **Data/migrations:** 046 adds `businesses.show_public_queue` (default false).
- **Verified:** tsc, eslint (no new warnings), check:i18n, unit tests (206, 9 new), production build, screenshots of both views on a 390 px phone screen with sample data. Not checked: a real day with real appointments.

### 2026-11-28: estimated delay for clients (SPEC 4.16)
- **What changed:** a client checking today's appointment on the booking page sees "Retard estimé : environ 20 min. Vous pouvez arriver vers 15:10." when the barber runs 15+ min late; Today shows the barber the same estimate. Computed from the time visits are closed ("Encaisser", "Terminé", "Absent"), stored automatically. Shop switch in Settings, off by default. One-tap WhatsApp warning built but off until after the pilot.
- **Where:** `supabase/migrations/045_delay_estimate.sql`, `lib/barbershop-delay.ts` (+ `tests/unit/barbershop-delay.spec.ts`), `app/api/book/lookup/route.ts`, `app/book/[slug]/my-appointments.tsx` (+ CSS), `app/(dashboard)/dashboard/{barber-today.tsx,today-view.tsx}`, `components/settings/barbershop-shop-card.tsx`, `app/(dashboard)/settings/{page.tsx,settings-tabs.tsx}`, `lib/barbershop-fr.ts`, `lib/supabase/database.types.ts`
- **Barbershop vs standard:** lookup, Today and the switch are barbershop only. The new trigger fills `closed_at` for every business type; nothing reads it outside barbershop mode.
- **Data/migrations:** 045 adds `appointments.closed_at`, `businesses.show_delay_estimate` (default false) and a trigger that sets/clears `closed_at` on status changes. Trigger logic tested in a rolled-back transaction on the live database (Terminé then Encaisser keeps the first time; reopening clears it).
- **Verified:** `tsc --noEmit`, eslint (no new warnings), check:i18n, node (19) and unit (197, 11 new) tests, production build. Not checked: a real client screen with a real delay (needs a live day with the switch on).

### 2026-11-28: "Recettes" replaces the Caisse tab (SPEC 4.15)
- **What changed:** the bottom menu's Caisse tab is now Recettes: takings for today, the week or the month (money received incl. kridi repaid, sales, average per client, kridi given), total kridi owed with a link to the Kridi list, per barber, top services, the period's sales and a link to the full history. "Vente sans RDV" opens the payment screen for a sale with no visit. After "Encaisser" from Today or the Agenda, the payment screen's main button goes back there.
- **Where:** `app/(dashboard)/recettes/{page.tsx,recettes-view.tsx}`, `lib/barbershop-takings.ts` (+ `tests/unit/barbershop-takings.spec.ts`), `components/layout/barber-shell.tsx`, `app/(dashboard)/pos/pos-terminal.tsx`, `app/(dashboard)/dashboard/today-view.tsx`, `app/(dashboard)/booking/agenda-view.tsx`, `proxy.ts` (`/recettes` is a signed-in page), `lib/barbershop-fr.ts`
- **Barbershop vs standard:** menu and page are barbershop only; `/recettes` sends standard businesses to their sales history. The payment screen's after-payment buttons change only in barbershop mode.
- **Data/migrations:** none
- **Verified:** `tsc --noEmit`, eslint (no new warnings), check:i18n, node (18) and unit (186, 10 new) tests, production build. Recettes view with sample sales and empty, at Pixel 7 size with the real menu: no sideways scroll, totals match the sample (15+10+20+12 sold + 5 repaid = 62). Not checked against the real database (needs a signed-in session).

### 2026-11-28: the app is now "H J'aime"
- **What changed:** new name and logo, chosen by the owner (direction 2 of three: a bold H whose crossbar is a brass heart). Browser tab title, installed-app name, home-screen and notification icons, favicon, login/sign-up logo, French tagline ("Agenda, caisse et clients pour barbiers"), "Propulsé par H J'aime" on the booking page, and the French interface texts that said "Pronto". The installed app (generic manifest) now opens on `/dashboard`.
- **Where:** `public/` icons (rendered from `public/icons/icon.svg`), `public/site.webmanifest`, `public/manifest.json`, `components/brand/hjaime-logo.tsx`, `app/(auth)/layout.tsx`, `app/layout.tsx`, `app/book/[slug]/barber-booking.tsx`, `app/offline/page.tsx`, `messages/fr.json`
- **Barbershop vs standard:** the name and icons are the deployment's brand, so every business type on this site sees them; the standard screens' layout and features are unchanged. Not renamed yet (nobody sees them today): email templates, Telegram/Viber bot texts, the calendar-link text, the landing pages and the English/Spanish/Italian/Portuguese texts. The MIT licence line keeps "Pronto".
- **Data/migrations:** none
- **Verified:** `tsc --noEmit`, eslint, check:i18n, node (18) and unit (176) tests, production build; login page on a Pixel 7 screen shows the new logo and name; tab title and manifest checked.

### 2026-11-28: floating buttons above the tab bar, Clients header fixed (SPEC 4.1, 4.5)
- **What changed:** "Nouveau RDV" on the Agenda sat on top of the bottom tab bar (Clients and Plus could not be tapped); it now sits above the bar like "Client sans RDV" on Today. On the Clients phone screen "Ajouter un client" moved out of the header into the same floating spot ("Nouveau client"); computers keep the header button. Root cause of the squashed header: on long pages the shared header shrank below its 56px height inside the scrolling column; it no longer shrinks (shared fix, all pages). Phone side padding of the header is 16px instead of 24px.
- **Where:** `components/layout/header.tsx`, `lib/barbershop-theme.ts` (`FAB_POSITION`, one place for the three floating buttons), `app/(dashboard)/booking/agenda-view.tsx`, `app/(dashboard)/crm/page.tsx`, `app/(dashboard)/dashboard/today-view.tsx`, `lib/barbershop-fr.ts`
- **Barbershop vs standard:** buttons are barbershop screens only. The header fix applies to every business type: same look, it just keeps its height on long pages (and 16px side padding on phones).
- **Data/migrations:** none
- **Verified:** `tsc --noEmit`, eslint (no new warnings), check:i18n, node (18) and unit (176) tests, production build. In Chrome on Pixel 7 and iPhone 14 sizes with the real tab bar and header: each button ends 19px above the bar, every tab is tappable (nothing covers its centre), header 56px on the Clients list (was 29px).

### 2026-11-27: "Nouveau RDV" browser notifications on the barber's phone (SPEC 4.14)
- **What changed:** an online booking sends a notification to every phone of the shop that turned them on (client, services, day and time, barber; tap opens the Agenda on that day). Settings → Notifications has a "Notifications sur ce téléphone" card (activate + automatic test, test again, turn off; iPhone home-screen steps; help when blocked). Today shows a small banner until the phone is set up. The home-screen app is named after the shop and opens on Today. The dashboard layout now reads the shop through the shared memoised `getBusinessForOwner` (one query for the page and its metadata).
- **Where:** `app/sw.ts` (push + click), `app/api/book/route.ts` (sends after the response with `after()`), `lib/push.ts`, `lib/barbershop-push.ts` (+ `tests/unit/barbershop-push.spec.ts`), `app/(dashboard)/settings/push-actions.ts`, `components/settings/push-card.tsx`, `app/(dashboard)/settings/settings-tabs.tsx`, `app/(dashboard)/dashboard/today-view.tsx`, `app/(dashboard)/layout.tsx`, `app/barbershop.webmanifest/route.ts`, `lib/barbershop-fr.ts`, `lib/supabase/database.types.ts`; new dependency `web-push` 3.6.7.
- **Barbershop vs standard:** the card, the banner, the manifest and the send are all behind `isBarbershopMode`; standard shops get no metadata change and no push. The service-worker listeners only act when a push arrives, which only barbershop devices subscribe to.
- **Data/migrations:** `044_push_subscriptions.sql`, new server-only table (RLS on, no grants for anon/authenticated). Env: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`.
- **Verified:** `tsc --noEmit`, eslint (no new warnings), check:i18n, node tests (18) and unit tests (176, 11 new), production build. In Chrome on this machine against the built site: Android card + banner + "Plus tard"; iPhone Safari shows the home-screen steps; blocked state; a "Nouveau RDV" push delivered to the service worker shows the right title, text and link, and the same booking twice replaces instead of stacking. Not checked: subscribing against a real push service and a real phone (needs the keys on Vercel), saving the row in the real database.
- **Notes / follow-ups:** evening summary needs a scheduler; per-barber delivery in phase 5. Icons are still the generic app icons.

### 2026-11-27: one-tap WhatsApp reminders on Today (SPEC 4.2)
- **What changed:** Today has a foldable "Rappels pour demain" list. Each of tomorrow's bookings with a known client has a WhatsApp button that opens a French message already written; the row is then marked "Ouvert". Moving the appointment clears the mark. Also fixed: "Reporter" tried to clear sent reminders from the browser, which has no access to `notification_log`, so it silently did nothing; it now goes through the server.
- **Where:** `app/(dashboard)/dashboard/{reminders-card.tsx,reminder-actions.ts,barber-today.tsx,today-view.tsx}`, `app/(dashboard)/booking/postpone-sheet.tsx`, `lib/barbershop-reminders.ts` (+ `tests/unit/barbershop-reminders.spec.ts`), `lib/barbershop-fr.ts`
- **Barbershop vs standard:** Today and the postpone sheet exist only in barbershop mode.
- **Data/migrations:** none. Marks are `notification_log` rows (type `reminder_manual`, channel `whatsapp`), written by a server action after checking the appointment belongs to the caller's shop.
- **Verified:** `tsc --noEmit`, eslint (existing warnings only), check:i18n, node and unit tests, and the card on a 375px screen with made-up data. Not checked: loading and saving marks against the real database.
- **Notes / follow-ups:** nothing is sent automatically, and "Ouvert" only means WhatsApp was opened. Automatic sending still needs a scheduler and a WhatsApp Business account.

### 2026-11-27: Caisse on the phone (SPEC 4.4)
- **What changed:** bigger service tiles with the most sold first; barbers chosen by tapping a chip; clients searchable by name or number (also beyond the first 200); sales history is a card list on phones with filters folded.
- **Where:** `app/(dashboard)/pos/*`, `lib/barbershop-pos.ts` (+ `tests/unit/barbershop-pos.spec.ts`), `lib/barbershop-fr.ts`
- **Barbershop vs standard:** every change is behind the barbershop check.
- **Data/migrations:** none
- **Verified:** `tsc --noEmit`, eslint, check:i18n, node and unit tests. Not checked in a browser or on a phone.
- **Notes / follow-ups:** the cart is still a tab, not a bottom sheet, and the barber is not preselected from the login (needs phase 5).

### 2026-11-27: reminders name every service; postpone message and button on Today
- **What changed:** scheduled reminders and thank-you messages use the full booking label ("Coupe + Barbe"). After "Reporter", a button opens WhatsApp with the new time written (nothing is sent automatically). The next-client card on Today has "Reporter".
- **Where:** `app/api/cron/notify/route.ts`, `booking/postpone-sheet.tsx`, `booking/agenda-view.tsx`, `dashboard/today-view.tsx`, `lib/barbershop-fr.ts`
- **Barbershop vs standard:** the label comes from `items_summary`, which only barbershop bookings with several services set; the rest is barbershop screens.
- **Data/migrations:** none
- **Verified:** `tsc --noEmit`, eslint, check:i18n, node and unit tests. Not checked in a browser; no reminder was actually sent.

### 2026-11-27: Clients on the phone (SPEC 4.5)
- **What changed:** the phone client list is cards with Call, WhatsApp and "Réserver" (opens the Agenda for that client); the import button is computers only. New client asks name and phone, the rest behind "Plus de détails". The client page shows "Notes de coupe" and coming appointments on top, "Dernières coupes" for done visits, and folds notification links away.
- **Where:** `app/(dashboard)/crm/*`, `app/(dashboard)/booking/*`, `lib/barbershop-fr.ts`
- **Barbershop vs standard:** every change is behind the barbershop check.
- **Data/migrations:** none
- **Verified:** `tsc --noEmit`, eslint, check:i18n, node and unit tests. Not checked in a browser or on a phone.

### 2026-11-27: no error on the first visit when the business is created
- **What changed:** the first visit by an account without a business showed "Something went wrong"; a reload worked. The page re-ran the same query after creating the row, and Next returned the memoized empty result. It now reads the new row by id.
- **Where:** `app/onboarding/page.tsx`
- **Barbershop vs standard:** shared bug fix.
- **Data/migrations:** none
- **Verified:** `tsc --noEmit`, eslint, check:i18n, node and unit tests; error seen in production logs. Not retested in a browser.

### 2026-11-27: fix endless redirect for accounts without a business
- **What changed:** a signed-in user with no business (added from the Supabase dashboard, not through /register) looped dashboard → onboarding → login → dashboard. Onboarding now creates the business and the owner employee, then shows the wizard.
- **Where:** `app/onboarding/page.tsx`, `lib/create-business.ts` (+ `tests/unit/ensure-owner-business.spec.ts`)
- **Barbershop vs standard:** shared bug fix, applies to every business type.
- **Data/migrations:** none
- **Verified:** `tsc --noEmit`, eslint, check:i18n, node and unit tests. Not yet reproduced or retested in a browser.

### 2026-11-27: Products screens, barber photos and mode switch (phase 4c)
- **What changed:** products list shows name, stock and price; new and edit product show name, price (and stock when new) first, the rest behind "Avancé". Barber photos and personal links moved to Barbiers; the "Mode barbershop" switch moved to Modules (when the mode is off it stays on General so it can be turned back on).
- **Where:** `app/(dashboard)/inventory/*`, `app/(dashboard)/settings/settings-tabs.tsx`, `components/settings/barbershop-shop-card.tsx`
- **Barbershop vs standard:** every change is behind `isBarbershopMode`; other types keep the same screens.
- **Data/migrations:** none
- **Spec section(s):** 4.6, 4.7
- **Verified:** `tsc --noEmit`, eslint, check:i18n, node and unit tests. Not checked in a browser or on a phone.

### 2026-11-27: Settings reorganised for barbershops (phase 4b)
- **What changed:** tabs are Salon, Barbiers, Prestations, Notifications, Modules, Facturation, Compte. Behind "Avancé": business email, timezone, currency, type, web address and notification language (Salon); role and email (Barbiers); email sending and Viber (Notifications), with WhatsApp and Telegram first. Modules gets a "Barbershop" preset.
- **Where:** `app/(dashboard)/settings/settings-tabs.tsx`, `lib/barbershop-settings.ts` (+ `tests/unit/barbershop-settings.spec.ts`), `lib/barbershop-fr.ts`
- **Barbershop vs standard:** every change is behind `isBarbershopMode`; other types keep the same order, classes and fields.
- **Data/migrations:** none
- **Spec section(s):** 4.7
- **Verified:** `tsc --noEmit`, eslint, check:i18n, node and unit tests. Not checked in a browser or on a phone.
- **Notes / follow-ups:** barber photos and personal links are still on the Salon tab, and the "Mode barbershop" switch is still in the Salon card; the spec places them under Barbiers and Modules.

### 2026-11-27: barbershop onboarding presets, Products off by default (phase 4a)
- **What changed:** when Barbershop is picked at signup, step 2 offers five starter services to tick (editable price and duration) and asks "Vendez-vous des produits ?". Finishing sets the modules (Products only if answered yes), hours Tuesday to Saturday 09:00-19:00, French notifications, currency TND and timezone Africa/Tunis.
- **Where:** `app/onboarding/*`, `lib/barbershop-onboarding.ts` (+ `tests/unit/barbershop-onboarding.spec.ts`), `lib/barbershop-fr.ts`
- **Barbershop vs standard:** only when the picked type is barbershop and the shop is not yet onboarded; other types keep the single blank service form, and existing shops are not changed.
- **Data/migrations:** none
- **Spec section(s):** 4.8, 4.6, 7
- **Verified:** `tsc --noEmit`, eslint, check:i18n, node and unit tests. Not checked in a browser or on a phone.
- **Notes / follow-ups:** starter prices are placeholders. Currency and timezone are changeable in Settings.

### 2026-11-26: STATUS.md corrected
- **What changed:** 3f is live (PR #18), Reporter added as 3g (PR #21), phases 4, 5 and 6 marked not started (they were listed as "In review").
- **Where:** `docs/barbershop-mode/STATUS.md`
- **Barbershop vs standard:** documentation only.
- **Data/migrations:** none

### 2026-11-26: labelled "Modifier" button on the client page (restores PR #12)
- **What changed:** in barbershop mode the client page shows a labelled **Modifier** button (name, number, notes) instead of only a small pencil icon that was hard to find on a phone.
- **Where:** `app/(dashboard)/crm/[id]/client-detail-view.tsx`, `lib/barbershop-fr.ts`
- **Barbershop vs standard:** gated by the existing `barbershop` prop; other types keep the pencil icon.
- **Data/migrations:** none
- **Spec section(s):** 4.5
- **Verified:** `tsc --noEmit`, eslint, check:i18n, unit tests. Not checked on a phone.

### 2026-11-24: Reporter (postpone) an appointment from the phone Agenda
- **What changed:** a "Reporter" button in the appointment sheet (pending / confirmed only). It opens a sheet: day (next 21 days), barber, a free time. The appointment keeps its client, services, price and length; start, end and barber change. The Agenda then jumps to the new day. Existing 24h / 1h reminder log entries for that appointment are cleared so the new time gets its own reminders. The client is not messaged automatically.
- **Where:** `app/(dashboard)/booking/postpone-sheet.tsx` (new), `agenda-view.tsx`, `lib/barbershop-fr.ts`.
- **Barbershop vs standard:** only in the barbershop phone Agenda; the desktop calendar is unchanged.
- **Data/migrations:** none (the existing slot trigger also checks updates).
- **Verified:** tsc, eslint, check:i18n, 141 unit tests.
- **Notes / follow-ups:** optional WhatsApp/email to the client about the new time; the Today screen's next-client card has no Reporter button yet.

### 2026-11-24: Caisse pilot hardening (after tracing booking to payment in code)
- **What changed:** (1) the Caisse opens on the cart/total when started from an appointment (it opened on the service grid); (2) the sale is linked to its appointment (`transactions.appointment_id`) and the Caisse refuses an appointment that is already paid, cancelled or absent (no double charge from a back button); (3) the appointment's client is always in the client picker (the list is capped at 200); (4) a client who owes cannot be deleted (the ledger would be deleted with them); (5) "Doit X DT" shows in the Agenda list and appointment sheet; (6) the two English leftovers in the barbershop Caisse ("Sales history", "Skip") are French.
- **Where:** `pos/page.tsx`, `pos/pos-terminal.tsx`, `crm/[id]/*`, `booking/barber-agenda.tsx`, `booking/agenda-view.tsx`, `lib/barbershop-fr.ts`.
- **Barbershop vs standard:** all behind the barbershop check (appointment link, guard and picker fix included); other types unchanged.
- **Data/migrations:** none.
- **Verified:** tsc, eslint, check:i18n, 141 unit tests.
- **Notes / follow-ups:** client picker has no search by number; a fully-kridi sale marks the appointment "Payé"; `transactions.amount` keeps 2 decimals while the ledger keeps 3.

### 2026-11-24: Clients and Kridi list (phase 3f)
- **What changed:** a client's page shows the kridi balance, "Encaisser un paiement" (partial allowed, capped at the balance), "Effacer la dette" (with a confirmation) and the last entries. Clients has a Tous / Kridi switch: the Kridi list shows who owes what (biggest first, then oldest), with Call and WhatsApp; the normal list shows "Doit X DT" next to a debtor. The Today revenue tile now counts sales' received money plus repayments, and shows "Kridi donné : X" when kridi was given that day.
- **Where:** `app/(dashboard)/crm/[id]/kridi-panel.tsx` (new), `crm/[id]/page.tsx`, `crm/page.tsx`, `dashboard/barber-today.tsx`, `dashboard/today-view.tsx`, `lib/barbershop-fr.ts`.
- **Barbershop vs standard:** every change is behind the barbershop check; other business types render exactly as before.
- **Data/migrations:** none (uses `client_ledger` from 043).
- **Spec section(s):** 4.13
- **Verified:** tsc, eslint, check:i18n, 141 unit tests.
- **Notes / follow-ups:** phase 5: only the owner may forgive debt (roles). The Clients list is still a table; a phone card list is a later step.

### 2026-11-24: Caisse with kridi (phase 3e)
- **What changed:** in barbershop mode the POS is cash only (card/transfer hidden). For a client with a name and a number, a "Montant reçu" field (default = the total) lets the barber take less; the rest becomes kridi, and "Tout en kridi" sets the received amount to 0. The client's existing debt shows as "Doit X DT". `transactions.amount` stays "money really received" and the full price stays in `items`, so the day's takings only count cash in hand. Kridi needs a connection (hidden offline). If the kridi line cannot be saved, the sale is removed so nothing is half-recorded.
- **Where:** `app/(dashboard)/pos/pos-terminal.tsx`, `lib/kridi.ts` (+ `tests/unit/kridi.spec.ts`), `lib/barbershop-fr.ts`, `lib/supabase/database.types.ts`.
- **Barbershop vs standard:** all changes are behind the `barbershop` prop; other business types keep every payment method and no kridi.
- **Data/migrations:** `043_client_ledger.sql`: new table `client_ledger` (credit / payment / writeoff per client, tenant RLS). Additive only.
- **Spec section(s):** 4.13 (kridi)
- **Verified:** tsc, eslint (only pre-existing warnings), check:i18n, 141 unit tests.
- **Notes / follow-ups:** repaying and forgiving a debt, and the Kridi list, come in 3f (Clients). Until then debt can be created and seen in the Caisse only.

### 2026-11-24: Create an appointment from the phone Agenda (phase 3d)
- **What changed:** a "Nouveau RDV" button on the Agenda day view opens a sheet: service (+ supplements), barber, a free time (same slot rules as the public page, past times hidden), and the client by phone number. A known number brings back the existing client (name shown, not duplicated); a new number plus name creates one. The appointment is `confirmed`, source `manual`, with the price and `appointment_items` like a walk-in.
- **Where:** `app/(dashboard)/booking/new-appointment-sheet.tsx` (new), `agenda-view.tsx`, `barber-agenda.tsx` (also loads services and opening hours), `lib/barbershop-fr.ts`.
- **Barbershop vs standard:** only inside the barbershop phone Agenda; the desktop calendar and other business types are untouched.
- **Data/migrations:** none (the database's slot check still prevents double booking).
- **Spec section(s):** 4.3, 4.5
- **Verified:** tsc, eslint, check:i18n, 132 unit tests.
- **Notes / follow-ups:** moving or postponing an appointment ("Reporter") is not built. STATUS.md: 3c set to live.

### 2026-11-24: Agenda, Jour / Semaine switch (phase 3, part 1 follow-up)
- **What changed:** the phone Agenda has a **Jour | Semaine** switch at the top. **Semaine** is a week list (Monday to Sunday): one row per day with the number of appointments, the first three (time and client name), "+N autres", "Fermé" or "Libre"; today is outlined. Previous/next week by arrows or swipe, "Cette semaine" to come back, and the barber filter applies. Tapping a day opens it in the **Jour** view. Switching back to Jour opens today (or the first day of the week shown). The address is `/booking?v=week&d=YYYY-MM-DD`.
- **Where:** `app/(dashboard)/booking/agenda-view.tsx`, `barber-agenda.tsx`, `page.tsx`, `lib/barbershop-today.ts` (`weekStartYmd`), `lib/barbershop-fr.ts`
- **Barbershop vs standard:** phone barbershop Agenda only; computers keep the existing week table and other business types are unchanged.
- **Data/migrations:** none.
- **Spec section(s):** 4.3
- **Verified:** `tsc --noEmit`, eslint 0 errors, `test:unit` 132 pass (1 new), full `next build` run. Not tested on a phone.
- **Notes:** chosen by the owner over a sideways-scrolling full week table (hard to read and tap on a phone).

### 2026-11-24: phone Agenda, day view (phase 3, part 1: Agenda)
- **What changed:** in barbershop mode, `/booking` shows on phones (below `md`) a **day agenda**: one day as a vertical list (start/end time, client, services, barber, status), previous/next day by arrows or swipe, an "Aujourd'hui" button, a barber filter (chips), "Fermé ce jour" on closed days and a "Voir les annulés" toggle. Tapping an appointment opens a bottom sheet with its details and the actions **Terminé**, **Encaisser** (opens the Caisse with the booking, client, service and barber prefilled), **Confirmer** (pending only), **Absent**, **Annuler**, plus **Appeler** and **WhatsApp** for the client. Past days work too; bookings past their end time show "À clôturer". The screen refreshes every minute and when the app comes back to the front. The date is the `?d=YYYY-MM-DD` parameter (shareable, default today).
- **Where:** `app/(dashboard)/booking/page.tsx`, `barber-agenda.tsx` (server), `agenda-view.tsx` (client), `lib/barbershop-today.ts` (`isYmd`, `addDaysYmd`), `lib/phone.ts` (`whatsappNumber`), `lib/barbershop-fr.ts`
- **Barbershop vs standard:** gated by `isBarbershopMode`; from `md` up barbershops keep the existing week calendar, and every other business type keeps the calendar on all screen sizes, unchanged.
- **Data/migrations:** none (existing `appointments`, `employees`, `business_hours`).
- **Spec section(s):** 4.3 (day agenda, barber filter, detail sheet with status actions and Charge)
- **Verified:** `tsc --noEmit`, eslint 0 errors, `test:unit` 131 pass (3 new), full `next build` OK. Not tested on a phone.
- **Not in this PR (next, part 1b):** creating an appointment from the agenda (bottom sheet: client by number, service, barber, free time) and "Reporter" (parked idea). Then Caisse with kridi, then Clients.

### 2026-11-24: "do I already have an appointment?" on the booking page (phase 3b)
- **What changed:** on the public barbershop booking page, (1) as soon as the visitor has typed the **8th digit** of their number (any spelling, or a complete international number) a notice appears under the phone field, "Vous avez déjà un rendez-vous cette semaine", with no button to press; tapping it shows the day, time and barber; (2) a link **"Possédez-vous déjà un rendez-vous ?"** at the top right opens a sheet where the visitor enters only their number and sees their appointment(s) for the week. Only upcoming (not past), pending or confirmed appointments in the next 7 days count. It never blocks a booking.
- **Privacy rules:** the new endpoint `POST /api/book/lookup` returns only the start time and barber name of the number's own upcoming appointments (max 3): no client name, service, price or contact details. An unknown number and a number with nothing booked answer the same way. Rate limited to 20 calls / 10 min per IP and 10 calls / 10 min per number. Barbershop mode only (404 otherwise).
- **Where:** `app/api/book/lookup/route.ts`, `app/book/[slug]/my-appointments.tsx`, `barber-booking.tsx` and `.module.css`, `lib/phone.ts` (`lookupKey`), `lib/barbershop-fr.ts`
- **Barbershop vs standard:** barbershop booking page and endpoint only; the standard booking page is untouched.
- **Data/migrations:** none (uses `clients.phone_key` from migration 042).
- **Spec section(s):** 4.9, 4.5
- **Verified:** `tsc --noEmit`, eslint 0 errors, `test:unit` 128 pass (2 new for `lookupKey`), full `next build` OK. Not tested on a phone.
- **Notes / follow-ups:** the rate limiter is per server instance (see `lib/rate-limit.ts`), so it is a brake, not a hard cap.

### 2026-11-24: client identity = normalised phone number (phase 3 prep)
- **What changed:** one phone number = one client. New `lib/phone.ts` (`normalizePhone`, `samePhone`, `formatPhone`) turns every spelling (`50 300 200`, `503 00 200`, `+216 50 300 200`, `21650300200`, `0021650300200`) into `50300200`. Online booking, the walk-in sheet, POS "save as client" and the new-client form now find the client by that key and reuse the record instead of creating a duplicate (the new-client form shows "Ce numéro appartient déjà à …" with a link). In the client page, changing a number to one used by another client is refused. A booking no longer overwrites the name the barber stored. The Clients search finds a client by name or any part (3+ digits) of the number in any spelling, and shows numbers as `50 300 200`.
- **Where:** `lib/phone.ts`, `lib/client-identity.ts`, `app/api/book/route.ts`, `app/(dashboard)/dashboard/today-view.tsx`, `app/(dashboard)/pos/*`, `app/(dashboard)/crm/page.tsx`, `crm/new/*`, `crm/[id]/*`, `lib/barbershop-fr.ts`, `lib/supabase/database.types.ts`
- **Barbershop vs standard:** every behaviour change is gated by `isBarbershopMode`; other business types keep exact-text phone matching and the booking name update. The only shared change is the Clients search no longer breaks on `,` `(` `)` `%` `*` characters in the search box.
- **Data/migrations:** `042_client_phone_key.sql` adds the function `normalize_phone(text)` and a computed, indexed column `clients.phone_key`. Additive only: no existing phone or client is modified or merged; the index is not unique because a shop may already hold duplicates. **Apply before deploying this code** (the code selects `phone_key`).
- **Spec section(s):** 4.5
- **Verified:** `tsc --noEmit` clean; eslint 0 errors; `npm run test:unit` 126 pass (6 new for the normaliser); `npm test` 16 pass; `check:i18n` OK. The SQL function was run on a throwaway local Postgres 16 with 14 spellings and gives the same keys as the TypeScript version.
- **Notes / follow-ups:** CSV import (hidden in barbershop mode) still dedups on exact text. Duplicates that already exist are not merged (manual merge to come). Next: the "you already have an appointment this week" hint on the booking page and the "Possédez-vous déjà un rendez-vous ?" lookup (needs a rate-limited public endpoint and the privacy rules agreed with the owner).

### 2026-11-23: Audit fixes for phase 2 (branch `fix/barbershop-today-audit`)
- **What changed:**
  1. **Auto-refresh:** the Today list re-syncs when the server sends new data, and refreshes every minute and on returning to the tab (not while the barber is saving). Online bookings and changes from another phone now appear without reloading.
  2. **Overdue bookings:** unfinished bookings whose time has passed show **À clôturer**, leave the "restants" count, and a banner opens the first one; the tile and the next-client card no longer contradict each other.
  3. **Walk-ins with supplements:** the walk-in sheet offers supplements with the booking page's rules ("Inclus", single-choice groups), saves price, duration and `appointment_items`, and the estimate uses the total duration. If the lines cannot be saved the booking is deleted so no under-priced booking is left behind.
  4. **Empty state:** with no services the walk-in sheet explains and links to Settings → Prestations.
  - Smaller: cancelled bookings hidden behind "Voir les annulés (n)"; Escape closes the walk-in sheet and the "Plus" menu; the status page no longer says phase 2 is "in review".
- **Where:** `app/(dashboard)/dashboard/{today-view,barber-today}.tsx`, `components/layout/barber-shell.tsx`, `lib/barbershop-today.ts` (`isOverdue`, `countDoneRemaining(..., nowMs)`), `lib/barbershop-fr.ts`.
- **Barbershop vs standard:** barbershop mode only; no change for other business types.
- **Data/migrations:** none.
- **Spec section(s):** 4.2 (new rows and decisions-log entry)
- **Verified:** `tsc` clean; unit tests 120 pass (2 new for overdue counting); `npm test` 15 pass; `check:i18n` OK; lint 0 errors; full `next build` OK. **21 checks in headless Chrome at 390 px** with a temporary preview page (not committed): overdue banner and labels, counts, cancelled toggle, auto-refresh with no page reload, walk-in supplements (included item, single-choice replacement, total 115 TND / 100 min), Escape on both sheets, no-services hint and link, no sideways scroll, no script errors.
- **Notes / follow-ups:** component-level automated tests are still missing (only the calculation helpers are unit-tested; the screens are checked in a browser). Phase 3 (Agenda, Caisse, Clients) next.


### 2026-11-23: Phase 2 — phone navigation bar and "Today" screen (branch `feat/barbershop-today-shell`)
- **What changed:**
  - **Shell:** bottom tab bar on phones (Aujourd'hui · Agenda · Caisse · Clients · Plus) with a slim top bar; relabelled dark sidebar on desktop (adds Produits when the module is on); "Plus" sheet with Produits, Partager mon lien, Réglages, Se déconnecter. The dashboard language is switched to French once and the switcher is hidden.
  - **Today** replaces the dashboard for barbershops: barber filter chips; strip with done/remaining and the day's revenue; low-stock chip (only when Products is on and something is low); **next-client card** (En cours / countdown) with Terminé, Encaisser (opens the POS prefilled) and Absent; the day's timeline with tap-to-expand actions; **Client sans RDV** button and sheet (service, barber or first free, optional name/phone, next free time shown, booked as a normal appointment); a "Pour bien démarrer" checklist (barbers, hours, link); and the booking-link card.
  - Booking page: barber name cards are wider (long names no longer split mid-word), the supplements screen label says "+ 2 suppl.", and an included supplement no longer says "Inclus" twice.
- **Where:** `components/layout/barber-shell.tsx`, `app/(dashboard)/layout.tsx`, `app/(dashboard)/dashboard/{page,barber-today,today-view}.tsx`, `lib/barbershop-today.ts`, `lib/barbershop-fr.ts`, `app/book/[slug]/barber-booking.{tsx,module.css}`.
- **Barbershop vs standard:** `layout.tsx` and `dashboard/page.tsx` branch on `isBarbershopMode`; every other type keeps the existing sidebar and dashboard unchanged.
- **Data/migrations:** none. Walk-ins and status changes use existing tables (`appointments`, `clients`).
- **Spec section(s):** 4.1, 4.2 (and the decisions log)
- **Verified:** `tsc` clean; unit tests 118 pass (17 new for the shop's local day incl. daylight saving, next appointment, counts, next free time); `npm test` 15 pass; `check:i18n` OK; lint 0 errors; full `next build` OK. **Also checked in a real browser at 390 px and 1280 px** with a temporary preview page (not committed): no sideways scrolling, no script errors, walk-in estimate correct (11:10 → 11:30 with the free barber), and the supplement rules (Inclus, single-choice group, totals) behave on screen.
- **Notes / follow-ups:** "Plus" does not yet show the small Pronto mark. Reminder messages still name only the main service. The Calendar, Caisse and Clients screens keep their current layouts until phase 3.


### 2026-11-23: Phase 1c — no contradictions between services (branch `feat/barbershop-service-conflicts`)
- **What changed:**
  - **Inclut déjà** on a main service: its supplements show as "Inclus ✓" and cannot be added again; the service card on the booking page says "Inclut : barbe".
  - **Un seul choix avec** (group) on supplements: only one per group (tapping another replaces it); independent supplements combine freely.
  - **Supplements on top of an offer** (package price + extras); items already in or included by the offer cannot be added.
  - Settings → Prestations: chips for "Inclut déjà", a group selector for supplements, badges in the list, and a duplicate-name warning.
  - `/api/book` enforces the rules (`supplement_included`, `supplement_conflict`) in addition to the screen.
- **Where:** `lib/barbershop-cart.ts` (rules + `includedIdsOf`, `addOnsFor`, `toggleAddOn`), `app/api/book/route.ts`, `app/book/[slug]/{page,barber-booking}.tsx` + css, `components/settings/barbershop-services.tsx`, `app/(dashboard)/settings/{page,settings-tabs}.tsx`, `lib/barbershop-fr.ts`, `lib/supabase/database.types.ts`.
- **Barbershop vs standard:** barbershop mode only; the two new fields default to "none", so existing services behave exactly as before.
- **Data/migrations:** `041_service_includes_and_groups.sql`: `services.includes uuid[] default '{}'`, `services.exclusive_group text`. Additive. **Apply before deploying.**
- **Spec section(s):** 4.12 (rules, offers)
- **Verified:** `tsc` clean; unit tests 101 pass (14 new for includes, groups, offer + supplements, toggle behaviour); `npm test` 15 pass; `check:i18n` OK; lint 0 errors; full `next build` OK.
- **Notes / follow-ups:** "Inclut" names only services that are online-bookable. Scheduled reminders still name only the main service.


### 2026-11-23: Phase 1b — smart services: supplements, online switch, offers (branch `feat/barbershop-smart-services`)
- **What changed:**
  - Services have a type (main / supplement) and, for supplements, "Réservable seul" (per supplement).
  - Per-service **En ligne** switch: hides the service from the public page and `/api/book` only; POS and calendar still show it; existing bookings unchanged.
  - **Offers**: package price for several services, optional period, all barbers or chosen barbers; shown with the regular price struck through.
  - Public booking page: offers section, optional "Ajouter un supplément ?" step with running total, price/duration summed, date strip respects an offer's period.
  - `/api/book` computes price, duration and all rules itself (`lib/barbershop-cart.ts`) and stores the lines.
  - Calendar and confirmation messages show the combined label; POS "Charger" loads all lines and the package discount.
  - Settings → Services (barbershops): new screen for all of the above.
- **Where:** `lib/barbershop-cart.ts`, `app/api/book/route.ts`, `app/api/email/confirm/route.ts`, `app/book/[slug]/{page,barber-booking}.tsx` + css, `components/settings/barbershop-services.tsx`, `app/(dashboard)/settings/{page,settings-tabs}.tsx`, `app/(dashboard)/booking/{page,booking-calendar}.tsx`, `app/(dashboard)/pos/{page,pos-terminal}.tsx`, `lib/barbershop-fr.ts`, `lib/supabase/database.types.ts`.
- **Barbershop vs standard:** all new behaviour is gated by `isBarbershopMode`. Standard types keep the unchanged booking form and Services tab; `/api/book` ignores `extraServiceIds`/`offerId` for them; calendar/POS/confirmation changes only act when a booking has the new fields (null for standard bookings).
- **Data/migrations:** `040_barbershop_services_offers.sql`: `services.kind/bookable_alone/bookable_online`, tables `offers` and `appointment_items` (RLS via `my_business_ids()` + explicit grants), `appointments.offer_id/items_summary`. Additive; defaults leave existing rows unchanged. **Apply before deploying.**
- **Spec section(s):** 4.12 (and a correction to 4.11 about the existing access rules)
- **Verified:** `tsc` clean; unit tests 87 pass (21 new for pricing/rules: supplements, alone/with-main, hidden services, offer period and barbers, three-decimal prices); `npm test` 14 pass incl. the grants rule for 040; `check:i18n` OK; lint 0 errors; full `next build` OK.
- **Notes / follow-ups:** reminder messages sent by the scheduled job still name only the main service (confirmation messages are updated). Chair emoji and "available barber" badge skipped by decision.


### 2026-11-23: Phase 1 — barbershop public booking link (branch `feat/barbershop-booking-link`)
- **What changed:**
  - New phone-first, dark, French-only booking page for barbershops: barber photo cards (or "Premier disponible") + services grouped by category on screen 1; swipeable 14-day strip, "Prochain créneau" shortcut and Matin/Après-midi/Soir slot groups on screen 2; name + phone only, summary and a sticky confirm button on screen 3; confirmation with add-to-calendar, Maps, call and WhatsApp.
  - Deep links `?b=<barberId>` and `?s=<serviceId>` on the public link.
  - "Any barber" now offers a time when at least one barber is free (availability is checked per barber).
  - Online-booking on/off switch (walk-in-only shops): the public page shows a "réservation en ligne indisponible" notice and `/api/book` refuses with 403.
  - Settings → General (barbershops only): booking link + copy, QR code (download), per-barber links, barber photo upload, online-booking switch, and the "Mode barbershop" escape-hatch switch (stays visible when the mode is off).
- **Where:** `app/book/[slug]/page.tsx` (branch), `app/book/[slug]/barber-booking.tsx` + `.module.css`, `lib/vertical.ts`, `lib/barbershop-slots.ts`, `lib/barbershop-theme.ts`, `lib/barbershop-fr.ts`, `app/api/book/route.ts` (flag check), `app/api/employees/[id]/avatar/route.ts`, `components/settings/barbershop-shop-card.tsx`, `app/(dashboard)/settings/{page,settings-tabs}.tsx`, `lib/supabase/database.types.ts`, `package.json` (`qrcode`).
- **Barbershop vs standard:** the branch is `isBarbershopMode(business)` (type `barbershop` unless `barbershop_mode` overrides). Every other type renders the unchanged `PublicBookingForm`; the settings card and the `/api/book` flag check apply only in barbershop mode. The existing `booking-form.tsx` is not edited.
- **Data/migrations:** `039_barbershop_mode.sql` adds `businesses.barbershop_mode boolean null` and `businesses.online_booking_enabled boolean not null default true` (additive, no new grants). Storage bucket `logos` (public, 2 MB) created in the production project; photos are stored under `<businessId>/barbers/`.
- **Spec section(s):** 3, 4.7 (partial), 4.9, 4.10 (dial 1), 8
- **Verified:** `tsc --noEmit` clean; `npm run test:unit` 66 pass (17 new: mode selection, slot maths incl. breaks, overlaps, timezone, lead time, any-barber union, day parts, accent colour); `npm test` 13 pass; `check:i18n` OK; full `next build` OK.
- **Notes / follow-ups:** apply migration 039 BEFORE deploying this code (the public page and `/api/book` select the new columns). Manual device checks still to be done (see PR description). Barber photos need the `logos` bucket. Per-barber hours/services and the walk-in button come in later phases.


### 2026-11-23: client answers recorded (phase 0, docs only)
- **What changed:** spec now covers the universal walk-in/appointment model (4.10), team-access foundations (4.11), French-only, cash-only, and RTL after team access; phases re-ordered (5 = team access, 6 = RTL and extras).
- **Where:** `docs/barbershop-mode/SPEC.md` (3, 4.4, 4.7, 4.9, 4.10, 4.11, 9, 11, 12)
- **Barbershop vs standard:** no code change.
- **Spec section(s):** as listed

### 2026-11-23: Products default recorded (phase 0, docs only)
- **What changed:** spec records that Products is off by default for barbershops and can be re-enabled.
- **Where:** `docs/barbershop-mode/SPEC.md` (4.6, 7, 12)
- **Barbershop vs standard:** no code change.
- **Spec section(s):** 4.6, 7, 12

### 2026-11-23: spec drafted (phase 0, docs only)
- **What changed:** added `docs/barbershop-mode/SPEC.md` and this changelog.
- **Where:** `docs/barbershop-mode/`
- **Barbershop vs standard:** no code changes; nothing user-visible.
- **Data/migrations:** none
- **Spec section(s):** all
- **Verified:** n/a (documentation)
- **Notes / follow-ups:** awaiting approval of the matrix in section 4 and answers to section 11.

### Context (already shipped, not part of this spec)
- #3 French localization (merged). #4 self-hosted fonts (open at time of writing; enables the barbershop display font without
  a build-time Google dependency).
