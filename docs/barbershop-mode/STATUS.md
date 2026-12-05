# Barbershop mode: status at a glance

Rules: [`/CLAUDE.md`](../../CLAUDE.md) · Latest handoff: [`HANDOFF.md`](./HANDOFF.md) (2026-12-05) · Full plan: [`SPEC.md`](./SPEC.md) · Every change: [`CHANGELOG.md`](./CHANGELOG.md)

**In production since 2026-11-30 with the pilot shop Nouri milano.** Audit in progress (HANDOFF §4).

| Phase | What | State |
|---|---|---|
| 0 | Spec, mode switch (`isBarbershopMode`) | Done |
| 1 | Public booking link (3 screens, French, dark), barber photos, QR + links, online on/off | Done, live |
| 1b | Smart services: supplements, per-service online switch, offers | Done, live |
| 1c | No contradictions: "Inclut déjà", single-choice groups, supplements on offers | Done, live |
| 2 | Phone navigation bar + "Today" screen | Done, live (audit fixes merged, PR #10) |
| 3a | Client identity: one phone number = one client (normalised), search by name/number, rename | Done, live (migration 042 applied) |
| 3b | Booking-page hint + "Possédez-vous déjà un rendez-vous ?" | Done, live (no migration) |
| 3c | Phone Agenda (Jour / Semaine switch, swipe, barber filter, appointment sheet with actions) | Done, live (no migration) |
| 3d | Agenda: create an appointment from the phone ("Nouveau RDV") | Done, live (no migration) |
| 3e | Caisse (cash) with kridi (partial or no payment) | Done, live (migration 043 applied) |
| 3f | Clients on phone: balance, "Encaisser un paiement", "Effacer la dette", Kridi list, "Doit X DT" badge | Done, live (no migration) |
| 3g | Agenda: "Reporter" (postpone an appointment) from the phone | Done, live, tested on a phone (no migration) |
| 4 | Settings reorganisation, onboarding presets, Products off by default | Done, live |
| 4+ | Phone polish (#29-#31), one-tap WhatsApp reminders (#32), sign-in fixes (#27, #28) | Done, live, not yet checked on a phone |
| 4.27 | Owner pre-selected on the booking page; Settings choice of default barber | Live (migration 057) |
| 4.26 | One visit a week online; move requests approved by the shop (auto-answer after 2 h) | Live (migration 056); not yet used for real |
| 4.25 | Online booking opening date | Live (migration 055) |
| 4.24 | Barber logins (`/moi`), owner-controlled rights | Live (migration 054); not yet used by a real barber |
| 4.23 | "Annuler la vente" (cancel a wrong sale) | Live (migration 053); not yet used for real |
| Brand | Public identity "H J'aime by We Discipline" (Cloud SoluSoft) | Live |
| 4.22 | Loyal clients: repeating visits, "Fidèles" tab, "À replacer" (migration 051) | Live (migration 051 applied) |
| 4.21 | Fixed hourly slots online: grid, x:45 express for 15-min visits, coupe + soin overflow (max 30, never twice in a row); switch, off by default | Live (PR #49, migration 050) |
| 4.20 | Absences / closures (Agenda), regular day off per barber (Settings), affected clients with WhatsApp + Reporter | Live (PR #44, migration 048) |
| 4.19 | "À quelle heure a-t-il fini ?" on late Terminé/Encaisser; today's slots show the barber's delay on the booking page | Live (PR #42, no migration) |
| 4.18 | Reminders to close visits: gold card on Today + "Ce client a terminé ?" phone notification (20 min, next client due, max 1 per client, 30-min gap) | Live (PR #40, migration 047, pg_cron every 5 min) |
| 4.17 | Queue view: client's own line (with the delay switch) and public "En ce moment au salon" (own switch, off by default) | Live (PR #39, migration 046) |
| 4.16 | Estimated delay shown to clients (switch, off by default); WhatsApp warning built, off until after the pilot | Live (PR #38, migration 045) |
| 4.15 | "Recettes" tab replaces Caisse (takings by day/week/month, per barber, kridi owed) | Live (PR #37) |
| 4.14 | "Nouveau RDV" browser notifications (iPhone home-screen app + Android) | Live (PR #34, migration 044 applied); to check on a real iPhone |
| 5 | Team access: barber logins and own schedule | Done, live (SPEC 4.24) |
| 6 | Arabic / RTL, then extras | Not started |

## How to try what is live
1. Settings → Général → set **Type d'activité** to Barbershop, save, reload.
2. Settings → Général: link, QR code, barber links and photos, "Réservation en ligne", "Mode barbershop".
3. Open `/book/<slug>` on a phone.
4. Settings → Prestations (barbershops): types, "En ligne" switches, "Inclut déjà", single-choice groups, offers.
5. Phase 2: log in on a phone. Bottom bar, the "Aujourd'hui" screen, "Client sans RDV" (with supplements), "À clôturer" for past unfinished bookings.

## Rules we keep
- Barbershop changes only apply when `isBarbershopMode(business)`; other types stay on the standard SaaS.
- The server decides prices, durations and rules; the browser only displays them.
- Apply database migrations **before** deploying code that reads them.
- Each change adds an entry to `CHANGELOG.md` in the same pull request.
