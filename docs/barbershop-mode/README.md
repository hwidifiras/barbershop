# Barbershop docs: index

Start with [`/CLAUDE.md`](../../CLAUDE.md) (rules), then [`HANDOFF.md`](./HANDOFF.md) (state + release queue).
Find a topic below, then read only that SPEC section and the code it names. Keep every doc short: a new
topic gets one row here, its "why" in SPEC, its history in CHANGELOG.

| File | Holds | Size rule |
|---|---|---|
| [`HANDOFF.md`](./HANDOFF.md) | Where we are, release queue, audit steps, known debts | ~120 lines; drop finished items |
| [`SPEC.md`](./SPEC.md) | Product rules and decisions, section 4.x per feature | One section per feature, no history |
| [`CHANGELOG.md`](./CHANGELOG.md) | Every change, newest first | ~300 lines, then archive to `changelog/` |
| [`STATUS.md`](./STATUS.md) | Phase table at a glance | Table only |

## Topic → SPEC section → main code

| Topic | SPEC | Main code |
|---|---|---|
| Booking page (client) | 4.9 | `app/book/[slug]/barber-booking.tsx`, `app/api/book/route.ts` |
| Services, supplements, offers | 4.12 | `lib/barbershop-cart.ts`, `components/settings/barbershop-services.tsx` |
| Kridi (pay later) | 4.13 | `app/(dashboard)/crm/` |
| Phone notifications | 4.14 | `lib/push.ts` |
| Recettes, cancel a sale | 4.15, 4.23 | `app/(dashboard)/recettes/` |
| Delay estimate, queue view (2 ✓ rule) | 4.16, 4.17 | `lib/barbershop-delay.ts`, `app/book/[slug]/queue-strip.tsx` |
| Closing reminders, real end time | 4.18, 4.19 | `app/api/cron/barber-nudge/route.ts` |
| Absences, days off | 4.20 | `supabase/migrations/048_time_off.sql` |
| Fixed slots grid | 4.21 | `lib/barbershop-grid.ts` |
| Shop rhythm presets, service sizes | 4.30 | `lib/barbershop-rhythm.ts`, `components/barbershop/rhythm-tabs.tsx` |
| Times as Matin / Après-midi / Soir tabs (option) | 4.31 | `lib/barbershop-slots.ts`, `app/book/[slug]/barber-booking.tsx` |
| Automatic WhatsApp reminders (option, setup, cost) | 4.32 | `lib/barbershop-auto-reminders.ts`, `lib/barbershop-auto-reminders-run.ts` |
| "Ce client a terminé ?" pop-up | 4.33 | `lib/barbershop-close-reminder.ts`, `components/barbershop/close-popup.tsx` |
| Loyal clients (Fidèles) | 4.22 | `supabase/migrations/051_recurring_bookings.sql` |
| Barber logins (`/moi`) | 4.24 | `lib/barber-access.ts`, `lib/barber-actor.ts` |
| Opening date, booking window | 4.25, 4.29 | `app/api/book/route.ts` |
| One visit a week, move requests, tell the client | 4.26 | `lib/barbershop-week-rule.ts`, `lib/barbershop-move.ts`, `components/barbershop/move-requests.tsx` |
| Default barber on the page | 4.27 | `app/book/[slug]/page.tsx` |
| Fake-booking flood guard | 4.28 | `lib/barbershop-flood.ts` |
| Onboarding | 4.8, 4.30 | `app/onboarding/` |
| Test database for previews | CLAUDE.md rule 6 | `HANDOFF.md` §4 |
