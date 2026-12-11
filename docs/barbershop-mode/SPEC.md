# Barbershop mode: product spec

Status: **approved; phases 0-4 live** (see [`STATUS.md`](./STATUS.md) for what is built)
Owner: product (hwidifiras) · Last updated: 2026-11-27
Companion file: [`CHANGELOG.md`](./CHANGELOG.md), the log of every change shipped under this spec.

---

## 1. Goal

When a business picks **Barbershop** during onboarding (or in Settings → General → Type), it
gets a **phone-first, modern, simpler** version of the app built for a barber standing
behind a chair, plus a **fast booking link** a client opens from an Instagram bio or a QR
code.

Every other business type (`salon`, `auto_repair`, `cafe`, `dental`, `fitness`, `massage`,
`other`) keeps **exactly today's SaaS experience**. Nothing in this spec may change what
they see or how they work.

### Non-negotiable rules

1. **Isolation.** Barbershop behaviour is selected by `businesses.type === 'barbershop'`.
   A non-barbershop business must render byte-for-byte the same screens as today.
2. **Same data, different presentation.** Barbershop mode reuses the existing tables,
   queries, API routes and business logic (booking, atomic slot allocation, POS,
   notifications). New UI wraps them; it does not fork them. New tables or columns are
   allowed only where listed in section 8.
3. **Escape hatch.** Settings has a "Barbershop mode" switch (default ON for type
   barbershop). Turning it off restores the standard layout for that shop.
4. **Documented.** Every change is added to `CHANGELOG.md` in the same pull request that
   makes it, and the matrix in section 4 is updated if a decision changes.
5. **No regressions.** `tsc`, `check:i18n`, unit and node tests stay green. Each phase adds
   a test proving a non-barbershop business is unaffected (section 10).

---

## 2. Who uses it and how

| Person | Device | Context | What they need |
|---|---|---|---|
| **Barber / owner** | Phone browser or installed PWA (manifest + service worker already exist) | Standing, one hand, often between clients, flaky signal | Who is next, start/finish a cut, add a walk-in, charge, see the day. |
| **Client** | Phone, opened from **Instagram's in-app browser** or a **QR code** | 30 seconds, no account, will abandon at friction | Pick barber, pick time, enter name and phone, done. |
| **Owner on desktop** | Laptop | Occasional: settings, reports | The standard layout, restyled but complete. |

Design targets: 360px wide, one-hand reach, tap targets of at least 48px, no horizontal
scrolling (except the desktop week grid), works on a slow connection.

---

## 3. How the mode is selected (technical gate)

- Add `type` and a derived `isBarbershop` to what `app/(dashboard)/layout.tsx` loads
  (today it selects only `id, name, slug, plan`).
- Add a small config module, `lib/vertical.ts`:
  `getVertical(business) -> { id, labels, nav, modules, theme }`. `barbershop` returns the
  new config. **Every other type returns `standard`, which is today's behaviour.**
- Pages branch once at the top (`isBarbershop ? <BarberX/> : <ExistingX/>`). The existing
  component stays untouched in the standard branch. This keeps the diff reviewable and the
  rollback trivial.
- Per-shop override: `businesses.barbershop_mode boolean` (section 8) for the escape hatch.
- Wording that changes (for example "Employees" to "Barbers") lives in translation files
  under a `barbershop.*` namespace. **French is the default and only language shown** in barbershop
  mode (dashboard and public link): the language switcher is hidden, and the notification
  language defaults to French. The other locale files stay for standard business types.
  RTL/Arabic comes **after team access** (section 9, phase 6); until then no layout may
  hard-code left/right where logical properties work.

---

## 4. Page-by-page decisions

Legend: **Keep** unchanged · **Change** same feature, new presentation · **Hide** not shown in
barbershop mode (still reachable via More or Settings where noted) · **Add** new.

### 4.1 App shell (navigation)

| Item | Today | Barbershop mode |
|---|---|---|
| Mobile nav | Top bar with hamburger drawer (5 links + Settings) | **Change** to a bottom tab bar: **Today · Calendar · Charge · Clients · More**. Slim top bar with shop name/logo. |
| More sheet | n/a | **Add**: Products (if module on), Settings, Language, Sign out, "Share booking link". |
| Desktop nav | Dark navy sidebar | **Change** (restyle + relabel): Today, Calendar, Charge, Clients, Products, Settings. |
| Labels | Dashboard, POS, Booking, Inventory | **Change** to Today, Charge, Calendar, Products. |
| "Pronto." brand | Top of sidebar and mobile bar | **Change**: shop logo/name first. (The small Pronto mark in More is not shown yet.) |

### 4.2 Dashboard becomes **Today** (`/dashboard`)

| Element | Decision |
|---|---|
| Revenue today / Appointments today cards | **Change** to one compact strip: `done / remaining` and `revenue today`. |
| Total clients card | **Hide** (low value for the chair). |
| Low stock card | **Hide** unless Products is on and something is low, then a small alert chip linking to Products. |
| Upcoming appointments list | **Change** to a **timeline** for today (all barbers, with a barber filter chip row). |
| **Next client hero** | **Add**: client, service, time, barber, countdown, with one-tap **Terminé**, **Encaisser** (opens the POS prefilled) and **Absent**. There is no separate "Start" status in the database, so **En cours** is derived from the clock (the appointment's start and end times). |
| **+ Walk-in** button (**Client sans RDV**) | **Add**: large, always visible. Pick the service and barber (or "Premier libre"); name and phone are optional (a client is created or matched by phone). The page shows the **next free time** ("Prochain créneau : 11:30 avec firas") and books it as a normal appointment (`source: 'manual'`); the database's slot allocation prevents double-booking. |
| Recent sales list | **Hide** from Today; reachable via Charge → History. |
| **Keeping the screen current** | The list refreshes by itself every minute and whenever the barber returns to the tab, so online bookings and changes from another phone appear without reloading. |
| **Overdue bookings** | A pending/confirmed booking whose end time has passed is labelled **À clôturer**, is not counted as "restants", and a banner above the next-client card opens it so it can be marked Terminé or Absent. |
| **Cancelled bookings** | Hidden from the day's timeline; a "Voir les annulés (n)" link shows them. |
| **Walk-in supplements** | The walk-in sheet also offers the supplements, with the same rules as the booking page ("Inclus" items cannot be added; one choice per single-choice group). Price, duration and the booking's lines (`appointment_items`) are saved so the POS charges the right total. If the lines cannot be saved the booking is removed again and the barber can retry. |
| **No services yet** | The walk-in sheet explains that a service must be created first and links to Settings → Prestations. |
| **Escape key** | Closes the walk-in sheet and the "Plus" menu. |
| Onboarding checklist | **Change**: barbershop checklist of 3 steps: add barbers (and photos) → set hours → **share your link**. |
| **Share booking link card** | **Add**: copy link, QR code, "put this in your Instagram bio" tip. |

### 4.3 Calendar (`/booking`)

| Element | Decision |
|---|---|
| Week table (`min-w 700px`) | **Keep on md and up only**. **Hide** on phones. |
| **Day agenda** | **Add** and make it the phone default: vertical list of the day's appointments, swipe or arrows for prev/next day, "Today" button. |
| Barber filter | **Add**: chip row (All · Karim · Sami …), using the existing per-barber colour. |
| Drag and drop | **Keep on desktop only**. Phones use tap → "Reschedule". |
| Appointment detail | **Change** to a bottom sheet. Status actions first: Confirm · Start · Done · No-show · Cancel. **Charge** button opens POS prefilled with the client (POS already accepts `bookingContext.clientId`). |
| New appointment form | **Change** to a bottom sheet: client (search or quick-add name + phone), service, barber, time. Notes collapsed. |
| Colour legend / team colours panel | **Hide** on phones (colours appear on the chips). |
| Status values | **Keep** all six (`pending, confirmed, completed, paid, cancelled, no_show`); the UI offers the 4–5 a barber actually uses. |

### 4.4 Charge (`/pos`, `/pos/history`)

| Element | Decision |
|---|---|
| Services grid | **Change**: bigger tiles, 2 columns on phone, most-used first. |
| Barber selector | **Change**: avatar chips, default to the signed-in/selected barber. |
| Cart | **Keep** services/cart tab pattern on mobile. Cart opens as a bottom sheet with a sticky **Charge** button. |
| Payment method | **Change**: **cash only** in barbershop mode (decided 2026-11-23): the client pays at the chair. Card and transfer stay in the data model and in standard mode; they are not shown. One big **Cash received** button. |
| Discount | **Change**: collapsed under "Add discount". |
| Walk-in → save client | **Keep**, simplified to name + phone. |
| Products tab | **Hide** unless Products module is on. |
| Tip | **Add (later phase)**: quick +5% / +10% / custom. Needs a schema decision (section 8). |
| History | **Change**: card list on phone, filters collapsed. Reached from a "History" link in Charge. |

### 4.5 Clients (`/crm`, `/crm/new`, `/crm/[id]`)

| Element | Decision |
|---|---|
| List | **Change**: search first; cards on phone showing name, last visit, last service, and one-tap **Call / WhatsApp / Book**. |
| Email column, tag filter | **Hide** on phone (kept on desktop). |
| Import button | **Hide** from the list header; moved to More → Import clients. |
| New client form | **Change**: name + phone only; "More details" expander for email, birthday, tags, notes. |
| Detail: notes | **Change** label to **Cut notes** (e.g. "fade 2 on sides") and put it at the top. |
| Detail: history | **Change** to "Last cuts" (from existing appointments/transactions). |
| Detail: Telegram/Viber invite links | **Hide** into a collapsed "Notifications" section. |
| Birthday | **Keep** (drives the existing birthday message). |
| **Identity = phone number** (decided 2026-11-24) | A client is **name + phone**; the **phone number identifies them**, so the same person never exists twice. Numbers are normalised: `50 300 200`, `503 00 200`, `50300200`, `+216 50 300 200`, `21650300200`, `0021650300200` are all the same client (Tunisian numbers kept as their 8 local digits; other countries keep their country code). Every path that creates or finds a client (online booking, walk-in, POS "save as client", new client form) matches on this key and reuses the existing record. A booking never overwrites the name stored by the barber. |
| Fix a mistake | The barber can **edit the name** (and the number) on the client page; history stays attached. Changing a number to one that already belongs to another client is refused with a link to that client. |
| Search | By **name or number**, any spelling or part of the number (3+ digits). |
| Existing duplicates | Not merged automatically (the shop's data is theirs). A manual **merge** is a follow-up. The booking hint ("you already have an appointment this week") and "Possédez-vous déjà un rendez-vous ?" link are the next step and will reuse this key. |

### 4.6 Products (`/inventory`), only if the module is on

| Element | Decision |
|---|---|
| Module default | **Change**: OFF by default for barbershops (**decided 2026-11-23**). It can be turned on at any time in Settings → Modules, or by answering "Do you sell products (pomade, oil, clippers…)?" in onboarding. Turning it on adds Products to More, the Charge products tab, and the low-stock alert chip; turning it off again hides them without deleting data. |
| List | **Change**: name, price, stock; cost price, SKU, unit and category move under "Advanced". |
| Sales tab | **Keep**. |
| New product form | **Change**: name, price, stock first; the rest under "Advanced". |

### 4.7 Settings (`/settings`)

Tabs for a barbershop, in this order. Hidden items stay in the standard layout.

| Tab | Barbershop mode |
|---|---|
| **Shop** (was General) | Name, logo, brand colour, address/phone, **hours**, **booking link + QR**. Timezone and currency under "Advanced". Notification language defaults to French and moves under "Advanced". |
| **Barbers** (was Employees) | Name, **photo** (`avatar_url` exists; upload UI to add), phone, active toggle, **personal booking link**. Role and email under "Advanced". |
| **Services** | Name, duration, price, **category** (Cuts / Beard / Combo…). **Hide** the group "capacity" field (barbershop services are capacity 1). |
| **Notifications** | **Change**: WhatsApp and Telegram first (templates + triggers). SMTP / Resend / Viber move under "Advanced". |
| **Modules** | **Keep**; add a "Barbershop" preset (Bookings, Clients, Charge, Notifications). Add the **Barbershop mode on/off** switch here. |
| Billing, Account | **Keep**. |

### 4.8 Onboarding (`/onboarding`)

Keep the 3 steps (type → first service → notifications). In barbershop mode:
- Step 2 offers **starter services** to tick (Haircut, Beard trim, Haircut + beard, Kids cut,
  Shave) with editable price and duration, instead of one blank form.
- A new small question: "Do you sell products?" (sets the Products module).
- Default hours template (e.g. Tue–Sat 09:00–19:00), editable later in Settings → Shop.
- Currency **TND** and timezone **Africa/Tunis** by default (decided 2026-11-27), editable in Settings.

### 4.9 Public booking link (`/book/[slug]`): the client's experience

Target: **three screens, under 30 seconds**, inside Instagram's in-app browser.

| Element | Today | Barbershop mode |
|---|---|---|
| Order | Service → barber (only when more than 1) → date/time → contact | **Barber → service → time**, then contact. "Any barber" = first free. |
| Barber step | Initials circle | **Photo cards** (load `avatar_url`, which the page does not select today). |
| Services | Flat list | **Grouped by category**, each with duration and price. |
| Date | Native `<input type="date">` | **Swipeable 14-day strip**. |
| Time | 3-column grid | Grouped **Morning / Afternoon / Evening**, plus a **"Next available"** chip. |
| Contact | Name, phone, email (phone or email required) | **Name + phone**; email optional; **prefill** returning clients from the device. |
| CTA | Inline button | **Sticky bottom button** within thumb reach. |
| Confirmation | Check mark + notification links | Booking summary, **Add to calendar**, **Open in Maps**, **WhatsApp/Call the shop**. |
| Deep links | `/book/[slug]` | **Add** `?b=<barberId>` (per-barber links) and `?s=<serviceId>`. |
| Style | Cream background, 448px, 51 inline style blocks | New themed component using CSS variables (section 6); the standard page is untouched. |

Language: the public link is **French only** in barbershop mode (no language switcher).

In-app-browser rules: no `window.open`, no popups, no native date picker, no reliance on
clipboard reads, lightweight bundle, no login.

### 4.10 Walk-ins and appointments: one model for every shop

Shops differ (80/20, 20/80, 50/50, drifting toward appointments over time). So there are
**no separate modes**. There is **one agenda** and a few **dials** that each shop sets.

- **One timeline.** Everything is a visit on the same agenda per barber: an appointment
  (booked time) or a walk-in (starts at the **next free slot**). Walk-ins reuse the existing
  manual appointment insert and the existing atomic slot allocation, so a walk-in can never
  double-book a barber.
- **Walk-in in two taps.** "+ Walk-in" → choose barber (or "first free") → name optional →
  done. The app shows the **estimated wait** ("next free: 15:40").
- **Dial 1: online booking on/off.** A walk-in-only shop turns the public link off and still
  uses Today, Calendar and Charge. A shop that grows into appointments turns it on later;
  nothing else changes.
- **Dial 2: online share.** Shops choose how much of the day is bookable online: all slots,
  only selected hours (for example mornings), or a daily cap. The rest stays free for
  walk-ins. Phase 1 ships "all slots" with on/off; hours/cap follows.
- **Dial 3: default slot length** for walk-ins (uses the service duration).
- Nothing in the UI says "walk-in mode" or "appointment mode"; the same screens serve both.

### 4.11 Foundations for barber (team) access: build in from phase 1

Goal after the current scope: other barbers in the same shop log in and track **their own**
schedule. What exists today (checked in the database, 2026-11-23): the row-level-security
policies on every shop table use `my_business_ids()`, which returns the owner's business **and**
the business of any active employee whose `employees.user_id` matches the login. So a barber
account linked that way would see **all** of the shop's data, not only their own visits, and
there is no invite flow, role, or per-barber scoping yet. Real team access therefore needs
finer rules, and is its own phase (section 9, phase 5). To avoid rework, every phase before it
follows these rules:

1. **Barber-aware from day one:** every Today/Calendar/Charge query and component takes a
   `barberId` filter; the barber chip row and per-barber booking links ship in phase 1-3.
2. **No owner-only assumptions in new UI:** components read a `currentActor`
   (owner now, barber later) from one helper, not `business.owner_id` directly.
3. **Per-barber data model planned:** `employee_hours` and `employee_services` (and optional
   per-barber price) are designed now and created in phase 5; the public link already treats
   the barber as the first choice.
4. **Roles (phase 5):** `owner` (everything), `barber` (own schedule, own clients' notes,
   charge own visits; no settings/billing). Invite by link; links `employees.user_id`.
5. **Access rules (phase 5):** tighten the `my_business_ids()`-based policies for barber
   accounts so a barber sees only their appointments and the shop's services; owner access is
   unchanged, so standard shops are unaffected.

### 4.12 Smart services: supplements, online switch, offers (barbershop only)

Decided 2026-11-23. Barbershop mode only; standard business types are unchanged.

**Main services and supplements.** Every service has a type: **Principale** or **Supplément**
(`services.kind`). A supplement has a switch **Réservable seul** (`services.bookable_alone`, set
per supplement):
- off (default): the client can only add it to a main service. It never appears as a starting
  choice on the booking page.
- on: it also appears in the starting list and can be booked by itself.

**Booking flow.** After a client picks a main service **or an offer**, an optional screen
**"Ajouter un supplément ?"** lists the supplements (+ price, + minutes) with a running total.
Skipped when there is nothing to add, or when a stand-alone supplement was chosen. Duration and
price are summed; the booking blocks the barber for the total time.

**No contradictions (rules, decided 2026-11-23).** The client picks **exactly one** main service
(or one offer), so "Coupe", "Barbe" and "Coupe + Barbe" can never be combined: a combo is created
as its own main service. Two optional settings stop overlaps between a main service and its
supplements:
1. **Inclut déjà** (`services.includes`, on a main service): the supplements it already covers,
   for example *Coupe → inclut Barbe*. On the supplements screen they show as **Inclus ✓**
   (greyed, not selectable) and the service card on the first screen shows "Inclut : barbe". For
   an offer, the union of what its services include applies. The server refuses an included
   supplement (`supplement_included`).
2. **Un seul choix avec** (`services.exclusive_group`, on a supplement): supplements sharing the
   same group name are a single choice (for example "Soins": masque / protéines). Ticking one
   replaces the other; the server refuses two of the same group (`supplement_conflict`).
   Supplements without a group are independent and can be combined freely. Groups are explicit,
   never derived from the category.
Also: saving a service whose name already exists shows a warning in Settings.

**Online switch per service** (`services.bookable_online`, default on). Off = the service is
hidden from the **public booking page only** and refused by `/api/book`. It stays visible in the
POS and the calendar (those keep using `services.is_active`), and **existing bookings are never
touched**: the change only applies to new online bookings.

**Offers (forfaits).** A named package of services sold for one price (`offers`):
- shown on the booking page as a card with the regular total in grey with a line through it and
  the package price in the accent colour (for example ~~200~~ **120**), plus "Jusqu'au 30 novembre";
- optional start and end date; it is validated against the **visit date**, and the date strip
  greys out days outside the period; it disappears by itself once the period has passed;
- applies to **all barbers by default**; the barber can limit it to chosen barbers with chips
  (no chips selected = everyone). If the client picked "Premier disponible" and the offer is
  limited, the page names an allowed free barber itself so the booking cannot land elsewhere;
- booked as one appointment: total duration, package price, and a readable label;
- supplements can be added **on top of an offer** (total = package price + supplements, the
  regular total includes them too); a supplement the offer already contains or includes cannot
  be added again.

**Where the data lives.** `appointment_items` stores each line (name, price, duration frozen at
booking time); `appointments.items_summary` ("Coupe + Barbe") keeps screens that only read
appointments working; `appointments.offer_id` records the offer. The server (`/api/book`)
recomputes price, duration and every rule from the database via `lib/barbershop-cart.ts`; the
browser's totals are display only.

**Other screens.** Calendar and confirmation messages show the combined label. In the POS,
"Charger" from such a booking loads every line and applies the package discount so the sale
equals the booked price.

**Settings (barbershop mode).** Services tab becomes: list with type badges and an **En ligne**
switch per row, add/edit form (type segmented control, "Réservable seul" and "Un seul choix avec"
for supplements, "Inclut déjà" chips for main services, category, price, duration), and an
**Offres** section (name, tap the services, price with
"au lieu de X", optional period, "Tous les barbiers" or chosen barbers, active switch).

Not included (decided): the 💺 chair emoji and the "available barber" badge were skipped.

---

### 4.13 Kridi: pay now, rest later (barbershop only)

- One running balance per client, kept in `client_ledger` (`credit` = unpaid part of a sale, `payment` = money handed over later, `writeoff` = owner forgives). Balance = credits - payments - writeoffs.
- Only for clients with a name and a phone number. Clients with debt can still book online; only the barber sees "Doit X DT".
- Caisse: cash only. "Montant reçu" defaults to the total; the remainder becomes kridi; "Tout en kridi" sets it to 0. Needs a connection.
- `transactions.amount` = money really received; the full price stays in `items`. The day's takings therefore count only cash in hand (repayments included once 3f lands).
- Out of scope: interest, due dates, limits, automatic reminders, per-barber debts and roles.

### 4.14 Browser notifications: "Nouveau RDV" on the barber's phone (barbershop only)

Decided 2026-11-27: the first client's barber uses an iPhone; other barbers may use Android. Free, no
WhatsApp account or SMS needed.

- **What is sent:** a notification when a client books **online** ("Nouveau RDV — Ahmed · Coupe + Barbe /
  Demain à 10:30 avec Firas"). Tapping it opens the Agenda on that day. Bookings the barber makes himself
  are not notified. Nothing is sent to clients.
- **Turning it on:** Settings → Notifications → "Notifications sur ce téléphone" → "Activer les
  notifications". A test notification is sent at once. Each phone is turned on separately; "Désactiver sur
  ce téléphone" turns it off. Today shows a small banner until the phone is set up ("Plus tard" hides it
  for 7 days).
- **Android (Chrome):** works from the browser directly.
- **iPhone:** Safari only allows it from the **home-screen app**. The card shows the steps (Partager →
  "Sur l'écran d'accueil" → open from the icon → Activer). The home-screen app carries the shop's name and
  opens on Today.
- **Blocked:** if the person refused, the card explains how to allow it in the phone's settings.
- **Data:** `push_subscriptions` (migration 044), one row per phone, server-only (no direct access for
  signed-in users). `employee_id` stays empty for now (the device receives every booking); phase 5 fills it
  so a barber only hears about his own bookings. Dead subscriptions are deleted when the push service
  answers 404/410.
- **Keys:** `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (secret) on the Vercel project. Without
  them the card says notifications are not available and nothing is sent.
- **Later:** an evening summary ("Demain : 6 RDV") needs a scheduler; per-barber delivery comes with phase 5.

### 4.15 Recettes replaces the Caisse tab (barbershop only)

Decided 2026-11-28 with the owner: charging is a step after a visit, not a place of its own, so the tab
becomes a page about the money.

- **Bottom menu:** Aujourd'hui · Agenda · **Recettes** · Clients · Plus. The payment screen (`/pos`)
  still exists and highlights Recettes while open.
- **Paying:** "Encaisser" on a visit (Today or Agenda) opens the payment screen filled in. After paying,
  the main button goes back where the barber came from ("Retour à Aujourd'hui" / "Retour à l'agenda").
- **Recettes page:** Aujourd'hui / Semaine (Monday to Sunday) / Mois; "Encaissé" = sales' paid part +
  kridi repaid (same rule as Today); sales count, average full price per sale (paid + kridi), kridi given;
  "On vous doit X" (all open kridi) linking to the Kridi list; per barber (2+ barbers) with a bar; top 5
  services; the period's sales (30 latest) and "Voir tout l'historique" (`/pos/history`).
- **"Vente sans RDV":** floating button opening the empty payment screen, for products or a charge with
  no visit.
- No database change. Standard businesses: `/recettes` redirects to the sales history; their menu is
  unchanged.

### 4.16 Estimated delay for clients (barbershop only)

Decided 2026-11-28 with the owner. The barber does nothing new.

- **Source:** the moment each visit is closed ("Encaisser", or "Terminé" / "Absent" if tapped first),
  stored by the database in `appointments.closed_at` (migration 045). The day's remaining appointments of
  that barber are chained from there with their booked durations; a cut running past its length is assumed
  to end 5 min from now. Absent / cancelled visits free their time. Walk-ins count (they are appointments).
- **Shown to the client:** on the booking page, "Possédez-vous déjà un rendez-vous ?" (or the hint while
  typing the number), for today's appointment only: "Retard estimé : environ 20 min. Vous pouvez arriver vers
  15:10." From **15 min**, rounded to 5, arrival = estimated start minus 10 min (never before the booking).
  **Delays only** (no "come earlier").
- **Hidden when unreliable:** if an open visit should have started 90+ min ago (the barber stopped closing
  visits), nothing is shown.
- **Barber:** Today shows "Retard estimé ~20 min · début vers 15:20" on the next client and "+20 min" on the
  following ones. A one-tap WhatsApp "petit retard" message per client is built but switched off
  (`DELAY_WHATSAPP_ENABLED`) until after the first pilot.
- **Switch:** Settings → Salon → "Afficher le retard estimé aux clients", one per shop, off by default
  (`businesses.show_delay_estimate`).
- **Limit:** a sale with no visit ("Vente sans RDV") takes the barber's time without being in the agenda.

### 4.17 Queue view (barbershop only)

Decided 2026-11-28 with the owner, built on 4.16 (same data: statuses and `closed_at`). Counts only, never
another client's name or phone.

- **Client (follows the 4.16 switch):** under today's appointment in "Possédez-vous déjà un rendez-vous ?",
  a "File d'attente aujourd'hui" row of markers: ✓ finished today, ✂ in the chair, a person per open visit
  booked before this one, then "Vous" (filled when it is their turn). One sentence: "2 clients avant vous.",
  "Personne avant vous.", "C'est votre tour !". Up to 5 waiting markers, then "+n".
- **Finished visits are never counted (owner's rule, 2026-12-06):** one visit done or ten, the page always
  shows the same 2 ✓ (none before the first visit of the day), so nobody can work out what the barber earned.
  The server sends only 0 or 2 (`DONE_SHOWN`), never the real number; no "n terminé(s)" text anywhere.
- **Public, own switch:** Settings → Salon → "Afficher « En ce moment au salon » sur la page de réservation"
  (`businesses.show_public_queue`, migration 046, off by default). Top of the booking page: per barber,
  "En coupe" / "Disponible", "Retard ~20 min" (from 15 min), the markers, "2 en attente" and
  "Mis à jour à 15:05" (computed when the page is loaded). Waiting = open visits whose booked time has come.
- **Hidden when unreliable:** same 90-min rule as 4.16, per barber.
- Logic: `queueFor` / `queueNow` in `lib/barbershop-delay.ts`, markers in `app/book/[slug]/queue-strip.tsx`.

### 4.18 Reminders to close visits (barbershop only)

Decided 2026-11-28 with the owner: a middle ground, so the delay estimate stays right without nagging.

- **Level 1, silent (Today):** a visit whose planned end has passed and that is still open gets a gold card
  with "Ce client a terminé ?" and Encaisser / Terminé / Absent buttons, without opening it. The banner
  reads "Terminé ? N client(s) pas encore encaissé(s)". No sound.
- **Level 2, phone notification ("Ce client a terminé ?"):** only when all are true: the visit is still open
  **20 min** after its planned end (and less than 3 h), the **same barber's next client** is due within 60 min
  or already waiting, and the shop had no such reminder in the last **30 min**. **One per client, ever.**
  Body: "Ahmed (14:00) n'est pas encore encaissé. Prochain client à 15:00." Tap opens the payment screen.
  Sent to the phones that turned on notifications (SPEC 4.14). No next client (end of day) = nothing.
- **How it runs:** pg_cron every 5 min (migration 047) → `/api/cron/barber-nudge`, bearer token in Supabase
  Vault (`nudge_cron_secret`) = Vercel `NUDGE_CRON_SECRET`. Dedup in `notification_log` (type
  `overdue_nudge`, channel `push`). Rules in `lib/barbershop-nudge.ts`.
- **Not built (owner's choice):** level 3, an end-of-day "N visites pas encaissées" summary.

### 4.19 Real end time and delay for new bookings (barbershop only)

Decided 2026-11-29 with the owner (recommendations accepted: ask from 15 min, warn only).

- **Late close question:** Terminé or Encaisser tapped **15+ min after the planned end** (Today, Agenda, or the
  "Ce client a terminé ?" notification, which now opens Today on that visit) first asks "Malik a fini à quelle
  heure ?": "À l'heure prévue (01:30)", "Autre heure…" (only if after the planned end: a time box pre-filled
  with 10 min ago, any time up to now; changed 2026-12-05 from a fixed "Il y a 10 min"), "Maintenant".
  The answer is written to `appointments.closed_at` (Terminé: with the status; Encaisser: before the payment
  screen, kept by the database when the payment closes the visit). A barber who taps in time never sees it.
- **New bookings today:** with the delay switch on, the booking page marks today's free slots that would start
  15+ min late ("~+45 min") and, once one is picked, says "Le barbier a environ 45 min de retard. Votre
  rendez-vous commencera vers 15:45." (also a "Retard estimé" line in the summary). Per slot: the barber is free
  again after the last visit booked before it, so gaps absorb a delay. Warning only; nothing is hidden. With
  "N'importe quel barbier", the booking goes to the free barber with the least delay when someone runs late.
- Logic: `slotDelayMin`, `bookingCheckpoints`, `needsEndTimeQuestion`, `endTimeChoices` in
  `lib/barbershop-delay.ts`; question in `components/barbershop/end-time-sheet.tsx`. No migration.

### 4.20 Absences, closures and regular days off (barbershop only)

Decided 2026-11-29 with the owner. The weekly hours stay as they are; exceptions sit on top, so the next
week is normal again with nothing to undo.

- **Absence (Agenda → "Absence"):** who (Tout le salon / one barber), from–to dates, "Toute la journée" or
  hours on one day, optional note. Stored in `time_off` (migration 048). Shown as grey blocks in the Agenda day
  and on Aujourd'hui ("Salon fermé", "Firas H absent · 14:00–17:00 · médecin"), with "Supprimer". The week view
  shows a fully closed day as "Fermé". Settings → Salon lists the absences to come, with "Supprimer".
- **Clients already booked:** after saving, "3 rendez-vous pendant cette absence" with, per client, a one-tap
  **WhatsApp** message (absent/closed, new slot link) and **Reporter**. Nothing is cancelled or sent
  automatically.
- **Regular day off (Settings → Barbiers):** L M M J V S D per barber (`employees.days_off`), every week.
- **Shop hours vs. days off (2026-11-30):** a day closed in "Horaires du salon" closes it for every barber;
  a barber's own day off is set in Barbiers. Settings says so, lists "Repos : Yessine H" under each day,
  warns "Salon fermé : aucun barbier ne peut être réservé ce jour-là" on closed days, and the day-off buttons
  show the shop's closed days struck through. New shops start open every day (was Tuesday–Saturday).
- **Effects:** `get_booked_slots` returns absences and days off, so the booking page stops offering them; an
  online booking during them is refused (`barber_unavailable`, shown as "créneau pris"); "N'importe quel
  barbier" never goes to an absent barber. The barber's own bookings ("Nouveau RDV", walk-in) stay possible;
  "Nouveau RDV" and "Reporter" do not offer those times. Rules in `lib/barbershop-absence.ts`.

### 4.21 Fixed hourly slots for online bookings (barbershop only)

Decided 2026-11-30 with the owner and the first shop (Nouri milano). Switch in Settings → Salon,
"Créneaux fixes toutes les heures" (`businesses.fixed_slots`, migration 050), off by default.

- **Grid:** online, a visit starts at the opening time, then every **60 min** (10:00, 11:00, 12:00…). One slot
  = a full cut (45 min) + a 15-min margin. A 45-min cut at 10:00 makes the next online time 11:00, not 10:45.
- **Express:** a visit of **15 min or less** booked alone (barbe, brushing) starts at **x:45** (10:45), in the
  margin, never on the hour; one per hour; never when that hour's visit overflows.
- **Overflow:** a visit longer than the slot by **30 min at most** (coupe complet + soin = 75) keeps one slot and
  runs into the next hour; the next client is told the delay (4.16). It holds only its own hour
  (`appointments.blocks_until` = slot end; conflicts use `coalesce(blocks_until, ends_at)`). **Never two
  overflows in a row.** Longer visits need all their time free.
- **The barber's own bookings** (Nouveau RDV, walk-in, Reporter) stay free; moving a visit clears
  `blocks_until`.
- **Where:** rules in `lib/barbershop-grid.ts` (+ tests), `get_booked_slots_grid()` (busy ranges with the conflict
  end and an overflow flag), booking page (`fixedSlots`), `/api/book` checks the same rules per barber before
  saving anything and books the barber it checked.

### 4.22 Loyal clients: a visit that repeats (barbershop only)

Decided 2026-11-30 with the owner. **Clients → a client → "Rendre fidèle"**: service (+ supplements), barber,
every N weeks or N days, time, first date, optional end date, weeks booked ahead (2-12, default 4).

- The database books the dates as normal appointments (`generate_recurring_bookings`, on save and every night
  via pg_cron job `recurring-bookings`). Online booking sees those times as taken. Agenda/Aujourd'hui: "🔁 Fidèle".
- A date that cannot be booked (salon closed, barber away or off, time taken) is never double-booked: it is
  listed "À replacer" (Réserver / Ignorer).
- **This visit only:** Reporter / Annuler in the Agenda (the date is not re-created). **This date and all
  following:** "Changer cette date et les suivantes" → edit the rhythm from that date (future untouched visits
  are replaced; paid, finished, absent and cancelled ones stay).
- **Clients → "Fidèles":** each rhythm, next visit, Modifier / Pause / Arrêter.
- WhatsApp confirmation built, switched off (`RECURRING_WHATSAPP_ENABLED`) until the owner includes WhatsApp.
- Data: `recurring_bookings`, `recurring_skips`, `appointments.recurring_id` / `occurrence_date` (migration 051).

### 4.23 Cancel a wrong sale (barbershop only)

Recettes → "Annuler la vente" (with confirmation). One database function, `void_sale` (migration 053): the sale
is kept as `refunded` (no screen counts it), its kridi credit is removed, the client's totals are recalculated and
the visit returns to "Terminé" so it can be paid again. Refused when that kridi was partly repaid.

### 4.24 Barber logins (barbershop only)

Decided 2026-12-01 with the owner. Settings → Barbiers → "Accès des barbiers": the owner creates a **login name +
password** (no e-mail; internal address `@equipe.we-discipline.com`, `app_metadata.barber_of`), resets it,
suspends or deletes it. A barber signs in on /login and lands on **/moi**.

- **No direct database access:** `my_business_ids()` returns the owner's shop only (migration 054). /moi reads and
  writes on the server (`lib/barber-actor.ts`, `app/moi/actions.ts`), always filtered by shop and own employee id.
- **Always:** own visits by day, Terminé, Encaisser, Absent / Rétablir, client without booking, name and phone of
  own visits' clients, notifications for own bookings.
- **Owner switches (off by default):** manage own bookings (new, Reporter, Annuler); see own takings; own absences;
  kridi (leave unpaid, collect).
- **Never:** settings, prices, other barbers, shop takings, client list, deleting clients or sales, accounts. A
  barber account can never get a shop of its own through the app.

Barber passwords (audit fix 8): set by the owner, at least 8 characters, and refused when too common ("password123",
"azerty123"…), digits only, one repeated character, or the barber's login or first name (even with digits after it).
Supabase's own leaked-password check is a paid feature, so these rules are ours (`passwordProblem` in `lib/barber-access.ts`).

### 4.25 Online booking opening date

Settings → "Réservations en ligne à partir du" (date, empty by default, shown only while online booking is on).
While the date is in the future, the public booking page shows "Réservations en ligne à partir du lundi 7 décembre.
Vous pouvez déjà choisir votre créneau." and its 14 days start on that date, so clients can book ahead for the
opening. `/api/book` refuses earlier dates (`booking_not_open_yet`). The owner's Agenda is not affected. Once the
date has passed the setting does nothing. Column `businesses.booking_opens_on` (migration 055).

### 4.26 One visit a week; moves asked online, approved by the shop

Online bookings only (the Agenda is never checked). For a known phone number, looking at that client's visits
within 7 days of the new time, before or after (`lib/barbershop-week-rule.ts`, enforced in `/api/book`):
- **A coming visit**: no second booking. A window says "Vous avez déjà un rendez-vous : jeudi 10 décembre 14:00
  avec Anoir" and offers only **Demander à le déplacer au …** or **Garder mon rendez-vous**. Refused online within
  30 min of either visit (call the salon).
- **A done visit** (or one whose time passed) **with the same main service**: refused ("Vous avez déjà fait cette
  prestation le … Appelez le salon"). Another service (a brushing after a coupe) is fine.
- **A request already waiting**: refused until the shop answers.

A request books the new time at once as a held visit (`status 'pending'`, `move_of` = old visit,
`move_state 'requested'`), so nobody else takes it; the old visit stays. The barbers of both visits and the owner
get a "Demande de déplacement" notification. The owner answers in the "Demandes de déplacement" card on
Aujourd'hui; a barber with the "manage bookings" right answers on his own page, for his own visits.
**Accepter** cancels the old visit and confirms the new one; **Refuser** frees the held time. `decide_move()` does it
all or nothing (service role only). In the Agenda a held time shows "⇄ Demande" with no actions; it is left out
of Aujourd'hui's list, reminders and the barber's day until accepted.

Without an answer, Settings → "Demandes de déplacement sans réponse" applies (default **Accepter après 2 h**; never
later than the earlier of the two visits). The 5-minute cron (`barber-nudge`) applies it and tells the barbers. A
request whose new time already passed is "expired" (old visit stays). The client sees the state with
"Mon rendez-vous": en attente / accepté / refusé (his initial visit stays). Migration 056.

### 4.27 Barber pre-selected on the booking page

With 2+ barbers, the booking page opens with one barber already selected instead of "Premier disponible":
by default the shop's first barber (created at sign-up: the owner), shown first in the list. Settings →
"Barbier sélectionné sur la page de réservation": Le patron (default) / a barber / Premier disponible. A link with
`?b=` (a barber's own link) still wins. Column `businesses.booking_default_barber` (migration 057).

### 4.28 Fake-booking flood guard

The public booking page cannot be used to fill a shop's agenda with invented numbers (`lib/barbershop-flood.ts`,
enforced in `/api/book`, counted in the database so every server instance agrees):
- **A new number**: refused once the shop received **15 new clients in the last hour** or **60 in 24 h** (barbers'
  walk-ins count too). The page says "Trop de réservations en ligne en ce moment. Réessayez plus tard." with the
  shop's phone. The owner's phone gets **one** "Réservations inhabituelles" notification per hour (barbers' phones don't).
- **A known number**: at most **2 online bookings in 24 h** (move requests included); the one-visit-a-week rule
  (4.26) already stops most repeats. Known clients are never stopped by the shop limits.
- The in-memory limit per connection (20 tries / 10 min) stays as a first layer. Barbers' own bookings are never limited.
- Product decision (2026-12-05): "Mon rendez-vous" keeps showing time and barber to anyone who types the number
  (never a name); the owner accepts this trade-off.

### 4.29 Booking window enforced by the server

The booking page offers 14 days from today (or from the opening date, 4.25). `/api/book` now enforces the same
window (`lib/barbershop-booking-window.ts`, shared with the page): a time more than 5 minutes in the past or a day
beyond the window (+1 day of slack for a page opened before midnight) is refused with `outside_booking_window`. The
page says "Cet horaire n'est plus disponible. Choisissez une autre heure." and reloads the times. Barbers' own
bookings (Agenda, Aujourd'hui) are not limited.

The chosen barber must also be an active barber of the shop (audit fix 4); otherwise `barber_unavailable` and the
page reloads the barbers.

### 4.30 Shop rhythm: presets for online timing (barbershop only)

Decided 2026-12-06 with the owner. Problem: every barber types free durations (25, 40, 50 min), which produce odd
online times and late days. A shop picks a **rhythm** instead, and durations follow it. No code per shop.

- **A rhythm = 3 numbers** (`lib/barbershop-rhythm.ts`): `slot` (minutes between online start times),
  `expressMax` (a visit this short, booked alone, starts in the margin at the end of a slot; 0 = none) and
  `overflowMax` (how far a visit may run past its slot and still hold one slot; 0 = never). The grid rules of 4.21
  read them instead of fixed numbers.
- **Per shop** (`businesses.rhythm`, migration 059). **Per barber** is possible but hidden (`employees.rhythm`, not
  shown in the app): the booking page and `/api/book` already compute each barber's times separately, so a barber's
  own rhythm wins over the shop's, and "Premier disponible" still works. Nothing stored = 60 / 15 / 30, the rule of
  4.21, so existing shops (Nouri milano) do not change.
- **Presets:** **1 heure** (60 / 15 / 30: full cut 45 min, barbe / brushing / cire 15 min at x:45, soin 30 min),
  **30 min** and **20 min** (a start time every 30 or 20 min for every service, no express, no overflow; a longer
  service takes several slots), **Libre** (no grid: `fixed_slots` off, the free mode).
- **"Rythme du salon" (step B):** four tabs (`components/barbershop/rhythm-tabs.tsx`) with the description of the
  picked one and an example morning from 10:00 (a 45-min cut and a 15-min beard, from the real grid rules). In
  Settings → Salon it replaces the old "Créneaux fixes" switch and saves at once (`choiceOf` / `patchFor`:
  1 heure stores `rhythm` NULL, 30 / 20 min store the numbers, Libre only sets `fixed_slots` false). In the first
  setup it sits on the services step, **1 heure preselected**, saved with the shop. A rhythm set by support that
  matches no preset shows "Rythme personnalisé".
- **Locked durations (step C, done):** in a preset, a service's duration is picked from the preset's sizes instead
  of typed (`sizesFor`, `components/barbershop/duration-sizes.tsx`): **1 heure** Court 15 (barbe, brushing, cire) /
  Soin 30 / Long 45 (coupe complète); **30 min** 30 / 60 / 90; **20 min** 20 / 40 / 60 (1, 2 or 3 slots). Libre and a
  custom rhythm keep the typed duration. Settings → Services: saving a duration that does not fit is refused and the
  list marks such a service "(hors rythme)"; existing durations are never changed by themselves. First setup:
  picking a rhythm sets each starter service's duration (1 heure: coupe / coupe + barbe / enfant 45, barbe /
  rasage 15; 30 / 20 min: one slot, coupe + barbe two). Nouri milano's services (15 / 45 / 30 / 15 / 45) all fit 1 heure.
- Changing rhythm only affects new online bookings; existing appointments never move; the barber's own bookings
  stay free.
- A booking page left open while the owner changes the rhythm shows the old times; the server refuses such a time
  with `grid_changed` and the page reloads the shop's rules ("Le salon vient de changer ses horaires en ligne…").
  Found in a preview test, 2026-12-06.

Steps: **A** rhythm stored per shop / barber and used by the grid (done, no visible change) · **B** "Rythme du
salon" tabs at onboarding and in Settings → Salon (done) · **C** service sizes (done) · **D** (later) per-barber rhythm
in the app.

## 5. What stays standard for everyone else

All screens listed in section 4 keep their current code path for non-barbershop types.
The existing booking page, dashboard, calendar, POS, CRM, inventory, settings, onboarding
and public booking form are not edited in the standard branch, except for shared bug fixes
recorded in the changelog.

---

## 6. Design system (barbershop theme)

- **Palette:** near-black surfaces, warm brass/copper accent, off-white text. The shop's
  `brand_color` still overrides the accent (keeps the existing `--brand` variable).
- **Type:** bold condensed display font for headings and times, a clean sans for body.
  Fonts are **self-hosted** (`next/font/local`, introduced by PR #4, which must be merged first) so builds never depend on Google.
  Tabular numerals for prices and times.
- **Shape:** 8–12px radii, strong 1px borders instead of heavy shadows, large rounded
  buttons, 48px minimum touch height.
- **Motion:** short (150–200ms) sheet and tab transitions; respect `prefers-reduced-motion`.
- **Light and dark:** both supported through CSS variables; the public booking page follows
  the shop's choice (default dark).
- **Implementation:** CSS variables and Tailwind classes, not inline `style={{}}`, so themes
  stay maintainable. Scoped under a `data-vertical="barbershop"` attribute so nothing leaks
  to other types.

---

## 7. Modules and defaults

| Module | Standard default | Barbershop default |
|---|---|---|
| bookings | on | on |
| crm | on | on |
| pos | on | on (shown as **Charge**) |
| notifications | on | on |
| inventory | on | **off** (opt-in) |

Existing barbershop-typed shops that already have modules set are **not** changed
automatically; only new onboardings get the preset.

---

## 8. Data and API changes (kept minimal)

| Change | Why | Phase |
|---|---|---|
| `businesses.barbershop_mode boolean null` (null = follow type) | Escape hatch (rule 3) | 1 |
| Upload UI + storage for `employees.avatar_url` (column exists) | Barber photos | 1 |
| Public page also selects `avatar_url` and service `category` | Photo cards, grouping | 1 |
| None for Today, Calendar, Charge, Clients | Reuse existing tables and queries | 2–3 |
| Optional `transactions.tip_amount numeric` | Tips | later |
| Optional per-barber services/hours/prices | Multi-barber shops | later |

All migrations follow the repo's grants rule (migration 037+): RLS and explicit GRANTs for
any new table; adding a column needs no new grants.

---

## 9. Phases and acceptance criteria

| Phase | Scope | Done when |
|---|---|---|
| **0** | This spec approved; `getVertical()` and `isBarbershop` plumbing; mode switch | Standard shops render identically (snapshot/route tests); barbershop flag readable in layout. |
| **1** | **Public booking link** (4.9) + barber photos + service categories + Settings → Shop link/QR | A real barbershop link books end-to-end on a 360px phone inside Instagram's browser; confirmation links work. |
| **1b** | **Smart services** (4.12): supplements, online switch, offers | Barber creates a supplement and an offer in Settings; a client books a haircut + supplement and an offer on the public link; price, duration and calendar/POS/confirmation all agree. |
| **2** | **Shell + Today** (4.1, 4.2) | Bottom nav on phone; next-client hero and walk-in button work; no horizontal scroll at 360px. |
| **3** | **Calendar day agenda + Charge + Clients** (4.3–4.5) | A full day (book, start, done, charge) can be run one-handed on a phone. |
| **4** | **Settings reorg, onboarding presets, Products** (4.6–4.8) | New barbershop signup lands on a ready-to-share setup in under 3 minutes. |
| **5** | **Team access (barber logins)**: roles, invites, RLS, per-barber hours and services, "my schedule" view (4.11) | A second barber logs in on their phone and sees and charges only their own visits; owner view unchanged; standard shops unaffected. |
| **6** | **Arabic / RTL**, then tips, no-show tracking, card/transfer or deposits if wanted | Scoped separately. |

Each phase ships behind the mode gate, as its own pull request(s), with a changelog entry.

---

## 10. Test and review plan

- `tsc --noEmit`, `npm run check:i18n`, `npm test`, `npm run test:unit` must pass.
- **Isolation tests:** for each changed route, a test renders the standard type and asserts
  the existing markup/branch is used (no barbershop component).
- Manual checks per phase at **360px, 390px, 768px, 1280px**, in Chrome and iOS Safari, and
  inside the Instagram in-app browser for the public link.
- Both Vercel projects must build the pull request preview before merge.

---

## 11. Open questions: answered 2026-11-23

All five answered; see the decisions log (section 12) and sections 4.10 and 4.11.

---

## 12. Decisions log

| Date | Decision | Section |
|---|---|---|
| 2026-11-23 | Products (inventory) module is **off by default** for barbershops and can be re-enabled any time, for example by a shop that sells clippers or other tools. Existing data is kept when it is switched off. | 4.6, 7 |
| 2026-11-23 | **Walk-ins vs appointments varies per shop** (80/20, 20/80, 50/50, drifting). One agenda and a few settings dials, no separate modes. | 4.10 |
| 2026-11-23 | **One or several barbers per shop.** Barber-aware from day one; team logins (own schedule) come right after the current scope as phase 5. | 4.11, 9 |
| 2026-11-23 | **French only** in barbershop mode (no language switcher, French notifications by default). | 3, 4.7, 4.9 |
| 2026-11-23 | **Cash only** for now: the client pays at the chair. Card/transfer hidden in barbershop mode. | 4.4 |
| 2026-11-23 | **Arabic/RTL later**, after team access. | 3, 9 |
| 2026-11-23 | **Supplements:** "Réservable seul" is a toggle **per supplement** (not shop-wide). | 4.12 |
| 2026-11-23 | **Service on/off** hides it from **online booking only**; it stays visible in the POS and calendar and existing bookings are untouched. | 4.12 |
| 2026-11-23 | **Offers** are shop-wide by default, with optional per-barber limits via simple chips; period is optional and checked against the visit date. | 4.12 |
| 2026-11-23 | The 💺 chair emoji and "available barber" badge are **skipped**. | 4.12 |
| 2026-11-23 | **Conflict rules:** one main service per booking (combos are main services); optional **Inclut déjà** on a main service (supplement shown "Inclus ✓", server refuses it); optional explicit **single-choice group** on supplements; **offers accept supplements** on top. Chosen over a full "rubriques" redesign to keep the barber's setup light. | 4.12 |
| 2026-11-23 | **Phase 2 shell:** French is forced for the whole dashboard in barbershop mode (the shell switches the dashboard language once and the switcher is hidden). **En cours** is derived from time because no in-progress status exists. | 4.1, 4.2 |

| 2026-11-23 | **Audit of phase 2** found and fixed: stale list (now auto-refreshes), overdue bookings counted as remaining, walk-ins unable to take supplements, dead-end sheet with no services; cancelled bookings hidden by default; Escape closes sheets. | 4.2 |

### 4.31 Times as tabs on the booking page (option, off by default)

- Owner's request 2026-12-06: with a 20 or 30 min rhythm the time list gets long on a phone.
- Réglages → Salon → **Heures en onglets** (`businesses.time_tabs`, migration 061, default off).
- On: the time step shows three tabs, Matin (before 12:00) / Après-midi (12:00–16:59) / Soir (17:00+), each with
  its number of free times; only the chosen tab's times are listed. Parts without free times get no tab; with only
  one part, no tabs at all. It opens on the first part with times, keeps the client's tab while it still has times,
  and jumps to the right tab after "Prochaine disponibilité".
- Off (default): unchanged, one list with Matin / Après-midi / Soir headings.
- Display only: the server checks times exactly as before. Rules: `lib/barbershop-slots.ts` (`partsWithSlots`,
  `shownPart`), tests `tests/unit/barbershop-time-tabs.spec.ts`.

### 4.32 Automatic WhatsApp reminders the evening before (option, off by default)

- Owner's decision 2026-12-06: build it ready, switch it on only for a salon that asks (and pays for its own
  WhatsApp Business number). The free one-tap reminders on Aujourd'hui (`reminders-card.tsx`) stay for everyone.
- Switch: Réglages → Salon → **Rappels WhatsApp automatiques** (`businesses.auto_reminders`, migration 062).
  It appears only when the shop has `meta_whatsapp_phone_number_id`, `meta_whatsapp_access_token` and
  `wa_template_reminder` filled; otherwise one line says "service sur demande".
- When: the 5-minute job (`/api/cron/barber-nudge`) sends, the day before, between **18:00 and 21:00** shop time,
  one message per visit of tomorrow (pending/confirmed, not a waiting move request, usable phone).
- Never twice: visits already reminded by hand are skipped; the mark (`notification_log`, type `reminder_auto`,
  ref = visit id + time) is written before sending. A moved visit gets a new reminder for its new time. A failed
  send is marked `reminder_auto_failed`, not retried, and shows as "not reminded" in Aujourd'hui so the barber
  can send it by hand. Errors are logged without the token.
- Message: an approved Meta template (category **utility**, language fr) with 4 variables: {{1}} name,
  {{2}} day, {{3}} time, {{4}} shop. Suggested text: "Bonjour {{1}}, petit rappel : vous avez rendez-vous demain,
  {{2}}, à {{3}} chez {{4}}. À bientôt !"
- Rules: `lib/barbershop-auto-reminders.ts` (tests `barbershop-auto-reminders.spec.ts`); sending:
  `lib/barbershop-auto-reminders-run.ts`, `sendWhatsAppBody` in `lib/whatsapp.ts`.
- **Setting up a salon that asks** (about 1–3 days, mostly Meta's checks):
  1. The salon gets a phone number used only for WhatsApp Business API (it can't stay in the normal WhatsApp app).
  2. Meta Business account → WhatsApp → add the number, verify the business, add a payment card (Meta bills the
     salon or us directly).
  3. Create the template above (utility, French), wait for approval (minutes to a day).
  4. Create a permanent system-user token.
  5. The owner fills the 4 fields for that shop in Supabase (guarded SQL from Claude), then the salon turns the
     switch on.
- **Cost** (Meta list prices from 1 Oct 2026; Tunisia is in "Rest of Africa"): utility template ≈ **$0.004 per
  delivered reminder** (≈ 0.013 TND). Via Twilio: + $0.005 Twilio fee per message (≈ $0.009 in all). Worst case a
  busy shop, 40 visits a day × 30 days = 1,200 reminders a month: ≈ **$5 (≈ 15 TND) direct with Meta**, ≈ $11
  (≈ 35 TND) via Twilio. SMS through Twilio to Tunisia is ≈ $0.28–0.54 per SMS (≈ $340–650 a month for the same
  shop), so SMS is not offered. Re-check the prices when a salon asks; they change.

### 4.33 "Ce client a terminé ?" pop-up (barber phone and Aujourd'hui)

- Owner's request 2026-12-07: barbers forget to close visits, which makes the queue, the delay and the takings
  wrong. (Numbered 4.33 because 4.30–4.32 are written on `release/tonight`.)
- **Off by default** (owner's decision 2026-12-07): Réglages → Salon → **Rappel « Ce client a terminé ? »**
  (`businesses.close_popup`, migration 063). Read apart by `lib/barbershop-close-popup-flag.ts`: if the column is
  missing or the read fails, the pop-up stays off and the screens load as usual.
- Where: the barber's `/moi` (today only) and the owner's Aujourd'hui (respects the barber filter; shows the
  barber's name when the shop has several). Works while the screen is open (both refresh every minute); the
  push "Ce client a terminé ?" (4.18) still covers a closed app.
- When: a visit still open (pending/confirmed) **5 minutes after its planned end**, ended less than 12 h ago.
  Earliest first, "+ n autre(s) client(s) à clôturer" when several. Not shown while another sheet is open.
- Buttons: **Terminé** and **Encaisser** are the screen's own (same "à quelle heure ?" question after 15 min,
  same payment); **Plus tard (10 min)** hides that visit for 10 minutes on this phone (localStorage), then it
  comes back. Nothing is changed without a tap.
- Rules: `lib/barbershop-close-reminder.ts` (tests `barbershop-close-reminder.spec.ts`); UI
  `components/barbershop/close-popup.tsx`.

### 4.34 Header bell = "are notifications on for this phone?"

- Owner's report 2026-12-08: the bell at the top of every screen "does nothing beside sending the user to the
  notifications settings" (a leftover Pronto link). Step B of two: the bell now tells the truth about this
  phone; step C (later) adds a real list of recent shop events inside the same panel.
- Where: on phones, the black top bar (next to the shop name, `BarberShell`) and the black top bar of the
  barber's `/moi`; on computers, the page Header (owner's feedback 2026-12-08: the bell must be in the top bar,
  not in the page title row). Legacy
  (non-barbershop) screens keep the old link (`components/layout/shell-mode.tsx` tells the Header which shell
  it is in).
- **Red dot** (`alertsNeedAttention`, `lib/barbershop-push.ts`) while this phone *could* receive "Nouveau RDV"
  but does not: not asked yet / subscription missing (`ready`), iPhone in Safari not from the home screen
  (`ios-install`), or blocked in the phone's settings (`denied`). No dot when on, while checking, when the
  browser cannot do it at all, or when the site has no push key.
- Tap = small panel with the same card as Réglages → Notifications: **Activer** right there (then the test
  notification), the iPhone steps, the "blocked" explanation, or "Activées ✓" with Test / Désactiver.
- **"Pas sur cet appareil"** (for a shop computer, say) hides the dot on this device only (localStorage
  `bb_alerts_not_here`); "Réafficher" undoes it. The bell itself stays.
- Always in step: the bell, the Today banner and the settings card re-check after any change made on the page
  and whenever the app comes back to the screen (someone may have changed the phone's notification settings).
  The Today banner now also disappears the moment notifications are turned on from the bell.
- No switch, no migration: it replaces a confusing link and adds no message to anyone.

### 4.35 Notification list in the header bell (always on)

- Owner's request 2026-12-08 (step C after 4.34). **Always on, for every shop and every person, no switch**
  (owner's decision 2026-12-09, replacing the first "off by default" switch): the list works whether or not that
  person turned on phone notifications. Turning phone notifications on stays the **Activer** button in
  Réglages → Notifications (and the 4.34 red dot). Only before migration 064 runs (table missing) does the bell
  stay the plain 4.34 bell. `businesses.notif_center` (064) is no longer read.
- **What is listed:** only what the phone already receives, written at the moment it is sent (`notifyShop`,
  `lib/shop-events.ts`, table `shop_events`, same title and text): Nouveau RDV en ligne · Demande de déplacement ·
  Déplacement accepté/refusé automatiquement · Ce client a terminé ? · Réservations inhabituelles (owner only).
  Not the test notification. Written even when the switch is off or the phone has no notifications, so turning
  it on shows the last 7 days. Last 7 days, 30 at most.
- **Who sees what:** the owner sees every event; a barber sees the ones sent to his phone (his clients, plus
  events for the whole shop), never owner-only ones. Each person has their own "seen" (`shop_event_reads`).
- **Number on the bell** = events this person has not seen **plus** items still "À traiter", counted once
  (`bellBadge`). **Red** while something is new; **orange** once everything is seen but something is still waiting,
  so the bell stays marked until the move is answered or the visit closed (owner's decision 2026-12-09). Opening
  the panel = seen (they keep a blue dot while the panel stays open). Tapping the phone notification also marks it
  seen.
- **"À traiter"** at the top: a move request still waiting, a visit still open after "Ce client a terminé ?"
  (up to 12 h after its end). The state is **never stored**: it is read from the appointment each time the list
  opens (and every minute, when the app comes back, and the instant a notification arrives while it is open).
  Once handled, by anyone or by the automatic choice, the item moves down to "Récentes" with a grey label:
  Acceptée · Refusée · Acceptée/Refusée automatiquement · Expirée · Clôturé · Annulé · Absent · Supprimé.
  Items are never removed by handling; they leave after 7 days.
- **Order and size** (owner 2026-12-08): "À traiter" first, a client to close before move requests, the one
  waiting longest first; then the rest newest first (`sortBellItems`). The panel opens just under the bar the bell is
  in (never over it), at most 60 % of the screen high (3-4 notifications), and scrolls.
- **A tap (bell or phone) always goes through `/n/<id>`**, a server link that checks, at that moment, who is
  signed in, that the event is theirs, and the appointment's current state (rules `lib/barbershop-events.ts`):
  - still to do → the action screen: owner Aujourd'hui move card / "à quelle heure a-t-il fini ?"; barber
    `/moi` move card (with the "gérer les rendez-vous" right; without it, his day + "Le salon va accepter ou
    refuser") / closing question on `/moi?close=`;
  - already handled → the day of the visit (owner Agenda, barber `/moi`) with a note "Déjà traité : …" shown
    once (`components/barbershop/done-notice.tsx`, `?done=` removed from the address right away);
  - information → the day of the visit; deleted visit → today, "Ce rendez-vous n'existe plus";
  - signed out → login; another shop's or someone else's event → their home screen. Never an error page.
  - Also guarded on arrival: Aujourd'hui and `/moi` open the closing question only if the visit is still open.
- **Phone notification bar:** when the list sees an event already seen or handled, it removes that event's
  notification from this phone's bar (same tag). A handled move also replaces its notification on the phones
  (same tag as the request). Pushes cannot be withdrawn from a phone that stays closed: the `/n/` check above is
  what makes a late tap safe.
- Not done (later, owner 2026-12-08): actions history and a monthly report to download. The events kept in
  `shop_events` are the base for it.

### 4.36 WhatsApp messages to clients (option, off by default)

- Owner's decisions 2026-12-09: each salon sends from its **own** WhatsApp Business number and its own Meta
  account (Nouri milano first); everything off by default; a spam protection that stops sending by itself before
  Meta limits the number. Built and tested on the test database with Meta's free test number first.
- Where: Réglages → Notifications → **WhatsApp : messages aux clients** (owner only,
  `components/settings/whatsapp-card.tsx`, actions `whatsapp-actions.ts`). Migration **065**.
- **Connection** (once): Phone number ID, access token, app secret are typed in the card; the token and the secret
  are never sent back to the browser ("enregistré ✓"). The card shows the webhook address
  (`/api/wa/hook/<shop id>`) and a verify token to paste in Meta; subscribe the webhook to `messages` and
  `phone_number_quality_update`. "Vérifier la connexion" asks Meta for the number's name and quality.
- **Main switch** `businesses.wa_enabled` (only once connected) and per message (`businesses.wa_settings`, read by
  `parseWaSettings`, defaults filled in). Modes: **Essentiel** (confirmation, changes, cancellation, reminder),
  **Complet** (+ delay), **Marketing ciblé** (+ "Revenez").
- **Messages** (approved Meta templates, French; names and suggested texts in `WA_TEMPLATES` /
  `WA_TEMPLATE_TEXT`, listed in the card):
  | Message | Template | When |
  |---|---|---|
  | Rendez-vous confirmé | `hj_confirmation` | right after a booking (any source but the night "client fidèle" generator; not move requests) |
  | Changement accepté / refusé | `hj_deplacement_accepte` / `_refuse` | when the barber, owner or automatic choice answers (refused: the kept visit's time) |
  | Rendez-vous annulé | `hj_annulation` | a visit still to come cancelled in the agenda (not a refused move request, not an old visit replaced by a move) |
  | Rappel | `hj_rappel` | 1/2/3/6/12/24 h before or the evening before (18–21 h); a reminder due at night goes the evening before; none if booked inside the window; none if already reminded by hand |
  | Retard important | `hj_retard` | once per visit, when the estimated delay (SPEC 4.16) reaches 15–60 min, for visits 20 min–3 h away |
  | Revenez (marketing) | `hj_revenez` | days since last visit ≥ the client's average gap + grace days; ≥ N visits; no coming booking; ≤ 120 days; once per absence; daily maximum |
- **Clients' consent**: two boxes on the booking page, never pre-ticked: "Recevoir ma confirmation et mes rappels sur
  WhatsApp" (`clients.wa_optin`) and, under it, "offres du salon … STOP" (`clients.wa_marketing`). An unticked box
  changes nothing; ticking again gives an "injoignable" number another chance.
- **Number check**: a delivered message marks the client `wa_status = ok`; Meta error **131026** marks him
  `unreachable` (no more messages until he ticks the box again). 131026 is not proof of a fake number (old app,
  terms not accepted…). Undelivered messages are not charged.
- **Spam protection** (`businesses.wa_pause`): quality 🟡 / event FLAGGED → marketing stopped; 🔴 / DOWNGRADE →
  only confirmations, changes and cancellations. Checked about once an hour (`quality_rating`) and on Meta's
  webhook; the owner's phone is told. Only the owner's **Reprendre** lifts it. STOP / ARRÊT (also ستوب) or Meta
  error 131050 → never marketing again (START undoes it). Reminders, changes, cancellations and marketing only
  between 9 h and 20 h. Other replies are forwarded to the owner's phone as a notification (an API number has no
  chat app).
- **Cost**: each message is stored in `wa_messages` (kind, Meta id, status, cost). The card shows the month's
  messages by kind, the estimated cost in $ and ≈ DT, and a bar against the **monthly budget**; marketing stops when
  the budget is reached, booking messages never stop for money. Prices editable in `wa_settings`
  (defaults $0.004 utility, $0.0225 marketing).
- **Never twice**: a row is claimed first (unique shop + `dedupe_key`), then sent. Runs every 5 min in the
  `barber-nudge` job, right after a booking / move answer / barber cancellation, and on the card's "Vérifier les
  envois maintenant" (the test database has no scheduled job). The older evening reminder (4.32) skips shops on
  this feature.
- Test: "Envoyer un test" sends Meta's `hello_world` or any template with sample values to a typed number (with
  Meta's test number, only its registered test recipients receive).
- Rules `lib/barbershop-wa.ts` (tests `barbershop-wa.spec.ts`), sending `lib/barbershop-wa-run.ts`, webhook
  `app/api/wa/hook/[businessId]/route.ts` (signature `lib/barbershop-wa-sign.ts`).

### 4.37 "Encaisser" sheet for the owner (Aujourd'hui and Agenda)

- Owner's request 2026-12-08/09: "Encaisser" used to open the full Caisse (`/pos`), built for shops selling many
  items: a "Services" tab inviting wrong choices, the charged line in a tiny scroll box, the client asked again, the
  bottom bar jumping to Recettes. Now **Encaisser opens a sheet on the page itself** (Aujourd'hui, the "À encaisser"
  box, "Ce client a terminé ?", the Agenda): `components/barbershop/charge-sheet.tsx`.
- **Shows:** client (name, number, "Doit déjà … en kridi"), time and barber, the booked lines with prices (an offer's
  difference as its own line), Total, Montant reçu (empty = everything paid; less = the rest is kridi), **Encaisser**
  and **Tout en kridi** (only with a client file). Annuler stays on the page.
- **Owner tools** (only the owner reaches Aujourd'hui and the Agenda; barbers keep their own /moi pay sheet, without
  them): **Changer la prestation** (main service + supplements, same rules as the booking page, price recalculated)
  only once the visit has started, so the agenda time never changes here; the visit is updated to what was really
  done (service, price, lines). **+ Remise**: between 0 and the total.
- **Sme77** (owner's request 2026-12-09, "forgive"): a checkbox that appears only when the owner **typed** an amount
  below what is due (an empty box still means "paid in full"). Checked, the missing part is forgiven: it is **not**
  written as kridi (the client's old kridi is untouched), the orange "Reste en kridi" becomes "Sme77 : X (pas de
  kridi)" and "Tout en kridi" hides. A typed **0** + Sme77 = **offert** ("Valider · offert"). It also lets a walk-in
  without a client file pay less (kridi is impossible there). The sale keeps the forgiven amount in
  `transactions.forgiven` (migration **066**, 0 for every other sale) so a month report or the client page can count
  it later; the code only sends that column on a Sme77 sale. Owner only, like Remise.
- **Products:** "Ajouter un produit (caisse complète)" appears only when the shop has the products module on. The full
  Caisse stays unchanged in Recettes for walk-in sales.
- **Server decides** (`app/(dashboard)/dashboard/charge-actions.ts`, maths in `lib/barbershop-charge.ts`, tested):
  owner's session and shop, visit open (pending / confirmed / terminé), not already paid (and migration 058's one-sale
  rule against a double tap or a barber paying at the same time), prices from the database. Sale written like the
  full Caisse: full prices in `items`, money received in `amount`; kridi in `client_ledger` (sale marked refunded if
  that fails); visit set to paid.
### 4.38 "Non encaissés" page (owner)

- Owner's request 2026-12-09 (Ahmed, "Terminé" on 7 Dec, never paid): "À encaisser" lines vanished after 7 days and
  that money never reached Recettes. Now nothing vanishes: older lines wait on their own page until handled.
- **Aujourd'hui → "À encaisser"** keeps the shop's last **N days** (today counts as day 1). N is a shop setting in
  Réglages → Salon: Aujourd'hui seulement / 2 / 3 / 7 jours, **2 by default** (`businesses.unpaid_days`, migration
  **067**, 1..30; read apart, 2 when missing). Under the box (or alone when the box is empty): "Plus anciens : X non
  encaissé(s) →".
- **Page `/non-encaisses`** (`app/(dashboard)/non-encaisses/`), also in the **Plus** menu (and the desktop sidebar)
  with an orange count. Not in the bell (owner's decision). Total at the top ("4 visite(s) · 80 TND"), then:
  - **Terminé, pas encaissé**: status `completed` older than the box. Button **Encaisser** only: it opens the owner's
    Encaisser sheet (4.37), which covers paid, part kridi, Tout en kridi, Sme77 and offert (0 + Sme77). The planned
    "Offert / pas payé" button was dropped (owner, 2026-12-10): Sme77 does it, and one button means no wrong tap.
  - **Pas clôturés**: visits of an earlier day (ended before today) still `pending` / `confirmed`: nobody marked
    anything. Buttons **Encaisser**, **Absent**, **Annuler** (one tap, "Annuler" on the banner puts it back; refused
    if that time was taken meanwhile). Held move requests (`move_state = requested`) are left to the move system.
    Cancelling an old visit never messages the client (WhatsApp only tells about visits still to come).
  - Grouped by day, newest first; up to 300 per part (a note says so beyond).
- **Owner only** (owner's decision): barbers keep /moi and the "Ce client a terminé ?" reminder. Server actions
  (`actions.ts`) check the owner's session and shop, that the visit's time is over and its status (all or nothing
  against a tap elsewhere). Rules in `lib/barbershop-unpaid.ts`, tested (`tests/unit/barbershop-unpaid.spec.ts`).


### 4.39 Fixed service categories (barbershop only)

Decided 2026-12-10 with the owner (SCOPE.md §6, step S1). Before, every shop typed its own category names, so the
booking page could show "Soin" and "Soins" as two groups, and "Barbe" ended up under "Coupes". Now a shop **picks**
a category from a fixed list and can never type one:

**Coupes · Barbe & rasage · Coiffage · Soins visage · Soins cheveux · Couleur · Épilation · Enfants ·
Mariage & événements** (`lib/barbershop-categories.ts`).

- **Stored:** the code in `services.category_key` (migration 068, nullable, checked against the list) and the French
  label in `services.category`, so screens that still read the old text (Caisse) keep working.
- **Réglages → Prestations:** a list instead of the text box; a category is required to save. A service without a
  code shows **"À classer"** (orange); opening it asks for its category.
- **Booking page:** converted services are grouped under the fixed headings, **always in the list's order**, and empty
  categories don't show. Services not converted yet keep today's rule (grouped by their typed text, after the fixed
  groups). An old typed text equal to a fixed label ("Coupes") joins that group, so there is never a second heading.
  **A shop with no codes looks exactly as before.**
- **Sign-up:** the starter services come sorted (Coupe, Coupe + Barbe → Coupes; Barbe, Rasage → Barbe & rasage;
  Coupe enfant → Enfants).
- **Existing shops** are converted once by a guarded script the owner runs after the code is live (Nouri milano:
  "Soin" + "Soins" → Soins visage, "Coupe enfants" → Enfants, Brushing → Coiffage as for Daly coiff; owner's OK
  2026-12-10 "if Anoir isn't harmed"). Only the headings change: the code that computes times, prices and booking rules
  never reads the category. An undo script puts the old typed categories back (tested: the page is then pixel-identical).
- A shop can still create its own service with its own name inside a category. A new category is added by us (one
  line in the list and the database check), never by a shop.

### 4.40 How a client books a service: one question (barbershop only)

- SCOPE.md §6 step S2, owner's OK 2026-12-10. Réglages → Prestations asks **"Comment le client le réserve ?"** with three
  choices instead of "Type Principale / Supplément" + "Réservable seul":
  | On screen | Stored (unchanged columns) | Examples |
  |---|---|---|
  | **Prestation de base** | `kind = 'main'` | Coupe, Coupe enfant |
  | **Extra ou seul** | `kind = 'supplement'`, `bookable_alone = true` | Barbe, Brushing, Soin visage |
  | **Extra seulement** | `kind = 'supplement'`, `bookable_alone = false` | Masque, Wax |
- **No migration, no booking-page change**: the three choices are what the two columns already mean (the booking rules
  only read `bookable_alone` on a supplement, so a base service's old value does not matter). Existing services show
  under the new names.
- **Durations**: with a rhythm preset, an extra may always last **15 min** ("Court") on top of the rhythm's sizes
  (30 min rhythm: 15 / 30 / 60 / 90; 20 min: 15 / 20 / 40 / 60; "1 heure" unchanged 15 / 30 / 45). A base service keeps the
  rhythm's sizes. Online, a 15-min extra alone takes one slot start; coupe 30 + barbe 15 = 45 min holds the next start too
  (grid rules SPEC 4.21 / 4.30 unchanged). "Libre": typed as before. A duration outside the sizes stays marked "hors rythme"
  (Dali's Protéine pro 75 min until step S3).
- "Inclut déjà" (base) and "Un seul choix avec" (extras) are folded under **Plus d'options** (opened by itself when the
  service already uses one).
- An extra turned into a base service is removed from the "Inclut déjà" of other services; a grey note names them.
- A shop whose active services have "Extra seulement" but no base service gets an orange warning (nothing to add them to).
- Changing a type never changes existing bookings. Rules `lib/barbershop-service-type.ts` (tests
  `barbershop-service-type.spec.ts`), screen `components/settings/barbershop-services.tsx`.

### 4.41 Avec temps de pose (barbershop only)

- SCOPE.md §6 step S3. A service may have **three parts**: work, **pose** (the client waits, the barber is free), work
  again. Protéine 15 / 45 / 30 = 90 min. Réglages → Prestations: switch **"Avec temps de pose"**, then Travail / Pose /
  Finition (each ≥ 5 min, by 5). The total is their sum and is **exempt from the rhythm sizes**. Off by default: a
  service without it is one block, exactly as before.
- **Stored** (migration 069, additive): `services.pose_after_min`, `services.pose_min` (both null = no pose; checked
  `≥ 5`, by 5, finish ≥ 5); `appointments.pose_from`, `appointments.pose_until` (both null, or strictly inside the visit).
- **One pose per visit.** With extras the pose service is done last (coupe 30 + protéine = 2 h, pose 0:45–1:30). On the
  booking page an extra with a pose replaces another pose extra, and a main choice with a pose does not offer one. Two
  poses anyway (an offer bundling two) = **one block**, the safe side. "Protéine + Coupe" with its own time is S4 (packs).
- **Online**: only the work parts must be free, so a barbe/coupe can be booked **inside** a pose when its own work fits
  there; a protéine can be booked around a visit already sitting in its pose. A visit with a pose never "overflows"
  (grid SPEC 4.21): it holds its real length, and the **whole visit must fit before closing**. The booking page shows
  "90 min dont 45 min de pose". `/api/book` re-checks with the shop's numbers (never the browser's) and stores the window.
- **Database lock** (`check_slot_availability`): two visits clash only when their **work parts** overlap
  (`appt_work_overlap`). A moved visit **moves its pose**; a changed service or a pose no longer inside the visit drops
  it (one block). `get_booked_slots(_grid)` return a pose visit as two busy ranges.
- **Cancelling** a protéine leaves the visit booked inside its pose untouched (each visit is its own row).
- **Owner / barber** (Agenda "Nouveau RDV", Aujourd'hui walk-in, /moi "Client sans RDV"): the pose gap counts as free;
  a new visit with a pose stores its window. Walk-ins are placed as one block (safe side). Recurring visits: no pose.
- **Cards** (Agenda, Aujourd'hui, /moi): own line "Pose 10:15–11:00 · barbier libre". **Delay estimate** (SPEC 4.19): a pose visit is two
  parts; the visit inside the pose is not pushed back, the finish waits for the pose to end.
- Before migration 069 runs, the booking page, `/api/book`, Réglages and /moi new visits read the pose numbers apart and
  behave as before. The Agenda/Aujourd'hui lists select the new columns: **069 must be applied before this code.**
- Rules `lib/barbershop-pose.ts` (tests `barbershop-pose.spec.ts`).

### 4.42 Extras offered after each main service (barbershop only)

- Owner's request 2026-12-11 (Dali: Barbe is a main service, Protéine pro should not be offered after it).
  Réglages → Prestations → a main service → **Plus d'options** → **"Extras proposés en ligne avec cette prestation"**:
  one chip per extra, all on by default; tap one to stop offering it online after this service.
- Stored in `services.hidden_addons` (migration 070, `uuid[]`, default empty = every extra, as before). Sent only when
  used, so shops that never hide an extra save exactly as before. The list card shows "Sans en ligne : …".
- **Booking page**: the hidden extra does not appear after that main service (other main services unchanged; if none
  is left the extras step is skipped). **`/api/book`** refuses it (`invalid_supplement`), reading the shop's own data.
- **Not limited**: offers (their extras step is unchanged), and the owner's / barbers' own screens (Agenda "Nouveau RDV",
  walk-in, /moi): in the shop the barber decides with the client.
- Extras already in "Inclut déjà" are not listed (they show "Inclus"). A deleted extra left in the list is ignored.
- Before 070 runs, the booking page, `/api/book` and Réglages read the column apart and behave as before.
- Rules `lib/barbershop-cart.ts` (`addOnsFor`, `resolveBooking`), tests `barbershop-cart.spec.ts`.

### 4.43 Manual WhatsApp messages (option, off by default)

- Owner's request 2026-12-11 (N14 in SCOPE): a shop without WhatsApp Business (#11, SPEC 4.36) still sends a
  **confirmation** and a **reminder** in one tap. WhatsApp opens with the text written; the barber presses Envoyer.
  Nothing is sent automatically.
- Switch: Réglages → Salon → **Messages WhatsApp à la main** (`businesses.wa_manual`, migration 071, default off).
  Off = every screen exactly as before.
- When on:
  - **Message picker** (`components/barbershop/wa-picker.tsx`): the WhatsApp button of an Agenda visit and of a
    `/moi` visit opens "Quel message envoyer ?" with only the texts that fit: before the visit **Confirmation ·
    Rappel · Message libre** (+ **Retard** on its day); after it started **Retard** (same day) and **Message libre**.
  - **"Nouvelles réservations à confirmer"** card on Aujourd'hui (owner, filtered by the barber chips) and on `/moi`
    (the barber's own): online bookings still to come, received in the last 3 days. Marked "Ouvert" once tapped.
  - **"Rappels pour demain" on `/moi`**: the barber's own clients (the owner's card on Aujourd'hui is unchanged).
  - **Clients page**: WhatsApp opens with "Bonjour {prénom}, " written (Dali's "Adam" case: an empty chat).
- Texts (`fr.waManual`): first name, shop, "aujourd'hui / demain / mardi 15 décembre", time as "14h30", shop time zone.
- Marks in `notification_log` (server only, `lib/barbershop-wa-actions.ts`): `confirm_manual` once per visit,
  `reminder_manual` per visit and time (a moved visit needs a new reminder; automatic reminders count as sent).
  The owner may mark any visit of the shop; a barber only his own visits.
- Later (#11): the same texts become the Meta templates; shops that connect get them sent automatically and the
  cards hide what was sent. Shops without Meta keep the buttons.
- Rules `lib/barbershop-wa-manual.ts`, tests `barbershop-wa-manual.spec.ts`.
