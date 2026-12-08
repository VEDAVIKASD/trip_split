# TripSplit 

**Planned together. Settled in seconds.** Group travel planning, participation-aware expenses and reimbursement tracking for the GDG IIT Patna × Hack2Skill PromptWars hackathon.

![Scroll-driven TripSplit landing page](docs/landing.png)

## Handoff

**Published demo:** https://tripsplit-six-zeta.vercel.app/trip/a18a9ca2-7776-4a43-9877-06bb4fa18e15/overview

**Supabase-connected workspace:** https://tripsplit-six-zeta.vercel.app/

In the supplied Supabase project, anonymous authentication is already enabled. Run the complete SQL file **supabase/migrations/001_tripsplit.sql** once in the SQL Editor on a fresh TripSplit schema. It executes in a transaction. The public API reported PGRST205 for public.trips before dashboard setup. If a previous TripSplit schema is already installed, do not rerun this fresh-install script over it. The hosted shared workspace includes your public client configuration; no administrative credentials are needed by the app.

For local connected development, copy .env.example to .env.local, fill in both Supabase values, then run npm ci and npm run dev. On Vercel use the same two public environment variables and rebuild. To build the portable local and hosted connected HTML editions run npm run standalone and node --env-file=.env.local scripts/standalone.mjs --shared respectively.

**Evaluator sequence.** Launch the demo, check the ₹12,600 ledger, open an expense’s allocation details and “Why am I paying this?”, inspect Neha on the Members timeline, then change a fixed booking in Simulator. Switch back to Expenses to see the saved ledger is untouched. Open Settlement, record part of one recommendation, inspect the statement, print the report and reverse the payment if needed.

| Requirement | Implementation and verification |
|---|---|
| Shared membership, invite redemption, RLS, atomic changes, stale revisions | Supabase RPCs plus PostgreSQL policy/integration tests. Hosted two-session test pending SQL installation. |
| Multi-stop route and independent journey modes | Existing map/timeline with accessible insertion/reordering, manual journey times, estimate, booking and timing conflict notice. |
| Precise multi-payer and historical allocation | Integer contributions and consumption, inclusive membership boundaries, future departure permissions, fixed bookings, historical review. |
| Explainability | Per-expense traveller explanation and statement in Settlement with contributions, shares, override attribution and net impact. |
| Participation | Date axis, membership bars, interactive expense markers and eligibility highlighting on persisted trip data. |
| Simulator | Private editable scenario based on the selected trip, including members, dates, regular or fixed expenses and both settlement plans. Equal regular expenses can be reallocated on date changes. Fixed and exact allocations require explicit edits. Scenario has no save-to-ledger action. |
| Settlement | Direct transfer flow, partial/confirmed reimbursements, reversals, progress, personal statements, instructions, WhatsApp, CSV and print. |
| Reports | Completed-trip overview includes analytics, allocations, member statement and printable settlement flow. |
| Verification | 76 automated tests, strict typecheck and production build. Browser smoke suite covers the four financial views on persisted local data. Hosted collaboration acceptance is a separate check. |

**Files changed:** components/Finance.tsx, App.tsx, Route.tsx, lib/statement.ts, domain.ts, app/style.css, the SQL migration, public environment template, standalone build, README, tests and browser scripts. The source archive includes the full application and both distributable HTML files.

After applying SQL, run scripts/live-smoke.mjs with TEST_URL set to the shared URL and CHROME_PATH set to Chromium. It creates a real QA trip and two anonymous accounts. The time-bounded remote update checks exercise separate browser contexts. The local database suite separately checks unauthorized access, membership rules, duplicate requests, conflicts and partial settlements. Browser-based Supabase Auth and hosted Realtime delivery remain unverified until the connected run succeeds.

## Start

Use Node.js 22.12+ or 24 and npm. From this directory:

```bash
npm ci
npm run dev
```

Open http://localhost:3000. With both Supabase settings blank the app uses this browser’s local repository. Choose **Launch Demo Trip** for the prefilled Rajasthan example, **Create New Trip** for an empty workspace, or **Walk through the scenario** at the bottom of the landing page or in My trips.

For a standalone copy, open **dist/TripSplit.html** in a browser. `npm run standalone` regenerates it. The portable edition intentionally selects local mode even if a development machine has backend credentials configured. Its JavaScript, CSS and travel illustrations are bundled. Map tiles need internet access. File-origin storage behavior varies by browser. Keep the file at the same path or run the Next.js server for a stable origin.

## Supabase and deployment

1. Create a Supabase project with a fresh database. In Authentication, enable anonymous sign-ins. A browser gets a genuine authenticated session on its first visit. For a permanent production account, add an account-linking or login flow before relying on session recovery across devices.
2. Run **supabase/migrations/001_tripsplit.sql** in the SQL editor, or link the repository with the Supabase CLI and run `supabase db push`. The migration installs tables, indexes, row security policies, scoped functions and the Realtime publication entry when the standard publication exists.
3. Copy **.env.example** to **.env.local**. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to the project URL and public anon key. Keep privileged keys out of the frontend. Restart Next.js after changing either setting.
4. Deploy this source as a Next.js project on Vercel with the same two public variables. Build with `npm run build`. A partially configured project displays an error. A configured project keeps using the remote repository during outages.
5. Verify the hosted connection with two independent browser profiles. Create an empty trip in one, copy the invite link in Members, redeem it in the other and create an expense. Observe the first browser update. Test reconnect, permissions, stale forms, closure and settlement on your deployed instance. Hosted Auth, cross-device Realtime delivery and Vercel deployment need this final environment check.

Connected My trips includes **Import local trip JSON**. Export the trip in Settings while in local mode, switch to your connected installation, then import that file. The operation creates an independent account-owned trip with historical member records. Other travellers redeem a fresh invite to join under their own authenticated identities. Existing trip-ID collisions are rejected. Historical imported identities do not grant account access.

## Using the workspace

- Search and filter trips. Select an IANA time zone, travel dates, currency and optional budget. INR, USD, EUR, GBP, JPY and KWD use their respective currency precision. Currency locks after expenses have been recorded.
- Use the trip sidebar on desktop or the bottom navigation and Menu on mobile. Theme choice persists. All canonical trip routes support direct entry and the previous /trips/[id] routes continue to work.
- The itinerary keeps an independently scrollable timeline beside the map. Switch between map and timeline on a phone. Edit endpoints, add intermediate stops, reorder by drag or accessible buttons, set journey modes and enter real coordinates. Unchanged leg pairs retain their configuration. New pairs require configuration. In Discovery, save a manual place or a labelled curated Rajasthan suggestion and create a linked expense.
- Local mode includes an identity switcher and an expense-date simulator in Members. Connected mode binds the actor to the signed-in account. Participation history survives departure. Admins can manage roles, review dated allocations, close trips and reopen them. The original owner remains an active admin.
- Add any number of contributors up to group size. Split consumption equally or by exact amounts. Search and filter by payer, participant, category, date and cost type. Details show contributions, shares, exclusions, overrides and a primary-payer reimbursement preview.
- Balances, analytics, settlements and exports read the same ledger. Confirm or reverse a reimbursement, share the current settlement summary, and export expenses, contributions, shares, balances, settlement CSVs or trip JSON from Settings. Closed trips retain analytics and settlement actions.

![Itinerary with map and timeline](docs/itinerary.png)
![Mobile contribution and consumption form](docs/mobile-expense.png)

## Financial model

All allocations and transfers use integer minor units. Decimal text is parsed directly. Equal division uses BigInt quotient and remainder, distributed in stable membership-ID order. A valid expense has a positive amount, a nonempty set of unique positive contributions, and explicit consumption shares. Contributions and shares independently sum to the bill total. Payers and consumers may differ. Editing an expense revalidates both ledgers.

| ₹1,000 shared by four | Paid | Consumed | Net |
|---|---:|---:|---:|
| Aman | ₹700 | ₹250 | +₹450 |
| Riya | ₹300 | ₹250 | +₹50 |
| Karan | ₹0 | ₹250 | −₹250 |
| Neha | ₹0 | ₹250 | −₹250 |

If Riya pays only ₹100 and Aman pays ₹900, Riya owes another ₹150. Net is paid minus consumed. Outstanding equals net plus confirmed payments sent minus confirmed payments received. Reversed entries remain in the audit ledger and stop affecting outstanding balances.

The trip-wide solver searches for a minimum direct settlement for up to eight nonzero balances, with memoization and a debtor/creditor count lower bound. Larger groups use deterministic largest-first matching. The expense-level **primary payer** preview instead routes debtors through the largest contributor, breaking ties by stable ID, and pays out every other creditor. Only the trip-wide ledger records actual settlements. Switching the preview cannot count a payment twice.

Membership eligibility uses the **expense occurrence time** and inclusive join and leave boundaries. Fixed bookings save an explicit list of responsible travellers. New memberships do not rewrite historical shares. A historical inclusion needs admin confirmation and a reason. Changes to membership timestamps flag affected expenses for explicit review. The analytics whole-trip average divides spend by the number of historical members. Individual consumption always uses actual shares.

## Demo

The prefilled itinerary is Delhi → Jaipur → Ajmer → Pushkar → Udaipur. The official hotel, dinner and scooter expenses total **₹12,600**. Neha joined on Day 4 and consumes ₹300. Aman is owed ₹4,900, Riya owes ₹1,700 and Karan owes ₹2,900. The optional **Add ₹1,000 example** action adds the separate multi-payer scenario explicitly. The guided walkthrough starts from the original four-stop itinerary with three members and no expenses.

## Architecture

Next.js App Router, strict TypeScript, React, Tailwind CSS, Zustand, Zod, React Hook Form, dnd-kit, Recharts, Leaflet, Lucide, GSAP/ScrollTrigger, Framer Motion and Supabase JS. The custom vector illustrations and landing scenes live under components/landing. No reference video or TREK source code is bundled.

- **lib/domain.ts, contributions.ts, analytics.ts, walkthrough.ts** implement expense allocation, membership rules, route reconciliation, ledger calculations, settlement strategies and demo construction.
- **lib/repository.ts, remote.ts, validation.ts, store.ts** implement the asynchronous data boundary, local/remote adapters, schema migration and reactive state. Local keys retain their original namespace for in-place upgrading. Version 1 payer records become version 2 contributions without reallocating old shares. Corrupt records are retained and reported.
- **supabase/migrations** defines relational profiles, memberships, invitations, stops, legs, expenses, payments, shares, settlements and activity logs. Reads use a trip aggregate for consistent UI snapshots. RPCs update that aggregate and its relational projections in one PostgreSQL transaction. The server derives the actor from auth.uid(), locks the trip row and checks its revision before committing. Composite foreign keys isolate financial references by trip. Mutation IDs identify retried commits. Writes through base tables are denied to client roles.
- **Realtime** listens for committed changes to accessible trip rows, refetches on reconnect and polls every 20 seconds. Conflicting changes require reopening the form. Browser-local storage uses a revision per trip, storage events and Web Locks where available.
- **tests** includes financial, route, migration, walkthrough, repository and PostgreSQL integration coverage. The database suite executes the real migration in PGlite with a small Supabase-compatible authentication fixture. It verifies RLS and RPC behavior locally. It does not connect to hosted Supabase.

## Verification

```bash
npm run typecheck
npm test
npm run build
npm run standalone
npm start
```

With the production server running, run the browser suite with an installed Chromium binary:

```bash
CHROME_PATH=/path/to/chromium TEST_URL=http://localhost:3000 npm run smoke
```

On Windows PowerShell, set `$env:CHROME_PATH` and `$env:TEST_URL` first. The suite exercises the production server at 1280 px and the portable file at 390 px, including landing navigation, every trip section, route insertion and refresh, unequal payer contributions, participant changes, membership roles, closure, settlement and join. It blocks external map tiles to test graceful degradation. Screenshots are regenerated in docs/.

## Operational limits and attribution

The published demonstration stores data on its own browser origin. Invitations in local mode work only where the referenced trip is present. Map lines are approximate connections. Discovery uses manual entries and explicitly curated demo suggestions. There is no external booking, bank transfer or live pricing integration. Audit entries and reversals document locally recorded payments.

Connected writes currently project a whole trip in one transaction. Benchmark larger groups and long-lived trips, configure abuse protection for anonymous sign-ins, backups, monitoring and recovery, and test independent clients with your hosted project before production rollout.

Map data and tiles © OpenStreetMap contributors (https://www.openstreetmap.org/copyright). Leaflet is BSD-2-Clause. TREK’s AGPLv3 repository and the supplied motion reference informed interaction design only. Third-party dependency versions are pinned by package-lock.json; each package retains its upstream license.

## V3.1 shared itinerary and participation

Run `supabase/migrations/002_location_participation_and_parity.sql` once in the Supabase SQL Editor after the original migration. It preserves existing records and RLS. Shared trip creation and route editing work with the original migration. Shared changes to participation, former-member settlement and rejoin require the incremental migration.

Location search uses Photon and the map uses Leaflet with OpenStreetMap tiles. Small demos can use the default Photon endpoint. Set `NEXT_PUBLIC_PHOTON_URL` to a compatible Photon instance for sustained usage. Users can drop a pin or enter coordinates if search is unavailable. Lines between stops are schematic. Run `npm run build` for Next.js, `npm run standalone` for the local HTML, and `node --env-file=.env.local scripts/standalone.mjs --shared` for shared HTML.

| Feature | Rajasthan demo | Real trip |
|---|---|---|
| Map and route modes | Prefilled. Editable on the itinerary. | Select origin and destination during creation. Pick a mode at creation and on each leg. Add or insert a stop with independent modes. |
| Participation | Fictional identities and seeded dates. | Members use their own account. Use My Participation in Members or Overview to schedule, cancel, leave, request a correction or rejoin. The owner transfers ownership before leaving. Correction requests appear in activity history for an admin to review and apply through existing member editing. |
| Finance | Seeded expenses and guided walkthrough. | Start with an empty ledger. Add contributions, split shares, review explanations and balances. |
| Analytics and settlement | Seeded charts and outstanding amounts. | Use expenses recorded on your trip. Simulator, statements, settlement and exports share the same calculations. |
| Onboarding | Guided fictional itinerary. | Overview checklist derives completion from saved trip data. |

Browser acceptance smoke uses `CHROME_PATH=/path/to/chromium node scripts/location-smoke.mjs`. Omitting TEST_URL runs with controlled geocoder fixtures and an outage case. Supplying TEST_URL runs against the deployed app and contacts the live geocoder. The database tests apply both migrations and check member departure, server-side protection and same-ID rejoin. Full four-session workflow and hosted participation verification require migration 002 on the target project.

### Invitations, route controls and UPI

Creating a trip opens its invite code and link. Reopen the invite in Members. Choose the transport icon between two stops to update that journey. The Members roster shows participation dates and each traveller’s outstanding balance.

For shared UPI IDs, run **supabase/migrations/003_trip_upi.sql** once in the Supabase SQL Editor after migrations 001 and 002. Members can save or remove their own UPI ID for an INR trip. On Settlement, the payer can open their payment app with the recipient and amount filled in. Verify the recipient there and record the payment in TripSplit after it succeeds.

## Quality checks

Run `npm run verify` for strict types, the domain/database suite and the Next.js production build. Run `npm run standalone` followed by `CHROME_PATH=/path/to/chrome npm run test:a11y` for the browser accessibility matrix. It exercises ten demo views in light and dark themes at 390 and 1280 CSS pixels. The browser smoke suite also checks keyboard entry, named dialogs, Escape and focus restoration. Hosted collaboration requires a separate connected run.

The workspace delegates expense lists, settlement and settings to dedicated components. The domain engine remains the authority for allocations. See SECURITY.md for authorization boundaries and reporting.
