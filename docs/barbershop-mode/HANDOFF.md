# Barbershop mode: handoff (2026-12-06)

Read [`/CLAUDE.md`](../../CLAUDE.md) (the rules) first, then this file. [`README.md`](./README.md) indexes every
topic (SPEC section + code); read only what the task needs.

## 0. Release queue (publish together, late at night, owner's decision 2026-12-06)

### Where things stand (updated 2026-12-09)

**Live on Anoir's shop (production, published 2026-12-07 ~07:30 Tunis, main `9219682`):**
- #1 2 ✓: clients never see how many visits are done. **On.**
- #8 "Ce client a terminé ?" pop-up: code live, **off** (switch in Réglages → Salon). Migration 063 given to the
  owner; until it runs the switch cannot be saved (stays off, nothing breaks).
- #9 bell = "are notifications on for this phone?" and #10 notification list in the bell, **always on**, number
  red for new / orange while something is still "À traiter" (published alone 2026-12-09 morning, owner's request,
  main `8474623`). Migration **064 applied in production 2026-12-09 ~07:13** (owner), list active.
- Booking page footer: "Vous êtes barbier ? Le même outil pour votre salon · WhatsApp +216 58 874 825" (owner's
  sales number, message names the shop). Published alone 2026-12-09 evening, owner's request, main `343c8e2`, no
  migration. Then (main `b242f51`): WhatsApp is 58 874 825 everywhere (home, Conditions, Confidentialité); for
  calls both 58 874 825 and 26 19 22 19 are shown (`lib/brand.ts`).
- #12 Encaisser sheet with Sme77 + #13 Non encaissés page: **published 2026-12-10 ~08:20 Tunis** (owner's request,
  main `0237154`). Migrations **066 + 067 applied in production 2026-12-10 ~08:16** (owner).

- **S1 fixed service categories** (SPEC 4.39, SCOPE.md §6): **published 2026-12-10 ~21:40 Tunis**, alone, owner's
  request (main `3c029e2`). Migration **068** applied by the owner first; then his sorting script put Nouri milano's and
  Daly coiff's 14 services into the 9 categories (only headings changed; cards, prices, times checked identical on the
  live pages). Undo script kept in `~/barbershop-test-db/scripts-publish/S1-2-annuler-si-besoin.sql` (owner's PC).
- **Daly coiff** (`jaziridali13`, Dali, 2nd real shop, created 2026-12-10): never write to it, same as Nouri milano.

- **Push B + S2: published 2026-12-11 night** (owner's "publish"): #3 grants (060), #4 rhythm presets (059), #6 time
  tabs off (061), #7 automatic reminders off (062), #8 switch now saveable (063), S2 service type in one question
  (SPEC 4.40). Migrations 059–063 run by the owner first. Every shop keeps its rhythm: empty = "1 heure" (same grid as
  before).

**Still on test only (`release/tonight`): #2 (needs its switch) and #11 WhatsApp (065, waits for Meta).** S3 "Avec temps de pose" (SPEC 4.41) **live 2026-12-11** (069 applied first); off until a service gets a pose in Réglages. EX "Extras proposés en ligne" per main service (SPEC 4.42) **live 2026-12-11** (070 applied first); nothing hidden until a shop greys out an extra. Older notes below
describe items that are now live (#3 #4 #6 #7 #8 #12 #13):

**On test only (`release/tonight`, demo shop), waiting for the owner's "publish":**
- #2 tell the client after a move answer (no switch yet: needs one before it can go live, owner wants new things off).
- #3 grants 060 · #4 rhythm presets (059) · #6 times as tabs, off (061) · #7 automatic WhatsApp reminders, off (062).
- #11 WhatsApp messages to clients, **off** by default (065, SPEC 4.36): own Meta number per salon, confirmation /
  move answers / cancellation / reminder / delay / "Revenez", opt-in boxes on the booking page, spam protection
  (automatic pause, STOP), monthly budget + usage bar. Tested on the test database with Meta's free test number;
  Nouri milano's own Meta account to be connected next (owner, 2026-12-10).
- #12 "Encaisser" sheet for the owner on Aujourd'hui and the Agenda instead of the full Caisse (SPEC 4.37, no
  migration, no switch: it replaces the old page): client and lines filled, Montant reçu, Tout en kridi; owner tools
  "Changer la prestation" (started visits) and "+ Remise". Tested at 390 px on the demo shop 2026-12-09.
  + **Sme77** checkbox (owner, 2026-12-09): a typed lower amount is forgiven instead of kridi; typed 0 = offert;
  amount kept in `transactions.forgiven` (**migration 066**, applied in barber-test).
- #13 "Non encaissés" page (SPEC 4.38, **migration 067**, applied in barber-test): "À encaisser" keeps the last N days
  (Réglages → Salon, 2 by default), older unpaid "Terminé" visits wait on the page (Plus menu, with a count) with
  Encaisser; second part "Pas clôturés" (earlier days still confirmed) with Encaisser / Absent / Annuler. Owner only.
- Next, in order (owner's list 2026-12-09, one at a time): owner
  changes the service of a booking (freed time not reopened online); owner edits after the fact; client marks.
  Later: actions history + monthly report to download
  (`shop_events` is the base); "Mon rendez-vous" 1-minute re-check; Settings hydration warning #418.

Migrations for the next publish, in order, all additive, owner runs them in production first:
065 only (#11). (070 done 2026-12-11 ahead of EX's code; 069 done 2026-12-11 ahead of S3's code; 059–063 done 2026-12-11; 064 done 2026-12-09; 066 + 067 + 068 done 2026-12-10.)

Anoir uses the app all day: nothing goes live by day. Each branch is pushed, checked and tried on a preview
(test database, demo shop `demo`); the owner says "publish" for the batch. Order matters:

| # | Branch | What | Migration |
|---|---|---|---|
| 1 | `fix/queue-hide-done-count` | Finished visits never counted: always 2 ✓ (SPEC 4.17) | — |
| 2 | `fix/move-tell-client` | WhatsApp / SMS buttons after a move answer (SPEC 4.26) | — |
| 3 | `fix/migration-service-role-grants` | Grants the migrations were missing (no-op in production) | 060 |
| 4 | `feat/shop-rhythm` | Rhythm presets A + B + C (SPEC 4.30) | **059 before merging** |
| 5 | `docs/release-queue` | This index, release queue, changelog archive | — |
| 6 | `feat/time-tabs` | Times as Matin / Après-midi / Soir tabs, option off by default (SPEC 4.31); public queue hint fixed | **061 before merging** |
| 7 | `feat/auto-reminders` | Automatic WhatsApp reminders, ready but off for every shop (SPEC 4.32) | **062 before merging** |
| 8 | `feat/close-popup` | "Ce client a terminé ?" pop-up on /moi and Aujourd'hui, off by default (SPEC 4.33) | 063 (safe if late) |
| 9 | `feat/alerts-bell` | Header bell: red dot while this phone doesn't get notifications, tap to turn them on (SPEC 4.34). Step B | — |
| 10 | `feat/notif-center` | Notification list in the bell, always on (no switch); every tap checks the state at that moment (SPEC 4.35) | 064 (safe if late: list hidden) |
| 11 | `feat/whatsapp` | WhatsApp messages to clients, off by default; own number per salon, spam protection, budget (SPEC 4.36) | **065 before merging** |
| 12 | `feat/encaisser-sheet` | Owner's Encaisser sheet instead of the full Caisse, with Sme77 (SPEC 4.37) | **066 before merging** |
| 13 | `feat/unpaid-page` | "Non encaissés" page + "Pas clôturés", delay setting (SPEC 4.38) | 067 (safe if late: 2 days) |
| 14 | `feat/service-categories` | Fixed service categories (SPEC 4.39) — **live 2026-12-10** | 068 ✓ |

**`release/tonight` merges 1-13 together**: its preview is the reference of what production will be (the owner
tests there, not on the single-branch previews). A fix made later goes on its branch, then is merged into
`release/tonight` again.

Steps: owner runs 059, 060, 061, 062, 063, 065, 066, 067 in production (all additive; the code reads 059/061/062, so they must be live first) → squash-merge `release/tonight` into `main` → check `/book/anoirmadhioub` shows "Nouri milano" and Settings →
Salon shows "1 heure" for him. Rollback: Vercel Instant Rollback. More fixes may join the queue before tonight.

**Decisions of 2026-12-06:** clients never see how many visits are done (2 ✓ whatever the number) · the client is
told about a move answer by the barber's tap (WhatsApp, or SMS for numbers without WhatsApp), no paid service ·
one rhythm per shop, per-barber rhythm stored but hidden (step D later) · 1 heure preselected at first setup ·
Claude runs SQL in `barber-test` itself; production SQL stays the owner's · time tabs only as a Settings
option, off by default · automatic WhatsApp reminders built but switched on only for a salon that asks and has
its own WhatsApp Business number (cost and setup in SPEC 4.32); SMS reminders not offered (too expensive).

## 1. Where we are

- **In production with a real pilot shop.** Nouri milano (slug `anoirmadhioub`, owner Anoir, Africa/Tunis,
  2 barbers: Anoir off Wednesday, Yessine off Monday, shop open every day 10:00-20:00). Online bookings
  since 2026-12-04; loyal clients' repeating visits generated up to late February.
- **Brand:** "H J'aime by We Discipline", company Cloud SoluSoft, site we-discipline.com (`lib/brand.ts`).
- **Hosting:** Vercel project `barbershop-nqnu` (ignore the project `barbershop`), function region
  `dub1`. Supabase project `barber-managment` (`eextoprujackxitzdhpg`, eu-west-1, Postgres 17).
  Both on **free plans**; the owner upgrades at the first payment (Vercel Pro first: Hobby forbids
  commercial use and can be disabled without notice).
- **Migrations applied:** up to `058_one_sale_per_visit.sql`. `main` is at the SPEC 4.19 "Autre heure" commit.
- **Backups:** Supabase Free has none. A daily copy runs on the owner's PC (`~/barbershop-backups/`,
  03:30 + hourly catch-up, last 30 kept), first verified copy 2026-12-05. Not yet copied off the PC.

## 2. Live features (details in SPEC, history in CHANGELOG)

Booking page (barbers, supplements, offers, fixed hourly slots, opening date, owner pre-selected, one visit
a week + move requests, delay and queue view) · Aujourd'hui (walk-ins, closing reminders, "à encaisser",
move-request answers) · Agenda (day/week, new appointment, Reporter, absences) · Clients (one phone = one
client, kridi, loyal clients "Fidèles") · Recettes (takings, cancel a sale) · phone notifications ·
barber logins (`/moi`) · Settings reorganised for barbershops · sign-up spam protection.

## 3. Live but never used for real (check with the pilot, carefully)

| Feature | SPEC | What to watch |
|---|---|---|
| Move requests / one visit a week | 4.26 | A loyal client booking online meets the "already have an appointment" window; auto-accept after 2 h by the cron |
| Barber logins | 4.24 | A real barber on his own phone; he must see only his shop and his rights |
| Cancel a sale | 4.23 | First real use on a wrong sale |
| Fixed hourly slots | 4.21 | On for Nouri milano (shows as "1 heure" once 4.30 is live) |
| iPhone notifications | 4.14 | Only the home-screen app receives them |
| Delay estimate / queue | 4.16-4.17 | Only as good as the barbers' taps |

## 4. Pilot audit (started 2026-12-05; the owner approves each step)

1. ✅ Backups working on the owner's PC.
2. ✅ `CLAUDE.md` + this handoff refreshed.
3. Security review done 2026-12-05 (shop isolation, barber screens, cron and legacy endpoints are sound).
   Fixes one by one, by severity: ✅ flood guard (SPEC 4.28) · ✅ one sale per visit (058) · ✅ booking window
   (SPEC 4.29) · ✅ booking barber checked · ✅ separate test database for previews (`barber-test`) · ✅ browser
   security headers · ✅ no SVG logos · ✅ barber password rules. All 8 done 2026-12-06. Kept by decision:
   "Mon rendez-vous" shows time + barber for a number.

**Test database (since 2026-12-06):** Vercel **Preview** builds use the Supabase project `barber-test`
(`bkttylirsxgqmivgppgg`, Free, eu-west-1); **Production** uses `barber-managment`. Preview has its own
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. `barber-test` was
built from `supabase/migrations/` **without the scheduled jobs** (007, 047 and the cron lines of 051 skipped), so
it never calls the live site. New migrations: run them in `barber-test` too (first), then in production.
It starts empty: create a demo account on a preview to test. Free projects pause after 7 days unused; restore
from the Supabase dashboard. Preview push notifications still share production's VAPID keys (harmless).
4. Real-use test plan for section 3.
5. Performance: real page timings; 17 unindexed foreign keys and one RLS policy re-evaluating `auth.uid()`
   per row (Supabase advisor). Fine at today's volume (14 MB).
6. Clean-up: split the large files (CLAUDE.md §6); legacy Pronto code (Telegram, Viber, email, billing).
7. UX review: booking page and barber screens.
8. Go-to-market plan.

## 5. Known issues and debts

- Supabase advisor: leaked-password protection off; `pg_net` in schema `public`; `security definer`
  functions callable by signed-in users (they check the shop inside; reviewed 2026-12-05).
- Booking confirmation emails and automatic WhatsApp messages are not sent (no provider configured);
  reminders are one-tap WhatsApp from the barber's phone.
- `/api/cron/notify` (legacy) has no scheduler. Scheduled reminder messages would name only the main service.
- Vercel keeps runtime logs ~1 hour on Hobby: use Supabase `edge_logs` to trace `/api/book`.
- Vercel stores a `DATABASE_URL` the running app does not use (only `scripts/migrate.js`).
- GitHub Actions "Lint & Build" fails for an account reason; Vercel's build is the check.
- Two spam accounts from before the sign-up protection (pages already return 404); deletion script given
  to the owner.

## 6. How we work

- The owner decides; Claude proposes, warns before risk, and reports in plain language.
- Branch → checks (CLAUDE.md §4) → owner's OK → migration first (owner runs it) → merge → check live.
- Without the GitHub connector: squash-merge with git after the owner's OK; Vercel deploys `main`.
