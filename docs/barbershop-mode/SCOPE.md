# Scope plan: close version 1 (draft for the owner, 2026-12-10)

Status: **proposal, nothing decided yet.** Every block below waits for the owner's OK, one at a time.
Sources: SPEC 4.1–4.38, HANDOFF §0–§5, the code, read-only checks on production and Resend (2026-12-10).

The idea: stop adding new features for a while. First finish what is already started, then repair the
foundations nobody asked for but every shop needs (email, the login page, settings, barber accounts). Then
build the 3 features already agreed. After that, version 1 is **closed**: new ideas wait in a parking list (§8)
and each one already has a place reserved for it.

---

## 1. Everything in one table

### 1.1 Live on Nouri milano (production)

| Area | What exists | SPEC |
|---|---|---|
| Booking page | Barbers, supplements, offers, hourly slots, opening date, owner pre-selected, one visit a week + move requests, delay and queue, flood guard, booking window, "Vous êtes barbier ?" footer | 4.9, 4.12, 4.16–4.17, 4.21, 4.25–4.29 |
| Aujourd'hui | Walk-ins, closing reminders, real end time, "à encaisser", move answers, Encaisser sheet + Sme77, link to Non encaissés | 4.2, 4.10, 4.18–4.19, 4.37 |
| Agenda | Day / week, new appointment, Reporter, absences | 4.3, 4.20 |
| Clients | One phone = one client, kridi, loyal clients | 4.5, 4.13, 4.22 |
| Money | Recettes, cancel a sale, Non encaissés + Pas clôturés | 4.15, 4.23, 4.38 |
| Barbers | Logins on `/moi` with 4 rights | 4.11, 4.24 |
| Alerts | Phone notifications, bell (red dot), notification list | 4.14, 4.34, 4.35 |
| Settings | Reorganised for barbershops, "Avancé" fold | 4.7 |
| Code live but **off** | "Ce client a terminé ?" pop-up (migration 063 not yet run, so it can't be switched on) | 4.33 |

### 1.2 On test only (demo shop), waiting for "publish"

| # | What | Migration | Note |
|---|---|---|---|
| 2 | WhatsApp / SMS buttons after a move answer | — | **Needs a switch first** (rule: new things off) |
| 3 | Missing grants (nothing changes in production) | 060 | Safe |
| 4 | Rhythm presets A / B / C | 059 | Changes how hours are offered online |
| 6 | Times as Matin / Après-midi / Soir tabs, off | 061 | |
| 7 | Automatic WhatsApp reminders, off | 062 | Only useful once #11 is connected |
| 8 | Pop-up switch can be saved | 063 | |
| 11 | WhatsApp messages to clients, off | 065 | Waits for Nouri milano's Meta account |

Recommended "Push B": #3, #4, #6, #7, #8 together (059, 060, 061, 062, 063). #2 after its switch. #11 when Meta is ready.

### 1.3 Planned and agreed (owner, 2026-12-09), not built

| Order | What |
|---|---|
| P1 | Owner changes the service of a booking (freed time not reopened online) |
| P2 | Owner edits after the fact (service / price, even after Encaissé, with a history line) |
| P3 | Client reliability marks (configurable, off by default, calm and private) |
| P4 | History of actions + monthly report to download (includes Sme77 totals) |
| P5 | "Mon rendez-vous": re-check every minute |
| P6 | Settings warning #418 (technical, invisible to the shop) |

### 1.4 Not discussed yet, but necessary (found in this review)

| # | What | Why it matters | Size |
|---|---|---|---|
| N1 | **Emails from we-discipline.com do not work** (§5) | Password reset and sign-up confirmation are unreliable; new shops from the footer can get stuck | Small for us, owner does DNS |
| N2 | **Login page is wrong for barbers** (§4) | It asks for an "Adresse e-mail", shows Google and "Créer un compte gratuit"; a barber has none of these | Small |
| N3 | **Barber first login** (§4) | The barber login never turned on notifications, so the barber misses bookings | Small |
| N4 | **Two different "Encaisser"** (§4) | Owner has the new sheet with Sme77; barbers still have the old form | Medium |
| N5 | **Réglages reorganisation** (§3) | One very long "Salon" tab with 12 switches mixed with name and logo | Medium, in small steps |
| N6 | **A second shop can start alone** | The footer brings barbers to sign up: sign-up → email → onboarding → first booking was never tested end to end since the mode changed | Test + fixes |
| N7 | **How shops will pay** | No subscription, no invoice; "Plan" badge in Réglages means nothing today | Decision first, no code yet |
| N8 | **Know when booking breaks** | Vercel keeps logs 1 hour; nobody is warned if `/api/book` fails | Small (alert to the owner) |
| N9 | **Help inside the app** | Anoir never opened the notification list: features exist but are not discovered | Small (one-line hints, "Nouveau" dots) |
| N10 | **Clean old Pronto code** | Telegram, Viber, old email, inventory, billing still deployed and still in big files | Background, no visible change |
| N11 | **Services system** (§6): fixed categories, 4 time types, waiting time (protein), packs | Every new shop builds a messy menu by hand; Daly coiff (2nd real shop) already shows it | Large, the most important block for a SaaS |
| N12 | **First barber named after the e-mail** ("Jaziridali13") | Sign-up takes the barber name from the e-mail address; clients see it on the booking page | Small (ask "Votre prénom" at sign-up) |
| N13 | **Spam shops still appear** ("Aaa", 9 Dec, after the protection) | Junk shops in the database | Small (check, owner deletes) |
| N14 | **Manual WhatsApp messages without Meta** (owner, 2026-12-11): a shop that can't or won't connect WhatsApp Business (#11) still sends **confirmation** and **reminder** by one tap (WhatsApp opens with the text ready, the barber presses Envoyer). See §1.5 | Most shops will never do the Meta setup; the client feels safer with a confirmation | Small–medium, no migration |
| N15 | **"Continuer avec Google" login** (owner started 2026-12-11: Google Cloud → OAuth client "Application Web") | The Google button on /login needs a Google client set in Supabase, or it fails | Owner: Google Cloud + Supabase (keys never in chat); Claude: test on the live login |

### 1.5 N14: manual WhatsApp messages (owner's OK 2026-12-11: "do it" now; built on test, SPEC 4.43)

**Where a one-tap message with ready text works today (live):**

| Screen | Message | Who sees it |
|---|---|---|
| Aujourd'hui → **"Rappels pour demain"** (folded card) | Reminder for each of tomorrow's bookings, marked "Ouvert" once tapped | Owner, barbers with Aujourd'hui (only their own clients). **Never used yet** in Nouri milano or Daly coiff (0 marks) |
| Agenda → **Reporter** | "Your appointment moved to …" | Owner |
| Absence / closure sheet | "The barber is absent, here is a new link" | Owner |
| Clients page, Agenda visit, `/moi` | **WhatsApp button with no text** (Dali's "Adam" case) | Owner / barbers |
| Loyal-client visits, "petit retard" | Built but switched off | — |

**Missing:** a **confirmation** after a booking; reminders on `/moi` (barber screen) and from the Agenda visit sheet.

**Recommendation (one step at a time, each off by default, each with the owner's OK):**
- **W1 (message picker):** every WhatsApp button (Agenda visit, Clients, `/moi`) opens a small list of ready texts:
  **Confirmation · Rappel · Retard · Message libre**. Fixes the "empty message" problem everywhere at once.
- **W2 ("À confirmer" card):** on Aujourd'hui and `/moi`, new online bookings not yet messaged, one tap each
  (same model as "Rappels pour demain"). Switch: Réglages → Messages → "Messages WhatsApp à la main".
- **W3 (reminders on `/moi`):** the barber sees "Rappels pour demain" for his own clients on his own screen.
- **Bridge to #11 (future):** the same texts become the Meta templates. When a shop connects WhatsApp Business,
  the same events are sent automatically and the cards hide what was already sent (the reminder card already does
  this with automatic reminders). Shops without Meta keep the manual buttons forever, so nothing is wasted.
- No database change (marks go to `notification_log`, like reminders). Texts in French in `barbershop-fr.ts`.
- **Where in the plan:** proposed right after phase S (services), before C; or inside A as the free half of #11.
  Owner to decide (§9).

---

## 2. What "reliable UX" should mean (checklist for every screen)

The owner says features are not reliable to use. Before calling version 1 closed, every screen passes this list
on a 390 px phone, as owner **and** as barber:

1. One main button per screen; the rest is smaller or in a menu.
2. Every destructive tap (Annuler, Absent, Supprimer, cancel a sale) has an undo or a clear confirm.
3. Every list has an empty state that says what to do ("Aucun rendez-vous : + Nouveau").
4. Every switch says in one line **what the client sees** or **what changes in the day**.
5. French only, the same word for the same thing everywhere (one word per action: Encaisser, Reporter, Annuler).
6. After any action, the screen shows the result at once (no reload needed), on both phones.
7. Weak internet: a failed tap says so and can be retried; nothing is half-saved.

Proposed order of the review: Aujourd'hui → Encaisser sheet → Agenda → /moi (barber) → Clients → Réglages →
booking page.

---

## 3. Réglages: today and proposal

### 3.1 Today (what the owner sees)

| Tab | Content |
|---|---|
| **Salon** | Booking link + QR, online booking on/off, opening date, barber pre-selected, move auto-answer + delay, delay estimate, rhythm, public queue, time tabs, auto reminders, close pop-up, Non encaissés delay · then name, phone, address, colour, logo (Avancé: e-mail, time zone, currency, link name, message language) · "Plan" badge · opening hours · upcoming absences |
| **Barbiers** | Barber cards (photo, days off, personal link), barber logins and rights, barber list |
| **Prestations** | Services, supplements, offers |
| **Notifications** | This phone's notifications, WhatsApp |
| **Produits** | Products on/off |
| **Compte** | Login e-mail, password |

### 3.2 What is confusing

- **Salon mixes 4 different things**: who we are (name, logo), the online booking page, the day at the shop
  (pop-up, Non encaissés), and money. Twelve switches in a row with no headings.
- **WhatsApp is split**: "Rappels automatiques" is in Salon, the WhatsApp connection is in Notifications.
- **Rhythm** is chosen in Salon but checked in Prestations (a duration that does not fit is refused there), so the owner sees the reason in one tab and the cause in another.
- **"Plan" badge**: means nothing to the shop today.
- **Link name (slug)** in Avancé: changing it breaks the printed QR and every shared link, with no warning.
- **Message language** (en/es/pt/fr): the product is French only.
- **Brand colour and logo**: fine, but they sit among business fields.
- **Move auto-answer delay** is technical, but sits among the basic options.

### 3.3 Proposal: 6 tabs, simple first, "Avancé" at the bottom of each

| Tab | Shown | Avancé (folded) | Removed for barbershops |
|---|---|---|---|
| **Salon** | Name, phone, address, logo, opening hours, closures / absences | E-mail, time zone, currency, colour | "Plan" badge, message language |
| **Réservation en ligne** | On/off, link + QR, opening date, barber pre-selected, rhythm, times as tabs | Delay estimate, public queue, one visit a week + auto-answer + delay, **link name with a warning** ("le QR imprimé ne marchera plus") | — |
| **Barbiers** | Barbers, photo, days off, personal link, logins and rights | — | Role / e-mail columns (already hidden) |
| **Prestations** | Services, supplements, offers (rhythm shown as a read-only line + link to Réservation) | — | — |
| **Caisse** *(new)* | Non encaissés delay, "Ce client a terminé ?" pop-up, products on/off, later: client marks (P3) | Currency (moved from Salon) | Modules presets |
| **Messages** *(was Notifications)* | This phone's notifications, WhatsApp connection, which messages are sent, **automatic reminders** (moved here), budget | Meta technical fields | Old e-mail / Telegram / Viber blocks (already hidden) |
| **Compte** | Login e-mail, password, later: subscription (N7) | — | — |

Rules for every option: title + one line "what changes"; off by default; the same switch never appears in two places.
Built in small steps (settings file is 1,500+ lines, CLAUDE.md §6): one tab moved per change, tested on the demo shop.

---

## 4. Barber accounts: problems found

| # | Problem | Proposal |
|---|---|---|
| B1 | Login page: "Adresse e-mail", Google button, "Créer un compte gratuit", "Mot de passe oublié" sends an e-mail the barber never gets | Label "E-mail ou identifiant"; a line "Barbier ? Entrez l'identifiant donné par votre patron"; on "Mot de passe oublié", say "Barbier : demandez à votre patron de le changer" |
| B2 | First login: nothing asks the barber to turn on notifications (Nouri's barber login has none) | A first-login screen on `/moi`: turn on notifications (iPhone: add to home screen first), then a 3-line "how it works" |
| B3 | Barbers still cash with the old form (no Sme77, no lines, no client shown) | Give barbers the same Encaisser sheet **without** Remise and "Changer la prestation" (owner only). Sme77 for barbers: owner's choice (switch, off by default) |
| B4 | A barber's old unpaid visits: only the owner has Non encaissés | Keep owner only (decided); check that the barber's "à encaisser" uses the same N-day window so a visit never sits in two places |
| B5 | Barber logins have never been used for a full real day (HANDOFF §3) | A one-day real test with Anoir's barber, a checklist written beforehand |
| B6 | A barber cannot change their own password | Fine by design (owner resets); say it on the login page (B1) |

---

## 5. E-mail (we-discipline.com + Resend): findings

Read-only checks, 2026-12-10:

1. **The Resend domain `we-discipline.com` has status "failed"** (added 25 May 2026). At the DNS provider
   (Namecheap, `registrar-servers.com`) only one of the 3 records exists:
   - MX `send` → `feedback-smtp.eu-west-1.amazonses.com` ✅ present
   - TXT `resend._domainkey` (DKIM) ❌ missing
   - TXT `send` → `v=spf1 include:amazonses.com ~all` (SPF) ❌ missing
   - No DMARC record, and no mailbox for `@we-discipline.com` (replies go nowhere).
2. **The app has no e-mail key in Vercel** (no `RESEND_API_KEY`, no SMTP): the app's own mail code sends nothing.
3. **Sign-up and password e-mails** come from Supabase Auth. Unless custom SMTP was set in the Supabase dashboard
   (to check: Authentication → Emails → SMTP), they leave from Supabase's shared sender: a few per hour at most,
   generic sender, often in spam. In production, **4 of 10 owner sign-ups never confirmed their e-mail** (some may
   be the spam accounts).
4. Clients are reached by WhatsApp, not e-mail: **no e-mails to clients are needed.**

### Proposal

| Step | Who | What |
|---|---|---|
| E1 | Owner (Namecheap) | Add the 2 missing TXT records + a DMARC record (`_dmarc` → `v=DMARC1; p=none;`). I give the exact click-by-click steps. Then "Verify" in Resend |
| E2 | Owner (Supabase dashboard), I prepare the values | Supabase Auth → custom SMTP through Resend, sender `H J'aime <noreply@we-discipline.com>`. Test on barber-test first |
| E3 | Me, on test | The 3 auth e-mails in French with the H J'aime look: confirm sign-up, reset password, change e-mail |
| E4 | Owner decides | A real contact address (e.g. `contact@we-discipline.com` forwarded to his Gmail) for the footer, terms and privacy pages |
| Later | — | Owner e-mails (weekly summary, monthly report P4), never client e-mails |

---

## 6. Services system: one solid model for every shop (N11)

### 6.1 The problem, seen in the real data (read-only, 2026-12-10)

**Nouri milano** (Anoir, 7 services, works):
- Categories typed by hand: "Soin" **and** "Soins" both exist → the booking page shows two separate groups.
  "Coupe enfants" has no category. "Masque" costs 0 TND.
- Everything fits the "1 heure" rhythm (15 / 30 / 45 min). That's why it works for him.

**Daly coiff** (Dali, new shop created today, 7 services):
- **His cuts take 30 min, but his shop is on the 1-hour grid** (the default for new shops). Online, each 30-min
  cut holds a full hour: **about half of his day can't be booked online.** The presets on test don't save him either:
  the "30 min" preset only accepts 30 / 60 / 90, so his 15-min Barbe and Brushing would be refused ("hors rythme").
- "Protéine pro" is typed as one 75-min block, filed in "Coupes". In reality it is 15 min of work + 45 min of
  waiting + 30 min of work = 90 min, and **during the 45 min Dali's hands are free** for another client. Today the
  app can only block the whole time.
- "Barbe" is filed under "Coupes", "Coupe cheuveux" has a typo, and "Coupe enfant" has no category.
- The barber is called "Jaziridali13" (taken from his e-mail address).

**What's wrong underneath:** each shop must invent everything: category names, durations, what a "supplément"
is, "réservable seul", "inclut déjà", "un seul choix avec", and then a rhythm on top. Anoir managed because we
built it around him. The next 10 shops won't. **The fix is not more options: it is fewer decisions, made for them.**

### 6.2 What the others do (research, 2026-12-10)

| App | What they do | What we take |
|---|---|---|
| **Fresha** | Service = price + duration (+ variants per staff). "Extra time": **processing** (client stays, staff free for another booking), **blocked** (cleaning, staff busy, invisible to clients). Add-on groups attached to services. Bundles. Option "**eliminate calendar gaps**": online times only right before or after existing bookings | Waiting time, add-ons attached to services, "no gaps" mode |
| **Booksy** | Processing time placed **inside** the service ("30 min of processing after 50 min"), freely bookable by others. Add-ons (e.g. beard after a cut). **Combos** with sequence and gaps, price = sum or custom. Variants for barbers of different speed | Packs with their own timing |
| **Square** | Service in **3 parts: initial / processing / final**. During processing the stylist can take another client (blow-dry while a colour develops) | **Exactly Dali's protein: 15 / 45 / 30** |
| **Squire** (US barbers) | Add-ons with their own time and price below the main service. A user complained an add-on could be booked alone when it shouldn't | Keep "add-on only" possible, but simple |
| **Tunisia** (Barber Pro Tunis on Setmore, glamour.tn, rezervy.io) | Two or three groups: **Coupe**, **Soins**; the long treatment is sold as a pack ("Application produit + coupe + barbe", 2 h, "Kératine, Protéine, Collagène"). Prices: coupe 7–40 DT, barbe 4–30 DT, coupe + barbe 20–60 DT, soin visage 20 DT and up | French names, few groups, packs for treatments |

Sources: [Fresha extra time](https://www.fresha.com/help-center/knowledge-base/catalog/101630-add-extra-time-to-services-and-appointments-1) ·
[Fresha add-ons](https://www.fresha.com/help-center/knowledge-base/catalog/101649-create-service-add-ons) ·
[Fresha online availability](https://www.fresha.com/help-center/knowledge-base/calendar/496-optimize-online-schedule-availability) ·
[Booksy processing time](https://biz.booksy.com/blog/how-to-use-processing-time-to-get-more-business) ·
[Booksy combos](https://biz.booksy.com/blog/combo-services-encourage-clients-to-book-multiple-treatments) ·
[Booksy variants](https://biz.booksy.com/blog/service-variants-take-control-of-your-service-list-and-price-menu) ·
[Square gap / processing time](https://squareup.com/help/us/en/article/6756-add-gap-times-to-your-square-appointments-services) ·
[Squire](https://getsquire.com/) · [Barber Pro Tunis](https://barberprotunis.setmore.com/) ·
[glamour.tn](https://glamour.tn/en/services/haircut) · [rezervy.io price guide](https://rezervy.io/blog/guide-prix-beaute-tunisie).

Nobody makes the shop invent categories or time logic. Everybody has the 3-part time for treatments. None of them
has our "rhythm" (they use a start-time step + durations + "no gaps"); our rhythm is still right for Anoir.

### 6.3 Proposal: 4 building blocks

**Block 1: fixed categories (a list, never typed).** The shop picks from a list of 9 categories. The booking page
always shows them in this order, and categories with no service are hidden:

| Category | Suggested services (Tunisian names, editable) |
|---|---|
| **Coupes** | Coupe cheveux · Dégradé · Coupe ciseaux · Contour / retouche · Boule à zéro |
| **Barbe & rasage** | Taille de barbe · Contour barbe · Rasage traditionnel (serviette chaude) |
| **Coiffage** | Brushing · Coiffage (cire, gel) · Lavage |
| **Soins visage** | Soin visage complet · Masque (masque noir) · Vapeur · Gommage / nettoyage |
| **Soins cheveux** | Protéine · Kératine · Botox capillaire · Collagène · Masque cheveux · Défrisage |
| **Couleur** | Couleur cheveux · Couleur barbe · Mèches / décoloration |
| **Épilation** | Cire visage · Nez / oreilles · Sourcils (fil ou cire) |
| **Enfants** | Coupe enfant · Coupe bébé |
| **Mariage & événements** | Pack marié · Coiffure de soirée |

A shop can still **create its own service** inside a category ("+ Créer ma prestation"), with its own name. But it
can never create a category. We add categories ourselves when a real shop needs one. That's one line of code, so
"Autre" never fills up with spelling variants.

**Block 2: the "time type" decides almost everything.** When creating a service, the barber picks **one** of 3
types. The type sets the role and the online rule; the duration is a tap on a few sizes that **come from the
shop's rhythm** (Block 4), never typed:

| Type | For | Time | Booking rule (automatic) |
|---|---|---|---|
| **Express** | Barbe, contour, brushing, cire, nez | 15 min (10 in "Sans trous") | Bookable alone **and** as an add-on to any other service. Fits in the gap at the end of a slot |
| **Prestation** | Coupe, enfant, rasage, soin visage, couleur | Sizes of the rhythm (table below) | Bookable alone; Express services can be added |
| **Avec temps de pose** | Protéine, kératine, couleur, masque | 3 parts: **work / waiting / work** (e.g. 15 / 45 / 30) | During the waiting time the barber is **free online for Express and Prestation** that fit entirely inside it. The client is told the total time (1 h 30) |

| Rhythm (Block 4) | Prestation sizes |
|---|---|
| 1 heure (Nouri milano) | 30 · 45 (today's "Soin" and "Long", unchanged) |
| 45 min | 45 · 90 |
| 30 min (Dali) | 30 · 60 · 90 |
| 20 min | 20 · 40 · 60 |
| Sans trous | any multiple of 5 min |

These are the "4 types of timing" you described: Express, Prestation (sizes from the rhythm), Avec pose, plus the
pack (Block 3), which has its own time.

So "supplément" and "réservable seul" disappear from the screen: Express is both, the other types are main
services. One exception stays under "Avancé": **"Seulement en plus d'une prestation"** (e.g. a masque only sold
after a coupe), and **"Pas en ligne"** (salon only).

**Block 3: packs (forfaits) replace "inclut déjà".** A pack is built from services ("Coupe complète" = Coupe +
Barbe; "Protéine + coupe"), with its own price and **its own time**: by default the sum, or a time typed by the
barber. A pack with a treatment can keep the 3 parts, e.g. Dali's "Protéine + coupe" = 15 / 45 / 30 if he cuts
during the final 30 min. What a pack contains is known, so the booking page greys out "Barbe" by itself after
"Coupe complète". No more manual "Inclut déjà". Packs can still have dates (today's offers).
"Un seul choix avec" (two soins that exclude each other) is kept, but filled in automatically for services of
type "Avec temps de pose" (one treatment per visit) and otherwise hidden under "Avancé".

**Block 4: the rhythm stays, with one new choice.** One question: "Un nouveau client toutes les…" with
**20 min · 30 min · 45 min · 1 heure** (Anoir's) and a new option **"Sans trous"**. In "Sans trous" (Fresha's
idea) the page offers the opening time and the times **right after** each booking. Any duration works and the
day never has holes, but clients see fewer choices. Express (15 min) is accepted in every rhythm: it goes
into the end-of-slot margin when there is one; otherwise it adds 15 min and the next online time moves to the
next free slot.
A shop that changes its rhythm sees which services no longer fit and gets the closest size proposed; nothing is
re-timed by itself.
For Dali: rhythm 30 min, Coupe = Prestation 30, Barbe / Brushing = Express 15, Protéine = Avec pose 15 / 45 / 30.

### 6.4 Rules that keep it simple (strict, but not too strict)

1. Every time is a multiple of 5 min, the pose parts too; online times always follow the rhythm.
2. Only one "Avec temps de pose" per visit (a client can't have protein + kératine in one booking).
3. During a pose only Express and Prestation services can be booked online, and only if they end before the pose
   ends. The owner (not the barber, not online) can force anything from the Agenda.
4. A shop never has to answer more than 5 questions to create a service: category, name (suggested), price,
   type, and the 3 numbers if "Avec pose".
5. Everything new is off for existing shops until they open it. **Nouri milano sees no change** (§6.5).

### 6.5 Anoir's shop: how nothing moves

- **Additive database changes only**:
  - a category key next to the typed category;
  - a time type;
  - 2 pose numbers, empty by default;
  - a pack time, empty = sum.

  No column is removed or renamed.
- **His services get a type by matching his current setup**, shown to you first and applied by a guarded script
  you run:
  - Barbe 15 and Brushing 15 → Express;
  - Coupe cheveux 45 and Coupe enfants 45 → Prestation;
  - Soin de visage 30 → Prestation;
  - Masque 30 (add-on only) → Prestation with "Seulement en plus";
  - Coupe Complet → stays a main service with "inclut".

  Converting it into a pack is optional, later, with his OK.
- **His categories are mapped once**: "Coupes" → Coupes, "Barbe" → Barbe & rasage, "Soin" and "Soins" →
  Soins visage, the one with no category → Enfants. **The only visible change on his booking page:** "Soin" and
  "Soins" become one group, and "Coupe enfants" moves under "Enfants". You confirm before.
- **His times can't change**: before going live, a test compares the online times offered for 14 days with his
  exact setup (copied by hand into the demo shop, never his clients), old code against new code. They must be
  identical.
- His rhythm stays "1 heure" (stored as today).

### 6.6 Dali, today, without waiting for code

You decide, nothing done by me: in Daly coiff → Réglages → Salon, switching **off "Créneaux fixes"** puts him in
free mode (his 30-min cuts no longer hold a full hour online). His protein stays one 75-min block until Block 2
exists. Better to tell him its real time is 90 min, so he isn't overbooked.

### 6.7 Building order (each step tested on the demo shop, each with your OK)

1. **S1 Fixed categories**: list, mapping of existing categories, picker in Prestations (no free text), booking page
   order. Small, fixes "Soin / Soins" at once.
2. **S2 Time types**: Express / Prestation with the rhythm's sizes (no pose yet), the new create-service screen, "supplément" and
   "réservable seul" hidden behind the type.
3. **S3 "Avec temps de pose"**: 3 parts, booking page and Agenda show the waiting part (lighter colour), online
   times open during the pose.
4. **S4 Packs**: offers become packs with their own time; "inclut déjà" derived.
5. **S5 Rhythm "Sans trous"** + Express in every rhythm (fixes Dali's case for good).
6. **S6 Sign-up catalogue**: "Que faites-vous ?" checklist by category with Tunisian names and prices,
   pre-ticked basics, suggested packs (Coupe + Barbe), "Votre prénom" for the first barber (N12).

---

## 7. Recommended order to close version 1

| Phase | Content | Rule |
|---|---|---|
| **A. Finish** | Push B (#3 #4 #6 #7 #8), then #2 with its switch, #11 when Meta is ready | No new feature during A |
| **B. Foundations** | E1–E4 e-mail · B1 login page · B2 barber first login · N8 booking alert · N12 first barber's name · N13 spam shops | Small, low risk, mostly invisible to Anoir |
| **S. Services system** | §6.7 S1 → S6, then N6 second-shop test with the new sign-up | Before C: P1 and P2 change services, they must sit on the new model |
| **C. Agreed features** | P1 → P2 → P3, one at a time, each confirmed before building | As agreed 2026-12-09 |
| **D. Make it reliable** | §2 checklist screen by screen · B3 same Encaisser for barbers · §3 Réglages in 6 steps · N9 hints | One screen per change |
| **E. Report** | P4 history + monthly report | Uses `shop_events` |
| **Close** | Version 1 frozen. HANDOFF + SPEC updated. P5, P6, N10 as background tasks | New ideas → §8 |

---

## 8. After version 1: the parking list, with places already reserved

Every new idea must say: who asked, which screen or tab it lives in (below), and that it is **off by default**.
If it fits none of these places, it is version 2.

| Place reserved | For ideas like |
|---|---|
| Réglages → Caisse | Client marks (P3), tips, payment methods (cash / card / D17), daily cash count |
| Réglages → Messages | SMS fallback, new WhatsApp messages, owner e-mails; **other e-mails from noreply@we-discipline.com** (e.g. booking confirmation to the client by e-mail): owner, 2026-12-11, "consider after the scope" |
| Réglages → Compte | Subscription and invoices (N7), several shops for one owner |
| Plus menu | Historique, Rapport du mois, Statistiques |
| Client page | Marks, notes, photos of the cut, birthday |
| Booking page | Reviews, deposit to book, waiting list; **"dont X min de pose" also under the extras step** (owner, 2026-12-11: "we talk later if it's doable"; it is small) |
| Platform / domains | **Several brands** (H J'aime, women's salons, dentists…; owner, 2026-12-12): keep we-discipline.com as company home and for every existing booking link; add each brand's domain as an extra address on the same app; old links redirect forever; Google client holds all domains (one client per brand only if each needs its own consent-screen name); never hard-code the domain in new features. Changing a domain touches: Google origins, Supabase Site URL + redirects, Resend DNS, e-mail logo link, printed QR codes, barbers' home-screen apps + notifications, logins |
| `/moi` (barber) | Own statistics, own monthly report |

---

## 9. Decisions needed from the owner

1. Agree with the order A → B → S → C → D → E (§7)?
2. Réglages in 6 tabs (§3.3): OK, or changes?
3. Barbers get the same Encaisser sheet (B3)? Sme77 for barbers: yes / no / switch?
4. E-mail: OK to start E1 (you add 3 records at Namecheap, with my steps)? Which contact address for E4?
5. N7 (how shops will pay): talk about it now or after version 1?
6. Services (§6): the 9 categories OK (add / remove)? The 3 time types + packs OK?
7. Dali's protein: is the coupe done **inside** the last 30 min (pack "Protéine + coupe" = 15 / 45 / 30, 90 min in all), or **after** it (15 / 45 / 30 + 30 = 2 h)?
8. Dali today: tell him to switch off "Créneaux fixes" (§6.6), or wait?
9. Anoir's booking page: OK to merge "Soin" + "Soins" and move "Coupe enfants" under "Enfants" (§6.5)?
10. ~~N14 manual WhatsApp~~: decided 2026-12-11, "do it" now (built on test).

---

## 10. Progress book (updated at every step)

**How every step goes (no exceptions):**

1. **Understand:** I write in 5 lines what I will build and the edge cases. The owner says OK or corrects. Nothing starts before.
2. **Build:** on its own branch, tested only on `barber-test` (demo shops), never on production, never on Anoir's or Dali's shop.
3. **Check:** `tsc`, unit tests, i18n, then a scripted test on the preview at 390 px, plus screenshots for the owner.
4. **Owner tests** on the preview link.
5. **Publish:** only on the owner's "publish", at night. The migration goes first (the owner runs it), then a live check.
6. **This table** is updated at each move, with the date.

**Status:** ⬜ not started · 💬 waiting for owner's answer · 🔨 being built · 🧪 on test, ready for owner · ✅ owner tested on test · 🚀 live · ⏸️ parked

| Step | What | Status | Branch · migration | Date / note |
|---|---|---|---|---|
| **A1** | Push B: #3 #4 #6 #7 #8 | 🚀 | main `ab204c5` · 059–063 ✓ | Live 2026-12-11 ~00:30 with S2; owner ran 059–063 |
| A2 | #2 tell client after move answer + its switch | 🧪 (switch ⬜) | fix/move-tell-client | Needs a switch before live |
| A3 | #11 WhatsApp to clients | 🧪 | feat/whatsapp · 065 | Waits for Nouri milano's Meta account |
| **B-E1** | DNS records at Namecheap (DKIM, SPF, DMARC) | ✅ | — (owner) | Owner added them 2026-12-11; checked exact; **Resend: verified** 2026-12-11. Sender agreed: "H J'aime" <noreply@we-discipline.com> |
| B-E2 | Supabase Auth e-mails through Resend | 🔨 | — (dashboard) | **barber-test ✓** 2026-12-11: owner set SMTP, test sign-up e-mail delivered via Resend from noreply@we-discipline.com; live database next |
| B-E3 | French auth e-mails (confirm, reset, change) | 🔨 | — (dashboard) | 2026-12-11: 3 templates with logo pasted by owner **directly on production** (his choice); preview delivered to his Gmail; real reset e-mail test next |
| B-E4 | Contact address | 💬 | | Owner picks the address |
| B-B1 | Login page for barbers | ⬜ | | |
| B-B2 | Barber first login (notifications + guide) | ⬜ | | |
| B-N8 | Alert when booking fails | ⬜ | | |
| B-N12 | "Votre prénom" for the first barber | ⬜ | | Daly coiff shows "Jaziridali13" |
| B-N13 | Spam shops check | ⬜ | read-only | Owner deletes |
| **S1** | Fixed categories | 🚀 | main `3c029e2` · 068 ✓ | Live 2026-12-10 ~21:40; Nouri + Daly sorted by owner's script; undo script kept |
| **S2** | Service type in one question (base / extra ou seul / extra seulement) + 15 min for extras | 🚀 | main `ab204c5` · no migration | Live 2026-12-11 ~00:30 with Push B; owner tested 2026-12-10; SPEC 4.40; needs Push B (rhythm sizes) to go live |
| **S3** | "Avec temps de pose" (protein) | 🚀 | main `334c6c0` · 069 ✓ | Live 2026-12-11 ~11:00 (owner: "S3 and now"); off until a service gets a pose; SPEC 4.41 |
| **EX** | Extras offered after each main service (Dali: no Protéine after Barbe) | 🚀 | main c070044 · 070 (test ✓, prod ✓) | Live 2026-12-11; SPEC 4.42; online only, offers and shop screens not limited; prod script `EX-migration-070.sql` |
| **N14** | Manual WhatsApp messages: picker, À confirmer, reminders on /moi, Clients greeting | 🚀 | main c200fb6 · 071 (test ✓, prod ✓) | Live 2026-12-11, off until switched on; SPEC 4.43; off by default (Réglages → Salon); prod script `N14-migration-071.sql` |
| S4 | Packs with their own time | ⬜ | | |
| S5 | Rhythm "Sans trous" + Express in every rhythm | ⬜ | | |
| S6 | Sign-up catalogue | ⬜ | | |
| S-N6 | Second shop from sign-up to first booking | ⬜ | | After S6 |
| **C-P1** | Owner changes the service of a booking | ⬜ | | Agreed 2026-12-09 |
| C-P2 | Owner edits after the fact | ⬜ | | Agreed 2026-12-09 |
| C-P3 | Client reliability marks | ⬜ | | Agreed 2026-12-09 |
| **D-UX** | §2 checklist: Aujourd'hui · Encaisser · Agenda · /moi · Clients · Réglages · booking page | ⬜ | | One screen per step |
| D-B3 | Same Encaisser sheet for barbers | 💬 | | Q3 |
| D-R1…R6 | Réglages in 6 tabs, one tab per step | 💬 | | Q2 |
| D-N9 | Hints / "Nouveau" | ⬜ | | |
| **E-P4** | History + monthly report | ⬜ | | |
| Background | P5 Mon rendez-vous re-check · P6 #418 · N10 old code · B5 real-day barber test | ⬜ | | |
| Decision | N7 how shops pay | 💬 | | Q5 |

### Log (newest first)

- 2026-12-12: **Legal pages on test** (branch feat/legal-pages, owner's request for Google verification): /privacy, /terms rewritten, new /mentions-legales, home "Qui sommes-nous". Waiting for owner: contact e-mail, legal form, address, RNE (`LEGAL` in lib/brand.ts), then publish. Advised: INPDP declaration + lawyer read. v2 (12cf931): SaaS-style legal centre, 5 pages (privacy, terms, cookies, DPA, mentions), MF 1954894LAM000, hosts not named. Details filled (contact@csolusoft.com, SARL, Sfax). 🚀 Live 2026-12-12 (main 7e7f040).
- 2026-12-12: **N15 Google login: owner configured Google Cloud + Supabase**; Claude still has to test the button on the live login page. Multi-brand / domain note added to §8.
- 2026-12-11: **N14 live** (dpl_53bktU1Kz6T5bUDyqm9TnTn6XVfZ). **N15 started** by the owner: Google OAuth client for "Continuer avec Google"; redirect URI = Supabase prod callback.
- 2026-12-11: **N14 on test** (manual WhatsApp, owner's "do it"). W1 picker, W2 À confirmer, W3 reminders on /moi,
  plus Clients greeting; one switch (migration 071, applied in barber-test; the owner was told a setting needs one
  field). Preview at 390 px, demo shop: switch on; online booking tomorrow 15:00 → "À confirmer" on Aujourd'hui,
  confirmation text correct, "Ouvert" after reload; Agenda picker = Confirmation · Rappel · Message libre; Clients link
  "Bonjour E2E-WA, "; demo barber login "e2ebarbiera" created (password in ~/barbershop-test-db, never shown): /moi shows
  both cards, reminder marked "Ouvert" by the barber; started visit offers only Retard · Message libre. 5 new unit tests.
- 2026-12-11: owner asked for manual WhatsApp confirmation / reminder for shops without Meta → **N14** added (§1.4,
  §1.5) with today's inventory and recommendation W1–W3; waiting for the owner's OK and its place in the plan.
  Pose note on the extras step parked in §8 (Booking page).
- 2026-12-11: **EX live** (extras offered after each main service, owner's "Publish"). Owner ran 070 on prod first
  (verified: 24 services, 0 hidden). Deployment dpl_7MoRWiVQAtVggfAiXnMRkA88vdbq READY; Nouri milano and Daly coiff
  online times identical before/after (7 checks); no new runtime errors. Rollback = dpl_6vLL42sDtjRr7aTcsCN4hdFASsP7 (S3).
- 2026-12-11: **EX on test** (extras offered after each main service, owner's "go on"). Migration 070 applied in
  barber-test. Preview at 390 px, demo shop: "Protein" set to not offer "Soin de visage" → Réglages card "Sans en ligne :
  Soin de visage"; booking page after Protein shows only Brushing, after Coupe Complet both; server refuses Protein + Soin
  de visage (invalid_supplement), accepts Protein + Brushing. Test bookings cancelled. Waiting for owner's test.
- 2026-12-11 ~11:00: **S3 live** (main `334c6c0`), daytime at the owner's request. Live check: Nouri milano's online times
  identical before/after; Daly coiff's lost only 14:00, booked online by a real client at 10:50 between the two records;
  no new runtime errors. Same day: Dali's question about the Clients page WhatsApp button answered (it only opens the
  chat, by design; the message in Youssef's chat was the "Reporter" text sent the evening before).
- 2026-12-11 ~08:15: **owner ran 069 on production** (before the code, the right order). Checked read-only: 4 columns,
  2 checks, `appt_work_overlap`, double-booking check and both busy-time functions updated, grants unchanged (anon can
  still read busy times); no service or visit has a pose; Nouri milano's busy times = 1 row per visit (29 / 29, next 3
  days); live booking pages of Nouri milano and Daly coiff load with their times. The live code (without S3) is unaffected.
- 2026-12-11: **S3 on test** (branch `feat/pose-time`, owner's "let's continue"). Migration 069 rehearsed in barber-test
  inside a rolled-back block (busy times of 12 barber-days identical without poses), then applied there. Preview test at
  390 px: copy of Daly coiff, Protéine pro set to 15 / 45 / 30 — card "90 min dont 45 min de pose", last online time 17:00
  (ends 18:30, closes 19:00); through the real booking server: protéine 10:00 ✓, barbe 10:45 inside the pose ✓, coupe 11:00
  on the finish refused, protéine 18:00 refused (after closing), coupe 12:00 ✓; protéine moved 17:00 → 15:00 took its pose
  along (15:15–16:00); cancelling the 10:00 protéine left the 10:45 barbe. Demo shop: Réglages switch + Travail / Pose /
  Finition (44 refused with a hint, total 90 shown, edit refilled 15 / 45 / 30); Agenda card shows the pose on its own line.
  Anoir and Dali: nothing changes until a service gets a pose (off by default). Waiting for owner's test.
- 2026-12-11 ~00:30: **Push B + S2 live** (main `ab204c5`), owner's "publish". Built as `release/push-b-s2` =
  release/tonight with #2 and #11 reverted (a first cherry-pick attempt was missing Push B parts and was thrown away
  before anything was pushed). Owner ran 059–063 (checked: columns there, every shop rhythm empty = "1 heure", switches
  off). Live check: Nouri milano's and Daly coiff's online times identical to the record taken just before (one case had
  not finished loading in the "before" record); no runtime errors. #2 and #11 stay on test.
- 2026-12-10 ~23:00: **S2 tested by the owner** on the preview. Read-only check for publishing: Nouri milano has no base
  service marked "réservable seul", all 7 durations fit "1 heure" (15/30/45), his "Inclut déjà" (Coupe Complet 2, Coupe
  cheveux 1) are kept and shown under "Plus d'options". Daly coiff: only Protéine pro 75 is "hors rythme" (comes from Push B,
  not S2).
- 2026-12-10 ~22:40: ~~S2 tested by the owner~~ correction: the owner could not sign in on the preview yet (sign-in "doesn't respond"); found: Google sign-in is not set up on barber-test, and the error message appears at the top of the form. Earlier note kept for the live check: Live check (read-only): production still `3c029e2` (S1);
  Nouri milano's and Daly coiff's 14 services unchanged; online bookings still coming in after S1 (Nouri 9 in 24 h, last
  22:31 Tunis; Daly 4). S2 waits for Push B to be published.
- 2026-12-10 ~22:20: **S2 on test.** Preview test at 390 px on the demo shop (30-min rhythm): Brushing 15 min no longer
  "hors rythme"; extras get "Court · 15 min", base services don't; "Plus d'options" folded (opens by itself when used);
  an included extra turned base is removed from "Inclut déjà" with the note; test services deleted, demo data checked
  identical. Waiting for owner's test.
- 2026-12-10 ~22:00: **S2 agreed and built.** Change from the plan: "Express = 15 min" would have stopped Anoir's 30-min
  Soin de visage from being booked alone or added, so type and duration became two separate questions. Same stored
  columns (no migration, booking pages unchanged). Unit tests incl. Nouri's and Dali's real service lists, the 30-min grid
  case (coupe 30 + barbe 15 holds the next start). Preview test next.
- 2026-12-10 ~21:40: **S1 live.** Owner asked to publish now. Clean S1-only branch on top of the live version (release/s1-categories),
  checks + preview test passed. Owner ran 068 (checked), code published (main `3c029e2`), live pages checked unchanged,
  then owner ran the sorting script: Nouri "Coupes · Barbe & rasage · Coiffage · Soins visage · Enfants", Daly "Coupes ·
  Barbe & rasage · Coiffage · Soins cheveux · Enfants"; service cards (names, times, prices) identical to before.
  Undo: `S1-2-annuler-si-besoin.sql` (owner) + Vercel rollback.
- 2026-12-10: owner: Anoir's Brushing → Coiffage too, "if Anoir isn't harmed". Checked: only the heading changes
  (no code for times, prices or rules reads the category). **Undo script** written and tested on the copies: the copy of
  Anoir's page went back pixel-identical to today. Conversion re-run: "Coupes · Barbe & rasage · Coiffage · Soins visage · Enfants".
- 2026-12-10: **S1 on test.** Branch `feat/service-categories` (commit 632d4cb), migration 068 applied in barber-test,
  preview built. Checks: tsc, vitest 440, node 42, i18n. Copies of Nouri milano and Daly coiff in barber-test
  (`copie-nouri`, `copie-daly`, services only). Booking page before: "Barbe · Coupes · Soin · Autres" (identical to
  today) → after the script: "Coupes · Barbe & rasage · Soins visage · Enfants". The script refuses when a service is not in its
  list (tested). Réglages: list of 9, "Choisissez une catégorie." without one, "À classer" on old services, saved
  then deleted a test service. To publish: 068 first (owner), then the code, then the conversion script (owner).
  Publishes after Push B (the branch starts from release/tonight).
- 2026-12-10: owner's answers: start with S1; the 9 categories as listed; Dali's protein + coupe = cut inside the last 30 min (1 h 30 in all); Anoir's "Soin" + "Soins" merged and "Coupe enfants" moved under Enfants: yes.
- 2026-12-10: plan written (§1–§9) and the progress book opened. The owner agreed to work through the scope on test.
