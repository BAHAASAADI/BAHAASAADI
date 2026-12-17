# iZone — Only Apple Products

Website and business dashboard for iZone, an Apple reseller with physical shops.

Customers can:

- **Buy an iPhone**: browse live stock across every shop, filter it, open a phone's page, and contact iZone on WhatsApp, ask a question or request a reservation. There is no online payment.
- **Sell an iPhone**: use an 8-step trade-in calculator that gives a transparent estimated offer, then send an enquiry with photos or contact iZone on WhatsApp.

The owner controls the business from **/admin**: phones and stock, buying prices, selling prices, market updates, shops, transfers, trade-in enquiries, customer requests, sales and purchases, currencies, website content and the team.

The design is black with white light, uses the iZone logo, and works in **English, French and Arabic (right-to-left)**. Prices are in the main currency you choose (DZD for the shop in Chlef); other currencies (EUR, PLN) can be switched on in the dashboard, with exchange rates you enter yourself. An **AI assistant** answers visitors' questions in their language.

---

## Technology

| Layer | Choice |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| Backend & database | Supabase (PostgreSQL, Auth, Storage) |
| Security | Row level security on every table; business rules in database functions |
| Hosting | Vercel (website), Supabase (database, files, logins) |
| Tests | SQL tests for business rules and security, plus a Playwright end-to-end suite |

### Decisions worth knowing

- **The database is the source of truth for prices.** The trade-in estimate is calculated by the database function `estimate_trade_in`. When a customer submits an enquiry, the server recalculates the offer, so a customer cannot change it.
- **Buying prices and selling prices are completely separate.**
  - Buying prices are what iZone pays customers. They are kept per model and storage, in the main currency.
  - Selling prices are set per phone, in that phone's currency.
- **Sold phones disappear automatically.** The database will only let a phone become "sold" through a recorded sale. Visitors can never read sold, hidden or unpublished phones.
- **Every price change is recorded.** Database triggers log selling prices, buying prices, deductions and exchange rates, with who changed them, when, and an optional note.
- **Nothing changes prices automatically.** Market updates happen only when an owner or manager submits them.
- **Money history stays correct.** Each sale and purchase also stores its value in the main currency at the exchange rate of that day. Profit reports are therefore not affected by later rate changes.
- **Cost data is private.** Purchase costs, IMEI numbers and internal notes live in tables that only staff can read.
- **Rendering.** Pages are always rendered live on each request, because stock and prices change all the time. Next.js 16's "Cache Components" mode is switched off; this uses the framework's documented earlier rendering model.

---

## Project structure

```
src/
  app/[locale]/…            public website (home, buy, buy/[inventoryId], sell, shops, contact, faq, search, legal pages)
  app/admin/…               dashboard (login, password reset, all management pages, CSV export)
  app/admin/actions/…       server actions (each checks the user's role; the database enforces it again)
  components/               UI (site, sell wizard, admin)
  lib/i18n/dictionaries/    en, fr, ar, pl translations
  lib/data/public.ts        public queries (anonymous; sees exactly what customers see)
  proxy.ts                  language routing + dashboard session refresh
supabase/
  migrations/               schema, functions, security, reference data, dashboard functions
  tests/database.test.sql   SQL tests for business rules and security
e2e/                        Playwright end-to-end tests
public/brand/               iZone logo, shop photo, social image
```

---

## Setup (about 20 minutes)

### 1. Create the Supabase project

1. Create a project at [supabase.com](https://supabase.com). Choose a region close to your shops.
2. Open **SQL Editor** and run the ten files in `supabase/migrations/` **in order**, pasting each file and clicking *Run*:
   1. `20261119000001_schema.sql`
   2. `20261119000002_functions.sql`
   3. `20261119000003_security.sql`
   4. `20261119000004_reference_data.sql`
   5. `20261119000005_admin_rpc.sql`
   6. `20261119000006_grants_specs_customers.sql`
   7. `20261119000007_accessories.sql`
   8. `20261119000008_exchange.sql`
   9. `20261119000009_social_giveaways.sql`
   10. `20261119000010_izone_social_links.sql`

   Alternatively, with the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`.

   This creates every table, rule and security policy, the two photo buckets, the iPhone models from X to 18 Pro Max with their technical specifications, the default deductions, FAQs and legal pages. It does **not** create any phones, shops, buying prices or reviews.

   Permissions are granted explicitly, so the app works whether or not your project exposes new tables to the API by default. Visitors can only read the public catalogue and content; everything else goes through row level security.

### 2. Configure authentication

In **Authentication → Sign In / Providers → Email**:

- Turn **off** "Allow new users to sign up". Only people you add can sign in.

In **Authentication → URL Configuration**:

- **Site URL**: `https://www.your-domain.com`
- **Redirect URLs**: add `https://www.your-domain.com/admin/auth/callback` (needed for password-reset emails).

### 3. Create your owner account

1. Go to **Authentication → Users → Add user → Create new user**. Enter your email and a strong password, and tick *Auto confirm*.
2. In the **SQL Editor**, run:

   ```sql
   select public.add_admin('you@example.com', 'owner', 'Your Name');
   ```

### 4. Environment variables

Copy `.env.example` to `.env.local` for local development, and add the same values in Vercel.

| Variable | Where to find it | Required |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL | yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) | Supabase → Project Settings → API keys → anon / publishable | yes |
| `NEXT_PUBLIC_SITE_URL` | Your domain, e.g. `https://www.izone.com` | yes |
| `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`) | Supabase → API keys → service_role / secret | optional; lets the owner create team accounts from Dashboard → Team. Server-side only. |
| `RESEND_API_KEY` | [resend.com](https://resend.com) → API Keys | optional; enables email alerts to the team |
| `NOTIFY_EMAIL_TO` | Your email address(es), comma separated | with `RESEND_API_KEY` |
| `ANTHROPIC_API_KEY` | [platform.claude.com](https://platform.claude.com) → API keys | optional; turns on the AI assistant. Server-side only. |
| `NOTIFY_EMAIL_FROM` | A sender on a domain verified in Resend, e.g. `"iZone <alerts@izone.com>"` (keep the quotes) | with `RESEND_API_KEY` |

Credentials are never placed in the code. The browser only ever receives the public anon/publishable key, and row level security protects all data.

### 5. Run locally

```bash
npm install
npm run dev        # http://localhost:3000
```

### 6. Deploy to Vercel

1. Push this repository to GitHub and import it in [Vercel](https://vercel.com/new). The framework is detected automatically.
2. Add the environment variables from step 4, then deploy.
3. Add your domain under **Settings → Domains**, and use it for `NEXT_PUBLIC_SITE_URL` and in the Supabase URL settings.

### 7. First steps in the dashboard

Sign in at `/admin/login`. The overview shows a **Getting started** checklist:

1. **Shops**: add each shop with its name, address, city, country, telephone, WhatsApp number, opening hours, Google Maps link and currency.
2. **Settings**: choose the shop shown in the website's top bar, the main WhatsApp number, email, your TikTok and Instagram links, and up to six video links for the homepage.
3. **Currencies**: check and confirm the exchange rates. The starting rates are only placeholders and are marked "not confirmed".
4. **Buying prices**: enter what you pay for each model and storage. Until a price exists, the calculator tells customers you will send them an offer.
5. **Inventory → Add phone**: add your stock with photos.
6. **Website content**: add genuine customer reviews (the section stays hidden until you do), and review the FAQ and legal pages in each language.
7. **iPhone models**: check the iPhone 18 entries as Apple confirms storage options and colours. "iPhone 18" is created inactive.

---

## How the trade-in estimate works

```
estimate = base price (like new, fully working, all original)
           − condition deduction      (global %, or your explicit price for that condition)
           − battery band deduction   (e.g. 90–100% 0%, 85–89% 5%, 80–84% 10%, below 80% 20%)
           − each technical defect    (Face ID, cameras, screen, touch, speakers, microphone, charging, buttons, water damage, other)
           − each replaced component  (screen, battery, cameras, other)
```

- Percentages are taken from the base price. Fixed amounts are in the main currency.
- The result is rounded **down** to the currency's rounding step and is never below the minimum offer.
- Every value is editable in **Buying prices**.
- Bulk changes are made in **Market updates**.
- In each enquiry you can set a **final offer** that overrides the estimate.

Customers always see this text:

> "This is an estimated offer based on the information provided. The final purchase price will be confirmed after physical inspection of the device."

---

## Roles

| | Staff | Manager | Owner |
| --- | :-: | :-: | :-: |
| Add/edit phones, upload photos, reserve, record sales, transfer | ✓ | ✓ | ✓ |
| Add accessories, adjust their stock, record accessory sales | ✓ | ✓ | ✓ |
| Trade-in enquiries, customer requests | ✓ | ✓ | ✓ |
| Change selling prices, buying prices, deductions, market updates | | ✓ | ✓ |
| Delete phones, reverse sales, shops, models, website content, exchange rates | | ✓ | ✓ |
| Change accessory prices, delete accessories, reverse accessory sales | | ✓ | ✓ |
| See giveaway entries | ✓ | ✓ | ✓ |
| Create and edit giveaways, draw the winner, remove entries | | ✓ | ✓ |
| Settings, add currencies, change the main currency, team | | | ✓ |

These rules are enforced in the database, so they also apply to any direct use of the API.

---

## Customers and alerts

- **Customers** (dashboard): everyone who sent a trade-in enquiry, reservation, question or message, plus customers recorded on sales, identified by telephone number. Each customer page shows their trade-ins, requests, phones bought and phones sold to iZone, with internal notes and one-click WhatsApp/call.
- **Email alerts** (optional): with Resend configured, the team receives an email for every new trade-in enquiry (model, condition, battery, defects, estimate, photos count, customer, preferred shop, WhatsApp link and a link to the enquiry), reservation, question and contact message. Without it, the dashboard badges show new items.

## Exchange

The main action on the website (the brightest button on the homepage, and "Exchange" in the menu): a customer trades in the phone they have towards a phone in stock and sees the **difference to pay** straight away.

- **The phone you have**: model, storage, condition, battery health, whether everything works and whether all parts are original. It is valued with your **buying prices and deductions**, exactly like the sell calculator. If something doesn't work or parts were replaced, the value is shown as "up to" and the shop confirms it after checking.
- **The phone you want**: any phone in stock that isn't reserved. Each phone's page also has **"Exchange my phone for this one"**, which opens the exchange with that phone already chosen.
- **The difference**: phone price (special offer price if there is one) − value of their phone, in the main currency. If their phone is worth more, it says "We pay you".
- **The request** is saved as a trade-in enquiry marked **Exchange** in **Dashboard → Trade-in enquiries**, with the phone they want and the difference to pay (recalculated by the database, never taken from the browser). The team gets an email alert, and the customer can also send everything on WhatsApp.
- When they confirm, reserve the phone for them from its page, then handle the enquiry as usual.

## Accessories

Cases, screen protectors, chargers, cables, audio and Apple Watch accessories are **sold only** (iZone does not buy them) from a **stock count**, not one record per piece.

- **Dashboard → Accessories**: add an accessory (name, category, which iPhones it fits, colour, new or used, price and optional offer price, shop, pieces in stock) and its photos. On its page:
  - **Adjust stock**: add a delivery (`5`) or remove damaged or lost pieces (`-1`); this is not a sale.
  - **Record sale**: choose the quantity (and a different price if you agreed one). The stock goes down; you can never sell more than you have.
  - Managers and the owner can reverse a sale (the pieces go back in stock), change prices and delete accessories. Past sales are kept.
- **Website → Accessories** (`/en/accessories`, `/fr/accessories`, `/ar/accessories`, in the main menu): only published accessories **with at least one piece in stock** are shown, with "Only 3 left" / "Last one", category filters and a WhatsApp order button that sends the accessory's name, fit and price. When the stock reaches 0 it disappears from the website automatically, and comes back when you add stock.
- The AI assistant knows the accessories in stock.

## TikTok, Instagram and giveaways

Growing the shop's TikTok and Instagram is built into the website.

- **Dashboard → Settings → Social media**: iZone's TikTok (`@izone_store.02`) and Instagram (`@store_izone`) are filled in by the setup; change them or add Facebook here. Links copied with the apps' Share button work too; the tracking part after `?` is removed when you save. Icons appear in the top bar and the footer, and a **Follow iZone** section appears on the homepage under the reviews. If you empty both fields, the icons and the section disappear.
- **Latest videos**: in the same place, paste up to six links of individual TikTok videos (`https://www.tiktok.com/@you/video/…`) or Instagram reels (`https://www.instagram.com/reel/…`). The first three play inside the Follow section. Links that are not videos are refused.
- **Dashboard → Giveaways** (owner and managers create them; staff can view): title, prize, last day and optional rules. While a giveaway is running, the website has a **Giveaway** page (`/en/giveaway`, `/fr/giveaway`, `/ar/giveaway`, linked from the Follow section and the footer). Visitors follow your accounts, then enter with their name, WhatsApp number, optional TikTok/Instagram username and a tick-box agreeing to be contacted on WhatsApp.
  - One entry per WhatsApp number. Entries close automatically at the end of the last day.
  - Every entrant is also saved in **Customers**, so you can message them about later offers. Only people who ticked the box can enter.
  - On the giveaway's page in the dashboard: all entries with WhatsApp links, **Draw a winner** (random; drawing again replaces the winner), a WhatsApp button to message the winner, removing an entry, and **Export CSV**.
- Check the winner's username really follows you before announcing them; the website cannot check that by itself.

## AI assistant

A chat button on every page of the website (bottom corner) answers visitors who need help: how to buy or sell, which phones are in stock and their prices, trade-in "up to" prices, the shops, contact details and how to use the website. It replies in the visitor's language (English, French or Arabic) and links to the right pages.

- **What it knows**: only what is in your dashboard — shops, contact details and social links, phones and accessories for sale, buying prices, the running giveaway and the FAQ for that language — read fresh for every question. It is told never to invent prices, stock, hours, delivery or payment details, and to send visitors to WhatsApp when it doesn't know.
- **What it can't do**: reserve phones, send messages or take payments; it explains which button to use instead.
- **Setup**: add `ANTHROPIC_API_KEY` (see the table above). Without it, the button tells visitors to use WhatsApp.
- **Model and cost**: it uses Claude Opus 5.5 (`claude-opus-5-5`) at low effort with short answers (max 4,096 tokens), and the shop information is cached between questions. If Claude declines a message, the API retries it on a fallback model automatically (`fallbacks: "default"`). To change the model, edit `MODEL` in `src/app/api/assistant/route.ts`.
- **Limits**: 30 questions per visitor address every 10 minutes, 1,200 characters per message, the last 16 messages of a conversation. The conversation is kept only in the visitor's browser tab.
- **Code**: `src/app/api/assistant/route.ts` (endpoint), `src/lib/assistant/context.ts` (rules and shop information), `src/components/site/assistant.tsx` (chat window).

## WhatsApp

Each phone's WhatsApp button opens the shop's own WhatsApp number, or the main number if the shop has none. The pre-filled message contains the model, storage, colour, battery health, price and inventory ID.

The trade-in WhatsApp message contains the model, storage, battery health, condition, declared defects and estimated offer.

Change the numbers in **Shops** and **Settings**.

---

## Testing

- **Database tests**: `supabase/tests/database.test.sql` contains 77 checks of pricing maths, permissions, row level security, sales, transfers, accessories stock and sales, exchanges, giveaways, bulk updates and the main-currency change. Run it against a local Supabase database (Supabase CLI) that has the three test users described at the top of the file.
- **End-to-end tests** (Playwright, 44 tests) cover:
  - store setup;
  - adding and editing a phone with photos;
  - the catalogue and WhatsApp messages;
  - reservations;
  - individual, bulk and special-offer prices and their history;
  - transfers, sales, reversing a sale and deleting a phone;
  - CSV export;
  - the full trade-in flow with photo upload, final offer and adding the phone to stock;
  - staff restrictions;
  - visitors being unable to read private data or write anything;
  - languages and right-to-left layout, currency conversion, and mobile layout;
  - technical details, customer history, email alerts (against a local stand-in for the email service) and the dashboard on a phone;
  - exchange: from the homepage button to the difference, the request in the dashboard, "Exchange my phone for this one" and French;
  - accessories: adding one with a photo, its stock on the website in three languages, sales down to zero (it leaves the website), reversing a sale and adding stock;
  - social links and giveaways: TikTok/Instagram icons and a video on the homepage, refusing a link that is not a video, staff unable to create a giveaway, entering once per WhatsApp number in English, French and Arabic, the entry in the dashboard and in Customers, drawing the winner, the CSV export, and an ended giveaway disappearing;
  - the AI assistant: the chat window, what the website sends to Claude, links in answers, and rejecting malformed requests (against a local stand-in for the Claude API, `e2e/mocks/anthropic-mock.mjs`).

  Both test suites were run against two database setups: one with Supabase's default privileges, and one with no default privileges at all.

  The end-to-end tests need the app running and an empty database with users `owner@izone.test`, `manager@izone.test` and `staff@izone.test`:

  ```bash
  npm run build && npm start -- -p 3100 &
  E2E_BASE_URL=http://127.0.0.1:3100 NEXT_PUBLIC_SUPABASE_URL=… NEXT_PUBLIC_SUPABASE_ANON_KEY=… npm run test:e2e
  ```

  The assistant tests run only when the Claude API stand-in is up: start `node e2e/mocks/anthropic-mock.mjs`, start the app with `ANTHROPIC_BASE_URL=http://127.0.0.1:4011 ANTHROPIC_API_KEY=test`, and set `E2E_ANTHROPIC_MOCK_URL=http://127.0.0.1:4011` for the tests.

---

## Good to know

- **Legal pages** (privacy, terms, trade-in conditions) are sensible templates in English, French and Arabic. Have them reviewed for your country, then edit them in **Website content**.
- **Photos** are resized in the browser before upload, which makes iPhone photos fast to send. Product photos are public. Customers' trade-in photos are private and only the team can view them, through links that expire.
- **Missing pages** show the iZone "page not found" screen and are marked `noindex`. Because pages stream, the HTTP status is 200 rather than 404, which is Next.js's documented behaviour.
- Not included yet, by design: online payment, automatic exchange rates, and automatic market prices.
