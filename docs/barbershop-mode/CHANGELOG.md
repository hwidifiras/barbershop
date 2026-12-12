# Barbershop mode: changelog

Every pull request that changes behaviour under [`SPEC.md`](./SPEC.md) adds an entry here
in the same PR. Newest first. Keep entries factual: what changed, which files, which
phase, how it was verified, and confirmation that non-barbershop types are unaffected.

## 2026-12-12 — Legal centre v2 (privacy, terms, cookies, DPA, mentions légales) — live

- Owner asked for professional, SaaS-style legal pages. New shared layout `components/legal/legal-page.tsx`: hero band, tabs
  between the 5 documents, "En bref" summary, sticky table of contents (phone: folding "Sommaire"), numbered sections with
  anchors, tables, company card (Cloud SoluSoft, matricule fiscal 1954894LAM000 in `LEGAL.rne`).
- `/privacy` expanded (21 sections, Google Limited Use, data used to improve the Service in aggregated form), `/terms`
  expanded into full CGU (24 sections), new `/cookies` and `/dpa` (Accord de traitement des données), `/mentions-legales` redone.
- Hosting providers no longer named (owner's choice): "infrastructure cloud, Union européenne (Irlande)".
- Footer links: Cookies added. No migration.

## 2026-12-12 — Legal pages for Google verification — live (superseded by v2)

- `/privacy` rewritten (two roles salon / We Discipline, data, Google sign-in with Limited Use statement, sub-processors
  Vercel + Supabase in Ireland + Resend, retention, security, cookies, rights under loi organique 2004-63, INPDP).
- `/terms` rewritten (accounts, salon responsible for its clients' data, bookings are salon ↔ client, forbidden use,
  intellectual property, liability limited to 12 months of fees, Tunisian law, Tunis courts).
- New `/mentions-legales` (publisher, hosts, intellectual property). Home page: "Qui sommes-nous" + footer link.
- `lib/brand.ts` `LEGAL` (e-mail, legal form, address, RNE): empty = not shown; the owner fills it.
- No migration.

## 2026-12-11 — Release: manual WhatsApp messages (SPEC 4.43, N14); migration 071 applied

- Réglages → Salon → "Messages WhatsApp à la main" (off by default). When on: message picker (Confirmation · Rappel ·
  Retard · Message libre) on Agenda and `/moi` visits; "Nouvelles réservations à confirmer" on Aujourd'hui and `/moi`;
  "Rappels pour demain" on `/moi`; Clients page WhatsApp opens with "Bonjour {prénom}, ".
- Migration `071_wa_manual.sql` (additive): `businesses.wa_manual boolean not null default false`. Applied in barber-test.
- New: `lib/barbershop-wa-manual.ts`, `lib/barbershop-wa-actions.ts`, `components/barbershop/wa-picker.tsx`,
  `wa-list-card.tsx`. Changed: Aujourd'hui (`barber-today.tsx`, `today-view.tsx`), Agenda (`barber-agenda.tsx`,
  `agenda-view.tsx`), `/moi` (`page.tsx`, `barber-home.tsx`), Clients (`crm/page.tsx`), Réglages (shop card, settings
  page/tabs), `barbershop-fr.ts`, `database.types.ts`.
- Tests: `barbershop-wa-manual.spec.ts` (5).

## 2026-12-11 — Release: extras offered after each main service (SPEC 4.42); migration 070 applied

- A main service can stop offering some extras online (Dali: no Protéine pro after Barbe). Réglages → Prestations →
  Plus d'options → "Extras proposés en ligne avec cette prestation"; all on by default.
- Migration `070_hidden_addons.sql` (additive): `services.hidden_addons uuid[] not null default '{}'`. Applied in
  barber-test 2026-12-11, in production by the owner 2026-12-11 before the code (verified: 24 services, 0 hidden).
- Files: `lib/barbershop-cart.ts`, `app/api/book/route.ts`, `app/book/[slug]/page.tsx`, `barber-booking.tsx`,
  `components/settings/barbershop-services.tsx`, settings page/tabs (type), `lib/barbershop-fr.ts`, `database.types.ts`.
- Tests: 4 new in `barbershop-cart.spec.ts` (nothing hidden = same extras as before; offers unaffected).

## 2026-12-11 — Release: "Avec temps de pose" (SPEC 4.41, SCOPE S3)

- Published at the owner's "S3 and now" (daytime, owner's choice). Migration 069 was run by the owner earlier the same
  day and checked. Off by default: no shop has a pose until the owner sets one in Réglages.

- A service can have work / pose / finish (protéine 15 / 45 / 30). During the pose the barber is free: online booking,
  the database lock, the Agenda / Aujourd'hui / /moi free times and the delay estimate only count the work parts.
- Migration `069_pose_time.sql` (additive): pose columns on `services` and `appointments`, `appt_work_overlap()`,
  `check_slot_availability()` (pose follows a moved visit), `get_booked_slots(_grid)` split a pose visit in two.
  Applied in barber-test 2026-12-11 after a rolled-back rehearsal (12 barber-days: busy times identical without poses).
- Files: `lib/barbershop-pose.ts` (new), `lib/barbershop-grid.ts`, `lib/barbershop-slots.ts`, `lib/barbershop-delay.ts`,
  `app/api/book/route.ts`, `app/api/book/lookup/route.ts`, `app/book/[slug]/page.tsx`, `barber-booking.tsx`,
  `components/settings/barbershop-services.tsx`, settings page/tabs (type only), Agenda (`agenda-view`, `barber-agenda`,
  `new-appointment-sheet`), Aujourd'hui (`today-view`, `barber-today`), /moi (`page`, `barber-home`, `actions`),
  `lib/barbershop-fr.ts`, `database.types.ts`.
- Tests: `barbershop-pose.spec.ts` (23); all existing tests unchanged and passing. Services without a pose: same results.

## 2026-12-11 — Release: Push B (#3 #4 #6 #7 #8) + S2

- Published together at the owner's "publish" (night of 2026-12-10/11): 060 grants (#3), shop rhythm presets with
  durations from the rhythm (#4, SPEC 4.30), times as tabs option, off (#6, SPEC 4.31), automatic WhatsApp reminders,
  off (#7, SPEC 4.32), the close pop-up switch can now be saved (#8, migration 063), service type in one question (S2,
  SPEC 4.40).
- **Not in this release** (still on test only): #2 tell the client after a move answer (needs its switch) and #11
  WhatsApp messages to clients (waits for Nouri milano's Meta account, migration 065 not run in production). Built as
  `release/push-b-s2` = `release/tonight` with those two reverted.
- Migrations 059, 060, 061, 062, 063 run by the owner in production first (all additive; empty rhythm = the "1 heure"
  rule Nouri milano and Daly coiff already use). Checks: tsc, vitest 421, node tests 41, i18n; preview at 390 px: online
  times on the copies of both real shops identical to the tested preview, S2 Réglages tests passed.

## 2026-12-10 — Service type in one question (SPEC 4.40, SCOPE §6 step S2)

- Réglages → Prestations: "Comment le client le réserve ?" Prestation de base / Extra ou seul / Extra seulement replaces
  "Principale / Supplément" + "Réservable seul". Same columns (`kind`, `bookable_alone`), **no migration**, booking pages
  unchanged. Extras may last 15 min in any rhythm preset. "Inclut déjà" / "Un seul choix" under "Plus d'options". Extra
  turned base → removed from others' "Inclut déjà". Warning when "Extra seulement" services have no base.
- Files: `lib/barbershop-service-type.ts` (new) + tests, `components/settings/barbershop-services.tsx`,
  `components/barbershop/duration-sizes.tsx` ("Court" name for the extra 15 min), `lib/barbershop-fr.ts`.
- Needs the rhythm sizes (Push B): publish with or after Push B. Non-barbershop screens untouched.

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

## 2026-12-09 — Contact numbers: WhatsApp 58 874 825 everywhere, two numbers for calls

- Owner's decision: the official WhatsApp is **+216 58 874 825**; for phone calls both **58 874 825** and **26 19 22 19** are shown (each taps to call).
- Home page footer, Conditions and Confidentialité pages, booking page footer. `lib/brand.ts`: `WHATSAPP_PHONE`, `WHATSAPP_LINK`, `CALL_PHONES` (replace `CONTACT_PHONE`/`CONTACT_WHATSAPP` and `SALES_*`). Test `tests/unit/brand.spec.ts`. No migration.

## 2026-12-09 — Booking page footer: WhatsApp contact for other barbers

- Owner's request (growth): barbers who open a shop's public booking page can contact We Discipline. The footer now reads "Propulsé par H J’aime · We Discipline" and, under it, a small link "Vous êtes barbier ? Le même outil pour votre salon · WhatsApp +216 58 874 825" (owner's sales number, `SALES_PHONE`; the landing/terms pages keep `CONTACT_PHONE`).
- The link opens WhatsApp (`SALES_WHATSAPP`, `lib/brand.ts`) with a ready message that names the shop, so the owner knows which page the contact came from (`makerWhatsAppLink`, test `tests/unit/brand.spec.ts`).
- Small and grey, at the very bottom: it does not get in the way of clients booking. No migration, no database change.
- Files: `lib/brand.ts`, `lib/barbershop-fr.ts`, `app/book/[slug]/barber-booking.tsx`, `barber-booking.module.css`.

## 2026-12-09 — "Encaisser" sheet for the owner, instead of the full Caisse (SPEC 4.37)

- Aujourd'hui (row, "À encaisser" box, "Ce client a terminé ?") and the Agenda: Encaisser opens a sheet on the same page: client and lines already filled, Total, Montant reçu, Encaisser / Tout en kridi. Owner tools: "Changer la prestation" (started visits only, price recalculated by the server, the visit records what was really done) and "+ Remise". "Ajouter un produit" (full Caisse) only when the products module is on.
- No migration. Server action `app/(dashboard)/dashboard/charge-actions.ts` (owner session, own shop, one sale per visit), maths `lib/barbershop-charge.ts` + `tests/unit/barbershop-charge.spec.ts`, sheet `components/barbershop/charge-sheet.tsx`, `today-view.tsx`, `agenda-view.tsx`, `lib/barbershop-fr.ts`. Barbers' /moi and the full Caisse unchanged.

## 2026-12-09 — Notification list in the bell: always on, switch removed (SPEC 4.35)

- Owner's decision: the bell list is on for everyone, even people who did not turn on phone notifications. The "Liste des notifications (cloche)" switch is gone from Réglages → Salon; phone-notification taps always go through `/n/<id>`. The **Activer** button in Réglages → Notifications is unchanged.
- Still safe before migration 064: the list only appears once the `shop_events` table exists.
- The bell number also counts what is still **À traiter**: red while something is new, **orange** once all is seen but a move or a closing is still waiting; it goes away only when handled (`bellBadge`, `lib/barbershop-events.ts`, `components/barbershop/alerts-bell.tsx`, tests).
- Files: `lib/shop-events.ts`, `components/settings/barbershop-shop-card.tsx`, `lib/barbershop-fr.ts`, SPEC 4.35, HANDOFF.

## 2026-12-09 — WhatsApp messages to clients, off by default (SPEC 4.36)

- Réglages → Notifications → **WhatsApp : messages aux clients**: connect the salon's own number (Meta), main switch, modes Essentiel / Complet / Marketing ciblé, one switch per message (confirmation, move accepted/refused, cancellation, reminder X h before, big delay, "Revenez"), monthly budget with usage bar, spam protection with "Reprendre", test send, last messages.
- Booking page: two opt-in boxes (never pre-ticked) when the shop has WhatsApp on.
- Webhook `/api/wa/hook/<shop id>` (signed by Meta): delivered/read/failed, 131026 → "injoignable", STOP → no marketing, quality warnings → automatic pause; other replies go to the owner's phone.
- **Migration 065** (`wa_messages`, `businesses.wa_*`, `meta_app_secret`, `clients.wa_*`), server only, additive. Must run before this code (the older evening reminder reads `wa_enabled`).
- Files: `lib/barbershop-wa.ts`, `lib/barbershop-wa-run.ts`, `lib/barbershop-wa-sign.ts`, `app/api/wa/hook/[businessId]/route.ts`, `components/settings/whatsapp-card.tsx`, `components/settings/whatsapp-actions.ts`, settings tabs, `app/book/[slug]/page.tsx`, `barber-booking.tsx`, `app/api/book/route.ts`, `app/api/cron/barber-nudge/route.ts`, `app/moi/actions.ts`, `app/(dashboard)/dashboard/move-actions.ts`, `lib/barbershop-auto-reminders-run.ts`, `lib/barbershop-fr.ts`, `database.types.ts`; test `barbershop-wa.spec.ts` (28 tests). Non-barbershop shops unaffected (owner-only card in barbershop mode, runner filters barbershop shops).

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

Older entries (up to 2026-12-01): [`changelog/until-2026-12-01.md`](./changelog/until-2026-12-01.md). When this file
passes ~300 lines, move the oldest month to `changelog/` the same way and link it here.

## 2026-12-06 — Automatic WhatsApp reminders, ready but off (SPEC 4.32)

- The 5-minute job can send a WhatsApp reminder the evening before (18:00–21:00 shop time) from the salon's own WhatsApp Business number. Off for every shop: the switch only appears once a salon's WhatsApp Business account is set up. One message per visit at most; visits already reminded by hand are skipped; a failed send is left to the barber. Setup steps and costs are in SPEC 4.32.
- **Migration 062** (`businesses.auto_reminders`, additive, default off): must run in production **before** this code (Settings page reads it).
- Files: `lib/barbershop-auto-reminders.ts`, `lib/barbershop-auto-reminders-run.ts`, `lib/whatsapp.ts`, `app/api/cron/barber-nudge/route.ts`, `barber-today.tsx`, shop card, settings page/tabs, `lib/barbershop-fr.ts`, `database.types.ts`, test `barbershop-auto-reminders.spec.ts`.

## 2026-12-06 — Times as tabs on the booking page (option, SPEC 4.31)

- New switch in Réglages → Salon, **Heures en onglets**, off by default: the client taps Matin, Après-midi or Soir and sees only those times. Off = the page is unchanged.
- The "En ce moment au salon" hint no longer says it shows how many clients are done (the 2 ✓ rule, SPEC 4.17).
- **Migration 061** (`businesses.time_tabs`, additive, default off): must run in production **before** this code, or the booking page fails to load.
- Files: `lib/barbershop-slots.ts`, `app/book/[slug]/barber-booking.tsx` (+ CSS), `app/book/[slug]/page.tsx`, `components/settings/barbershop-shop-card.tsx`, settings page/tabs, `lib/barbershop-fr.ts`, `database.types.ts`, test `barbershop-time-tabs.spec.ts`.

## 2026-12-06 — Docs: topic index, release queue, changelog archive

- New `README.md` (topic → SPEC section → main code), `HANDOFF.md` §0 release queue + the day's decisions, entries up to 2026-12-01 moved to `changelog/until-2026-12-01.md` (this file was 500+ lines). `CLAUDE.md`: Claude may run SQL in `barber-test`; pointers to the index. No code change.
## 2026-12-06 — Shop rhythm: page left open after a rhythm change

- Found while testing the preview: a booking page opened before the owner switched the rhythm kept offering the old times; the server refused them ("off_grid") and the page offered the same times again. `/api/book` now answers `grid_changed` for an off-grid time, and the page shows "Le salon vient de changer ses horaires en ligne. Choisissez à nouveau votre heure." and reloads the shop's rules.
- Files: `app/api/book/route.ts`, `app/book/[slug]/barber-booking.tsx`, `lib/barbershop-fr.ts`, `SPEC.md` 4.30. No migration.

## 2026-12-06 — Shop rhythm, step C: durations follow the rhythm

- With a preset, a service duration is picked from buttons instead of typed: **1 heure** Court 15 / Soin 30 / Long 45, **30 min** 30 / 60 / 90, **20 min** 20 / 40 / 60. Libre keeps typing. Settings → Services refuses a duration that does not fit and marks such services "(hors rythme)"; nothing is changed by itself. First setup: choosing a rhythm sets the starter durations (1 heure: coupe 45, barbe 15). Nouri milano's services all fit 1 heure: no "hors rythme" for him.
- Files: `lib/barbershop-rhythm.ts` (`sizesFor`, `fitsRhythm`, `starterDuration`), `components/barbershop/duration-sizes.tsx` (new), `components/settings/barbershop-services.tsx`, `components/settings/barbershop-shop-card.tsx` (refresh after a rhythm change), `app/(dashboard)/settings/settings-tabs.tsx`, `app/onboarding/BarbershopServicesStep.tsx`, `OnboardingWizard.tsx`, `lib/barbershop-fr.ts`, `tests/unit/barbershop-rhythm.spec.ts` (3 new tests), `SPEC.md` 4.30. Needs migration 059. Non-barbershop types unaffected.

## 2026-12-06 — Shop rhythm, step B: "Rythme du salon" tabs

- Settings → Salon: the "Créneaux fixes toutes les heures" switch becomes four tabs, **1 heure / 30 min / 20 min / Libre**, each with its description and an example morning (computed by the real grid rules). Saving is immediate. First setup: the same tabs on the services step, 1 heure preselected. Nouri milano (grid on, no rhythm stored) shows "1 heure": nothing changes for him.
- Files: `components/barbershop/rhythm-tabs.tsx` (new), `components/settings/barbershop-shop-card.tsx`, `app/(dashboard)/settings/page.tsx` + `settings-tabs.tsx` (pass `rhythm`), `app/onboarding/BarbershopServicesStep.tsx`, `OnboardingWizard.tsx`, `actions.ts` (choice checked on the server), `lib/barbershop-rhythm.ts` (`choiceOf`, `patchFor`), `lib/barbershop-grid.ts` (`gridExample`), `lib/barbershop-fr.ts`, `tests/unit/barbershop-rhythm.spec.ts` (3 new tests), `SPEC.md` 4.30. Needs migration 059 (step A). Non-barbershop types unaffected.

## 2026-12-06 — Shop rhythm, step A (SPEC 4.30)

- The fixed-slot grid (4.21) now reads a **rhythm** (slot / express / overflow minutes) instead of fixed 60 / 15 / 30: the shop's (`businesses.rhythm`) or a barber's own (`employees.rhythm`, hidden), else the old numbers. No visible change: no shop has a rhythm yet.
- Migration **059** (two nullable jsonb columns). Files: `lib/barbershop-rhythm.ts` (new), `lib/barbershop-grid.ts`, `app/api/book/route.ts`, `app/book/[slug]/page.tsx`, `app/book/[slug]/barber-booking.tsx`, `lib/supabase/database.types.ts`, `tests/unit/barbershop-rhythm.spec.ts` (new, 6 tests; the existing grid tests pass unchanged).
## 2026-12-06 — Migration 060: server access to time off and loyal-client tables

- `048_time_off.sql` and `051_recurring_bookings.sql` granted their tables to `authenticated` only. Production works thanks to older default grants, but a database built from the migrations (the new test database) refused every online booking ("permission denied for table time_off"). `060_service_role_grants.sql` grants them to `service_role`. Grant only: no-op in production (checked read-only: it already has them). Already applied in `barber-test`.
- Noted for the audit, not changed: in production `anon` also holds old default grants on `time_off`, `recurring_bookings`, `recurring_skips`, `offers`, `appointment_items`; RLS (tenant policies) blocks it, so no data is exposed.
## 2026-12-06 — Tell the client after a move answer (WhatsApp or SMS)

- Accepting or refusing a move request sent nothing to the client (he had to check "Mon rendez-vous" himself; a real client nearly missed his new time). After Accepter / Refuser, the card now shows **WhatsApp** and **SMS** buttons with the message already written; SMS covers numbers without WhatsApp. Nothing is sent without the barber's tap, no paid service. Owner's Aujourd'hui and the barber's /moi.
- Files: `components/barbershop/move-requests.tsx`, `lib/phone.ts` (`tellLinks`), `lib/barbershop-fr.ts`, `app/moi/page.tsx`, `app/(dashboard)/dashboard/barber-today.tsx`, `tests/unit/phone.spec.ts` (2 new tests), `SPEC.md` 4.26. No migration. Non-barbershop types unaffected.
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
