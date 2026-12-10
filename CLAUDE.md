# CLAUDE.md: rules for every AI session in this repository

**H J'aime by We Discipline** (company: Cloud SoluSoft). A barbershop booking / cash / client app, forked
from the open-source "Pronto". **It is in production with a real paying-pilot shop** (Nouri milano, slug
`anoirmadhioub`, since 2026-11-30): real clients book online every day. Treat every change as a change to
someone's livelihood.

Start every session with: `git status` (another AI session may work in this folder; never discard changes
you did not make), `git pull origin main`, then read `docs/barbershop-mode/HANDOFF.md`.

## 1. Hard rules (never break, never "just this once")

1. **Nothing reaches production without the owner's explicit OK.** Every push to `main` deploys
   we-discipline.com within a minute. Work on a branch (`feat/…`, `fix/…`, `docs/…`), never on `main`.
   Commit, push, merge and deploy only when the owner says so.
2. **Never write to the production database** (Supabase project `eextoprujackxitzdhpg`, "barber-managment")
   from a session: no INSERT/UPDATE/DELETE, no test bookings, no "cleanup". Read-only queries are fine.
   The owner runs write SQL himself in the Supabase SQL editor; give him a guarded script (checks first,
   refuses if the data is not what you expect).
3. **Never touch real shop data**: `anoirmadhioub` (live pilot) and `k6` (owner's own shop). Test on a
   demo shop or locally. Never create bookings in a real shop, not even "to check".
4. **Database migrations go live before the code that reads them**, with the owner's OK, and must be
   additive and idempotent (`if not exists`, new columns nullable or with a default). No `drop`, no
   rename, no type change on a column the live code reads, in the same release. Test risky SQL inside
   `begin; … rollback;` first.
5. **No secrets in the repository.** `.env*` stays out of git. Never print, log or paste keys, passwords
   or connection strings (not in chat, commits, docs or test output).
6. **Preview deployments use the test database** `barber-test` (`bkttylirsxgqmivgppgg`), production uses
   `barber-managment`. Test write flows on a preview, never on we-discipline.com. Never point Preview
   settings back at production, and never add scheduled jobs (pg_cron) to `barber-test`: they would call the
   live site. Every new migration runs in `barber-test` first (Claude may run SQL there itself, owner's decision
   2026-12-06; check first that it is the test project), then in production (owner runs it).
7. **No `next build` on the owner's PC** (low memory). Use `npx tsc --noEmit` and the tests locally; let
   Vercel's preview build check the build.
8. **Report in plain, simple language.** The owner is not very technical: say what changes for the shop,
   what could break, and what you need from him. Warn *before* anything risky, never after.

## 2. Architecture you must respect

- **Stack:** Next.js 16 App Router (React server components + server actions), Supabase (Postgres + RLS +
  Auth + pg_cron), Vercel (region `dub1`), Vitest + `node --test`.
- **Barbershop mode** is the product. `PRODUCT_VERTICAL = 'barbershop'` in `lib/vertical.ts`; barbershop
  behaviour stays behind `isBarbershopMode(business)` so the original multi-business code keeps working.
- **French only** for the barbershop interface: every visible string goes in `lib/barbershop-fr.ts`.
  `messages/*.json` (next-intl) serves the legacy screens; `npm run check:i18n` checks them.
- **The server decides** prices, durations, availability and rules (`lib/barbershop-cart.ts`,
  `lib/barbershop-grid.ts`, `lib/barbershop-week-rule.ts`, `app/api/book/route.ts`). The browser only
  displays. Never trust a price, a time or a shop id coming from the browser.
- **Three Supabase clients** (`lib/supabase/`):
  - `client.ts` (browser) and `server.ts` (server, user's session): RLS applies. Prefer these.
  - `service.ts` → `createServiceClient()`: **bypasses RLS**. Server-only. Every query with it must
    filter by a `business_id` that the server itself resolved from the signed-in user (or from the
    public slug), never from a request body. A missing filter leaks one shop's clients to another.
- **Who is acting:** owner = `businesses.owner_id`; barber logins = `employees.user_id` with
  `access_rights` (`lib/barber-access.ts`, `lib/barber-actor.ts`). Barbers have **no direct database
  access** (`my_business_ids()` returns owner shops only); every barber screen (`/moi`) goes through
  server code that checks the barber's own shop and rights.
- **Scheduled jobs (pg_cron):** `barber-nudge` every 5 min calls `/api/cron/barber-nudge` (closing
  reminders, move-request auto-answers); `recurring-bookings` nightly generates loyal-client visits.
  A bug there runs every 5 minutes on real data: test the logic in unit tests first.
- **Time zones:** shops have `businesses.timezone` (Nouri milano: `Africa/Tunis`). Vercel runs in UTC.
  Always compute "today", hours and slots in the shop's time zone.

## 3. Database rules

- Migrations: `supabase/migrations/NNN_name.sql`, next number after the highest file. One purpose per file.
- Every new table/view in `public`: RLS on + explicit `grant` in the same file; any grant to `anon` carries
  a `-- anon: <why>` comment (`tests/migration-grants-rule.test.js` enforces it).
- `security definer` functions: `set search_path = public`, check the caller's shop inside
  (`my_business_ids()`), and `revoke … from public, anon` unless the public page needs it.
- After a schema change, update `lib/supabase/database.types.ts` by hand (no local Supabase).

## 4. Definition of done (every change)

1. `npx tsc --noEmit`, `npx vitest run`, `npm test` (set `TELEGRAM_WEBHOOK_SECRET=x`), `npm run check:i18n`.
2. New rules or maths get a unit test in `tests/unit/`.
3. `docs/barbershop-mode/CHANGELOG.md` entry in the same commit; SPEC section for new behaviour;
   STATUS/HANDOFF if the state changed.
4. Phone first: check at 390 px wide. The barbers use phones (one iPhone home-screen app, Android).
5. Tell the owner: files changed, migration needed (yes/no, applied before merge), what to test on the
   live site afterwards, and how to roll back (Vercel "Instant Rollback" to the previous deployment).

## 5. Where things are written

| What | Where |
|---|---|
| Rules for AI sessions (this file) | `CLAUDE.md` |
| Topic index: SPEC section + code per feature | `docs/barbershop-mode/README.md` |
| Current state, priorities, known risks | `docs/barbershop-mode/HANDOFF.md` | (§0 release queue)
| Phase table at a glance | `docs/barbershop-mode/STATUS.md` |
| Product behaviour, decisions (the "why") | `docs/barbershop-mode/SPEC.md` |
| Every change, newest first | `docs/barbershop-mode/CHANGELOG.md` (older: `changelog/`) |
| Original Pronto docs (legacy, not barbershop) | `README.md`, `CONTRIBUTING.md`, `docs/README.*.md` |

## 6. Known traps

- Large files that break easily: `app/(dashboard)/settings/settings-tabs.tsx` (1,500+ lines),
  `today-view.tsx`, `booking-calendar.tsx`, `pos-terminal.tsx`, `app/book/[slug]/barber-booking.tsx`.
  Change them in small, separate steps.
- Free plans (Vercel Hobby, Supabase Free): no Supabase backups (a daily copy runs on the owner's PC),
  Vercel runtime logs kept only ~1 hour. Diagnose booking problems with Supabase `edge_logs`.
- Legacy Pronto features still deployed (Telegram, Viber, email, inventory, billing) are not used by
  barbershops; do not extend them without asking.
- Supabase MCP write calls from a session are often auto-cancelled (no approval prompt): that is the
  rule working, not a bug to route around.
