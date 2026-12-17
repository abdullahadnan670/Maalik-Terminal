# EXECUTION PLAN v2 (FREE-FIRST): Property + Home Services Platform (Islamabad Launch)

> **For Copilot:** This file is the source of truth. Work on ONE task ID at a time (e.g. "Implement P1-03"). Follow `.github/copilot-instructions.md`. After each task, run lint and tests, then summarize. If a task needs a human action (keys, accounts, legal), stop and list what is needed.
>
> **Free-first rule:** Every tool, service and library used for development must have a $0 option. Never add a paid service, a service that needs a credit card, or a dependency with a non-free licence without asking first. Anything that will cost money is listed in Section 8 and is deferred.

## Status (update after each task)

| Task                     | Status                                                                                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0-01 Monorepo           | Done                                                                                                                                                     |
| P0-02 Local environment  | Done                                                                                                                                                     |
| P0-03 API skeleton       | Done                                                                                                                                                     |
| P0-04 Database + Prisma  | Done (User and Area models, migrations, and seed script)                                                                                                 |
| P0-05 Web skeleton       | Done                                                                                                                                                     |
| P0-06 Maps decision      | Done                                                                                                                                                     |
| P0-07 CI                 | Done                                                                                                                                                     |
| P0-08 Error tracking     | Partly done (integration and PII scrubbing are implemented; live DSNs are optional)                                                                      |
| P0-09 Home screen        | Done (English/Urdu, RTL, tests passing)                                                                                                                  |
| P1-01 Auth               | Done locally (user confirms Firebase Google account popup opens on localhost; local API session previously verified; production domain remains untested) |
| P1-02 User profile       | Done (self-service profile, language, private avatar upload, deletion request, bilingual UI, tests passing)                                              |
| P1-03 Agent onboarding   | Done (authenticated application flow, pending verification status, bilingual UI, tests passing)                                                          |
| P1-04 Property CRUD      | Done (owner-scoped drafts, validation, review submission, pagination, soft deletion, tests passing)                                                      |
| P1-05 Media upload       | Done (private presigned uploads, image validation and WebP processing, ordering, limits, tests passing)                                                  |
| P1-06 Listing creation   | Done (bilingual autosaving form, active-area autocomplete, PostGIS map pin, review submission, tests passing)                                            |
| P1-07 Moderation queue   | Done (role-protected review queue, transactional approve/reject with audit records, owner-visible rejection feedback, tests passing)                     |
| P1-08 Listing details    | Done (SSR detail page, gallery, map, agent/contact actions, SEO, structured data, and sitemap; chat continues in P1-12)                                  |
| P1-09 Search API         | Done (validated filters, stable cursor, PostGIS bounds, indexes applied; 10k-fixture p95 49 ms and EXPLAIN uses the GiST index)                          |
| P1-10 Search UI          | Done (API-backed list/map, URL-synced filters, pagination, loading/error/empty states, bilingual; tests passing)                                         |
| P1-11 Favorites & alerts | Done (favorites API + UI, saved searches + BullMQ daily digest job via Mailpit, bilingual UI, tests passing)                                             |
| P1-12 Inquiries & chat   | Done (per-listing conversations, participant-only access, unread counts, polling UI, rate limits, block/report, tests passing)                           |
| P1-13 Reports & abuse    | Done (report submission, moderator/admin review & user suspension, full audit logging, listing report UI, tests passing)                                 |
| P1-14 Admin panel        | Done (admin-only API + UI for users, listings, reports, agent verification, service categories, feature flags, audit logs, tests passing)                |
| P1-15 Seed data & demo   | Done (idempotent Islamabad/Rawalpindi demo seed script wired to `pnpm seed`)                                                                             |
| P1-16 Analytics          | Optional (deferred — PostHog not configured yet)                                                                                                         |
| P2-01 Verification flow  | Done (private-bucket CNIC/doc uploads, audited 120s moderator signed URLs, Verified badge activation, email notifications, bilingual UI, tests passing)  |
| P2-02 Duplicate/fake     | Done (perceptual image dHash, text similarity, same-contact multi-account flags surfaced in moderation queue & admin UI, tests passing)                  |
| P2-03 Service providers  | Done (service categories API, provider onboarding, configurable verification gate, bilingual `/services` & `/providers/join` UI, tests passing)          |
| P2-04 Service requests   | Done (service request + photo upload API, owner/matching-provider-only access, in-app + email notifications, bilingual `/services/request` UI, tests)    |
| P2-05 Quotes & booking   | Done (quotes, quote acceptance -> booking, reschedule/cancel rules, explicit booking state machine tested, invalid transitions rejected)                 |
| P2-06 Service chat       | Done (reused P1-12 conversations module with `serviceRequestId` support and participant enforcement + `/inbox` UI support)                               |
| P2-07 Completion/review  | Done (one review per completed booking by booking customer, automatic provider rating average/count recalculation, unit tests passing)                   |
| P2-08 Listing-to-service | Done ("Moving into this home?" electrician/plumber CTA on listing details with prefilled `propertyId`, `area`, and `address`)                            |
| P3-01 Home shifting      | Done (Zod-validated shifting details in `@repo/shared` + API + bilingual request form fields)                                                            |
| P3-02 Home renovation    | Done (Zod-validated renovation scope/budget/timeline/site-visit details in `@repo/shared` + API + UI)                                                    |
| P3-03 Interior design    | Done (Zod-validated package/per-room & consultation details in `@repo/shared` + API + UI)                                                                |
| P3-04 Provider dashboard | Done (`GET /providers/dashboard` with leads, quotes, bookings & response-time stats + `/providers/dashboard` UI)                                         |
| P3-05 Service SEO pages  | Done (SSR `/services/[category]/[area]` pages with dynamic SEO metadata, JSON-LD `Service`, and sitemap entries)                                         |
| P4-01 Notification ctr   | Done (in-app/email/push/price-drop preferences API + `/notifications` UI; live FCM push awaits user VAPID key)                                           |
| P4-02 Price insights     | Done (`GET /insights/prices` per-marla sector aggregation, `PropertyPriceHistory`, price-drop alerts, `/insights` UI, unit tests passing)                |
| P4-03 Admin analytics    | Done (`GET /admin/analytics` KPIs + Analytics tab in `/admin`)                                                                                           |
| P4-04 Meilisearch        | Deferred (not needed — Postgres GiST p95 is 49 ms)                                                                                                       |
| P4-05 to P4-07 Paid/biz  | Blocked (needs business registration, payment gateway approval, and legal review)                                                                        |

---

## 1. Product summary

A web + mobile platform like zameen.com, but better: verified listings, smarter search, and integrated home services. A person who buys or rents a home can book **home shifting, renovation, interior design, and electrician/plumber** services in the same app.

**Launch market:** Islamabad (ICT) and Rawalpindi only. Seed with manual onboarding of agents and providers.

**Languages:** English and Urdu (RTL). **Currency:** PKR. **Timezone:** Asia/Karachi.

### Differentiators (build these, they are the reason to exist)

1. **Verified listings and verified agents/providers** (CNIC + document review, "Verified" badge, duplicate/fake detection)
2. **Better search:** map search, saved searches with alerts, filters by sector/society (F-6, G-13, DHA, Bahria Town, etc.)
3. **Transparent pricing:** price per marla/sq ft, area price history (from Phase 4)
4. **Services tied to the property journey:** "Moving into this home? Get shifting quotes / book an electrician" from any listing
5. **Provider trust system:** verified profiles, ratings, portfolios, quotes, in-app chat
6. **Fast, light UX:** works on weak mobile connections, minimal forms, image optimization

### Out of scope for v1 (do NOT build)

Property valuation AI, mortgage/loan integration, e-signing of sale deeds, video tours/3D, multi-city support, provider payroll, native mobile apps (web is a responsive PWA first; native apps are optional in Phase 5), online payments (Phase 4, needs a registered business).

---

## 2. User roles

| Role                            | Can do                                                                                                                 |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `visitor`                       | Browse and search listings, view public provider profiles                                                              |
| `user` (buyer/tenant/homeowner) | Favorites, saved searches, contact agents, request services, review providers                                          |
| `agent`                         | Create/manage own listings, receive leads, chat. Needs verification to show the badge                                  |
| `provider`                      | Service provider (plumber, electrician, mover, renovator, designer). Profile, portfolio, receive requests, send quotes |
| `moderator`                     | Review verification docs, listings, reports                                                                            |
| `admin`                         | Everything above + manage users, categories, feature flags, view audit logs                                            |

Roles are additive. Authorization is enforced server-side per request (ownership + role).

---

## 3. Tech stack (all free for development)

| Layer                      | Choice                                                                                                                                                     | Cost note                                                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Monorepo                   | pnpm workspaces + Turborepo                                                                                                                                | Free, open source                                                                                                        |
| API                        | NestJS + TypeScript, REST + OpenAPI                                                                                                                        | Free                                                                                                                     |
| Web                        | Next.js (App Router), Tailwind, next-intl (en/ur), PWA                                                                                                     | Free                                                                                                                     |
| Mobile (optional, Phase 5) | PWA first. Expo only if a store app is really needed                                                                                                       | PWA is free; store accounts cost money (Section 8)                                                                       |
| Database                   | PostgreSQL 16 + PostGIS via Prisma. **Local: Docker**                                                                                                      | Free locally. Hosted free tiers exist (Neon, Supabase); verify PostGIS support and limits before relying on them         |
| Search                     | Postgres full-text + PostGIS. Meilisearch later only if needed                                                                                             | Free, self-hosted                                                                                                        |
| Auth                       | **Firebase Authentication on the free Spark plan: Email/Password + Google sign-in.** API verifies ID tokens                                                | Free. **Phone OTP is NOT free** (needs the pay-as-you-go plan, billed per SMS). Do not build phone OTP in v1 (see P1-01) |
| File storage               | **Local: MinIO** (S3 API). Hosted later: a free-tier S3-compatible store (e.g. Cloudflare R2, verify)                                                      | Free locally                                                                                                             |
| Cache/queues               | Redis + BullMQ. Local: Docker. Hosted: free-tier Redis if needed                                                                                           | Free locally                                                                                                             |
| Email                      | **Local: Mailpit.** Staging/real: a free-tier email API (e.g. Resend or Brevo, verify limits)                                                              | Free within limits                                                                                                       |
| Maps                       | **MapLibre GL JS + MapTiler free plan (development only).** Re-decide the tile provider before public launch                                               | Free for development; MapTiler's free plan is not for live commercial use                                                |
| Geocoding / autocomplete   | Own list of Islamabad sectors and societies (DB table). No paid geocoding API                                                                              | Free                                                                                                                     |
| Notifications              | In-app + email in v1. Web push (FCM is free) in Phase 4. **No SMS in v1**                                                                                  | SMS costs money (Section 8)                                                                                              |
| Analytics                  | PostHog free tier or none in v1                                                                                                                            | Free within limits                                                                                                       |
| CI/CD                      | GitHub Actions (free minutes), Dependabot alerts, `pnpm audit`, **gitleaks** (secret scanning), OWASP ZAP baseline scan on staging                         | Free. CodeQL and GitHub secret scanning are free only on public repos                                                    |
| Error tracking             | Sentry free plan (optional until Phase 1 ends)                                                                                                             | Free within limits                                                                                                       |
| Hosting (staging only)     | Free tiers of Vercel/Netlify (web) and Render/Fly/Railway (API), or run everything locally. Free plans sleep, have limits, and often forbid commercial use | **Not suitable for the public launch.** See Section 8                                                                    |
| Payments                   | **None in v1.** Cash on completion / direct payment between user and provider                                                                              | Gateways need a registered business (Phase 4)                                                                            |

### Repo structure

```
/
├── apps/
│   ├── api/            # NestJS
│   ├── web/            # Next.js
│   └── mobile/         # Expo (optional, Phase 5)
├── packages/
│   ├── shared/         # zod schemas, types, constants
│   └── config/         # shared eslint, prettier, tsconfig
├── infra/              # docker, deployment configs
├── docs/               # ADRs, design specs, runbooks
│   ├── adr/
│   └── design/         # HOME_SCREEN_SPEC.md + home.reference.html
├── .github/
│   ├── copilot-instructions.md
│   └── workflows/
├── EXECUTION_PLAN.md
└── .env.example
```

---

## 4. Data model (initial)

Use Prisma. All tables have `id` (uuid), `createdAt`, `updatedAt`. Soft delete (`deletedAt`) for user-generated content.

- **User**: firebaseUid (unique), email, phone (optional, user-entered contact number, not verified in v1), name, avatarUrl, roles[], language, status (active/suspended)
- **AgentProfile**: userId, agencyName, bio, areasServed[], verificationStatus (none/pending/verified/rejected), verifiedAt
- **ProviderProfile**: userId, businessName, categories[], bio, serviceAreas[], verificationStatus, ratingAvg, ratingCount, portfolio media
- **VerificationDocument**: ownerUserId, type (cnic_front/cnic_back/license/other), storageKey (private), status, reviewedBy, reviewNote
- **Property**: ownerUserId, agentProfileId?, purpose (sale/rent), type (house/flat/plot/commercial), title, description, pricePkr (int), areaValue, areaUnit (marla/kanal/sqft), bedrooms, bathrooms, furnished, amenities[], address text, sector/society, location (PostGIS point), status (draft/pending/active/sold/rented/expired/rejected), verifiedAt, featuredUntil, publishedAt, expiresAt
- **PropertyMedia**: propertyId, storageKey, type (image/video), order, width, height
- **PropertyPriceHistory**: propertyId, pricePkr, changedAt
- **Area**: name, kind (sector/society), city, centroid (PostGIS point), aliases[]
- **Favorite**, **SavedSearch** (userId, filters json, alertFrequency)
- **Conversation** / **Message**: participants, optional propertyId or serviceRequestId, body, readAt
- **ServiceCategory**: slug (shifting, renovation, interior-design, electrician, plumber), name en/ur, active
- **ServiceRequest**: userId, categoryId, propertyId?, description, address, location, preferredDate, budgetRange?, status (open/quoted/booked/in_progress/completed/cancelled), details (json per category)
- **Quote**: serviceRequestId, providerProfileId, pricePkr, message, validUntil, status
- **Booking**: serviceRequestId, quoteId, scheduledAt, status, completedAt
- **Review**: bookingId, reviewerId, providerProfileId, rating (1-5), comment, status. One per booking
- **Payment** (Phase 4): bookingId, amountPkr, gateway, gatewayRef, status, escrowState
- **Report**, **Notification**, **AuditLog** (append-only)

Indexes: Property (status, purpose, type, price, areaId, GIST on location), ServiceRequest (status, categoryId), Message (conversationId, createdAt).

---

## 5. Security requirements (apply to every task)

- Server-side authorization on every endpoint (role + ownership). Test "user A cannot access user B's resource" for each resource
- Input validation on all DTOs; whitelist and reject unknown fields. Parameterized queries only
- Helmet, strict CORS allowlist, HTTPS in any deployed environment, secure headers and CSP on web
- Rate limiting: login, search, messaging, uploads, report submission, contact reveal
- Uploads: validate by content type, size limits (images 10 MB, docs 10 MB), randomized keys, strip EXIF GPS from public images. Verification documents in a private bucket, accessed only by moderators via short-lived signed URLs
- Secrets only via env; `.env` git-ignored. **gitleaks runs in CI and as a pre-commit hook**. Firebase service account keys never committed
- `NEXT_PUBLIC_*` variables are visible in the browser: never put secrets in them. Restrict the MapTiler key to allowed origins
- No PII in logs; mask phone numbers and CNICs in admin UI unless needed
- Audit log for admin/moderator actions and verification decisions
- Dependency hygiene: Dependabot alerts, `pnpm audit` in CI, lockfile committed
- Account safety: admin accounts use Google sign-in with 2-step verification enabled; ability to suspend accounts
- Data rights: user can delete account and export data
- Abuse protection: report buttons, duplicate detection, contact details revealed only on click and rate-limited
- Backups: scheduled `pg_dump` (local script now; automated when hosted), and test a restore at least once
- Before public launch: self-run OWASP ZAP baseline scan, OWASP ASVS Level 1 checklist review, and a manual review of auth, uploads and admin code. An external penetration test is recommended but paid (Section 8)

---

## 6. Phases and tasks

A task is **done** only when: code + tests exist, lint passes, acceptance criteria (AC) are verified, and docs/`.env.example` are updated.

### Phase 0: Foundations

- **P0-01 Monorepo setup** _(partly done)_. Add Turborepo (`turbo.json`), shared ESLint/Prettier/tsconfig in `packages/config`, Husky + lint-staged + commitlint (conventional commits), gitleaks pre-commit hook. _AC:_ `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` run from root through Turborepo.
- **P0-02 Local dev environment** _(done)_. Keep PostgreSQL on port 5433 in docs and `.env.example`.
- **P0-03 API skeleton.** NestJS app, config module with env validation (startup fails on invalid env), global validation pipe, Helmet, CORS allowlist, rate limiting, `/health`, Swagger, structured logging with PII redaction. _AC:_ `/health` works; invalid env fails startup; tests included.
- **P0-04 Database + Prisma.** Schema starting with User and Area, migrations, seed script (Islamabad sectors/societies), PostGIS enabled. `DATABASE_URL` uses port 5433. _AC:_ migrate and seed run cleanly on an empty DB.
- **P0-05 Web skeleton.** Next.js with Tailwind, next-intl (en/ur, RTL), base layout, design tokens, error/loading states. Parts already exist from P0-09; audit and complete the rest. _AC:_ language switch flips direction; no hardcoded strings.
- **P0-06 Maps decision.** Write `docs/adr/0001-maps.md`: MapLibre GL JS behind a `MapView` component; tile style URL and key from `NEXT_PUBLIC_MAP_STYLE_URL`; MapTiler free plan for development only; the tile provider must be re-decided before public launch (MapTiler paid, or self-hosted Protomaps/PMTiles). The map must always show MapTiler and OpenStreetMap attribution. SMS gateway decision is deferred (no SMS in v1). _AC:_ ADR exists; `.env.example` updated; `MapView` renders a map.
- **P0-07 CI.** GitHub Actions: lint, typecheck, test, build, `pnpm audit`, gitleaks. Dependabot config; PR template. CodeQL only if the repo is public. _AC:_ CI runs on every PR. Branch protection on `main` is a human task (Section 7).
- **P0-08 Error tracking (optional).** Sentry in api and web using the free plan, with PII scrubbing. May be postponed until the end of Phase 1.
- **P0-09 Home screen** _(done)_. Spec: `docs/design/HOME_SCREEN_SPEC.md`.

### Phase 1: Core marketplace MVP

**Auth and profiles**

- **P1-01 Auth (free).** Firebase ID token guard in the API, `POST /auth/session` creates/updates the User, role guard decorators. Web login with **Email/Password and Google only**. Do NOT implement phone OTP in v1. Users may enter a contact phone number in their profile (unverified, shown as such). For emulator testing use the Firebase Auth emulator. _AC:_ protected routes reject missing/invalid tokens; tests for role guards.
- **P1-02 User profile.** View/update profile, language, avatar upload, account deletion request. _AC:_ user edits only own profile.
- **P1-03 Agent onboarding.** Become-an-agent flow creates AgentProfile (pending).

**Listings**

- **P1-04 Property CRUD (API)** with status workflow (draft, pending, active). Owner-only edit. _AC:_ validation + ownership tests.
- **P1-05 Media upload.** Pre-signed upload to MinIO (S3 API), resize/compress to WebP in a BullMQ worker, EXIF strip, ordering, max 15 images. _AC:_ oversized or non-image files rejected.
- **P1-06 Listing creation UI.** Multi-step form with autosave draft, map pin picker, area autocomplete from the `Area` table. _AC:_ a listing can be posted in under 3 minutes on mobile.
- **P1-07 Moderation queue.** Approve/reject listings with reason. Actions go to AuditLog.
- **P1-08 Listing details page.** Gallery, specs, map, agent card, Message/Call actions (contact revealed on click, rate-limited), SEO (SSR, structured data, sitemap). _AC:_ Open Graph preview works.

**Search**

- **P1-09 Search API.** Filters (purpose, type, price, area, beds, baths, furnished, amenities), sort, cursor pagination, bounding-box query for map. _AC:_ p95 < 300 ms on 10k seeded listings; indexes verified with EXPLAIN.
- **P1-10 Search UI.** List + map split view, filter drawer, URL-synced filters, skeletons, empty states.
- **P1-11 Favorites and saved searches.** Heart toggle; saved search; daily email digest (BullMQ cron, sent via Mailpit locally). _AC:_ alert job is idempotent.

**Communication and admin**

- **P1-12 Inquiries and chat.** Conversation per user+listing, text messages, unread counts, polling (WebSocket later), spam limits, block/report. _AC:_ only participants can read.
- **P1-13 Reports and abuse tools.** Report, review, suspend. Every action audited.
- **P1-14 Admin panel (basic).** Users, listings, reports, verification queue, categories, feature flags. Admin-only.
- **P1-15 Seed data and demo.** Realistic seed script. `pnpm seed` gives a demoable app.
- **P1-16 Analytics (optional).** Privacy-respecting events if PostHog free tier is used. No PII.

**Exit criteria:** an agent can sign up, post a listing, get it approved, and a buyer can find it on the map, favorite it, and message the agent. Security checklist reviewed.

### Phase 2: Trust and first service

- **P2-01 Verification flow.** CNIC and documents to the private bucket; moderator review with signed URLs; Verified badge; email notification on decision. _AC:_ documents never public; access audited.
- **P2-02 Duplicate/fake listing detection.** Image hash, text similarity, same-contact multi-account flags.
- **P2-03 Service categories and provider onboarding** (electrician, plumber first). Provider hidden publicly until verified (configurable).
- **P2-04 Service request flow.** User picks category, describes the issue with photos, address, preferred time. Matching providers are notified **by in-app notification and email**. _AC:_ request visible only to the owner and matching providers.
- **P2-05 Quotes and booking.** Providers send quotes; user accepts; booking with schedule; reschedule/cancel rules. _AC:_ state machine tested, invalid transitions rejected.
- **P2-06 Chat for service requests.** Reuse P1-12.
- **P2-07 Completion and reviews.** One review per booking, only by booking participants.
- **P2-08 Listing-to-service integration.** "Need an electrician/plumber for this home?" with prefilled address.

### Phase 3: Remaining services

- **P3-01 Home shifting.** From/to addresses, floor/lift, inventory checklist, vehicle size, date, quote comparison.
- **P3-02 Home renovation.** Scope, photos, budget range, timeline, milestone quotes, site-visit scheduling.
- **P3-03 Interior design.** Designer portfolios, consultation requests, package/per-room quotes.
- **P3-04 Provider dashboard.** Leads, quotes, bookings, availability, response-time stats.
- **P3-05 Service SEO pages** per category and sector (e.g. "plumber in G-13").

_AC for each:_ per-category `details` validated with zod in `packages/shared`; state machine tests.

### Phase 4: Growth (some items need money or a registered business)

- **P4-01 Web push and notification center** (FCM is free): in-app, push, email preferences.
- **P4-02 Price insights.** Price per marla by sector, price history chart, price-drop alerts. (Free, uses your own data.)
- **P4-03 Admin analytics dashboard.**
- **P4-04 Meilisearch migration** (only if search is slow).
- **P4-05 Payments** _(blocked until the business is registered and a gateway account is approved)_. Hosted checkout only, webhook signature verification, idempotency. Start with featured listings and booking deposits. Gateways usually charge per transaction; verify rates.
- **P4-06 Escrow-style flow** _(needs legal review first)_.
- **P4-07 Agent subscriptions and invoices.**

### Phase 5: Optional and scale

- **P5-01 PWA polish.** Installable, offline-tolerant basics, low-bandwidth mode. (Free.)
- **P5-02 Expo app** only if store apps are really needed (store fees apply).
- **P5-03 Load testing** with k6 (free) and DB tuning.

---

## 7. Tasks only a human can do (all free options)

| #   | Task                                                                                                                                                                                                                        | Free way                           |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| H1  | **GitHub plan:** apply for the GitHub Student Developer Pack (education.github.com/pack) with your university proof. It normally includes GitHub Pro, which allows branch protection on private repos (check current terms) | Free for students                  |
| H2  | **Branch protection:** Settings > Branches > add rule for `main`: require a pull request and require the CI status check; block force pushes                                                                                | Free with Pro, or on a public repo |
| H3  | Turn on **Dependabot alerts** (Settings > Code security)                                                                                                                                                                    | Free                               |
| H4  | Decide public vs private repo. Public gives free CodeQL and secret scanning but exposes all code                                                                                                                            | Free                               |
| H5  | **Firebase:** create a project on the **Spark plan** (no billing), enable Email/Password and Google sign-in, create a service account key, never commit it                                                                  | Free                               |
| H6  | **MapTiler:** create a free account, create an API key, restrict allowed origins (`http://localhost:3000`, later your domain), put it in `.env` as part of `NEXT_PUBLIC_MAP_STYLE_URL`                                      | Free                               |
| H7  | **Sentry** (optional): create a free account and two projects (Next.js, NestJS), put DSNs in `.env`                                                                                                                         | Free                               |
| H8  | **Docker Desktop:** installed. Run `docker compose up -d` before working                                                                                                                                                    | Free                               |
| H9  | **Brand:** name, logo (Canva or Figma free plan), colors. Key screens in Figma free plan                                                                                                                                    | Free                               |
| H10 | **Urdu:** Copilot drafts translations; a native speaker reviews them. Use Noto Nastaliq Urdu or Noto Sans Arabic (Google Fonts)                                                                                             | Free                               |
| H11 | **Review every PR** yourself, especially auth, uploads and admin code. Run the app on a real low-end Android phone                                                                                                          | Free                               |
| H12 | **Supply:** recruit the first 50-100 agents and 30-50 providers per category manually (WhatsApp, visits)                                                                                                                    | Free (your time)                   |
| H13 | Define business rules: commission, cancellation policy, provider vetting, review dispute rules                                                                                                                              | Free                               |
| H14 | **Legal:** terms, privacy policy, agent/provider agreements, CNIC data handling, real estate advertising rules in ICT. Ask a lawyer or a university legal clinic; do not rely on AI                                         | Often not free (Section 8)         |

**.env rules:** never commit `.env`. Only `.env.example` with empty values is committed. Rotate any key that was ever committed by mistake.

---

## 8. When money becomes necessary (not needed to build and test)

| Item                                         | Why it cannot be free                                                  | Cheaper path                                                            |
| -------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Domain name                                  | Yearly registration fee                                                | Needed only for staging/launch; use `localhost` until then              |
| Production hosting (API, DB, storage)        | Free tiers sleep, have limits and often forbid commercial use          | Start with the cheapest paid VPS or a small managed plan; verify terms  |
| Map tiles at launch                          | MapTiler free plan is not for live commercial use                      | MapTiler paid plan, or self-host Protomaps/PMTiles                      |
| SMS OTP / SMS alerts                         | Per-message cost; Firebase phone auth needs the pay-as-you-go plan     | Email/Google login only until revenue exists; later a local SMS gateway |
| Payments                                     | Needs a registered business and merchant account; per-transaction fees | Cash on completion in v1                                                |
| App store accounts                           | Google Play one-time fee, Apple yearly fee                             | Ship as a PWA first                                                     |
| Private-repo CodeQL / GitHub secret scanning | GitHub Advanced Security is paid                                       | gitleaks + Dependabot + `pnpm audit` + manual review                    |
| External penetration test                    | Paid service                                                           | OWASP ZAP baseline + ASVS L1 self-review                                |
| Legal documents                              | Lawyer time                                                            | University legal clinic, or the cheapest review you can find            |
| Business registration                        | Government fees                                                        | Sole proprietorship is usually cheapest; check current rules            |

---

## 9. Launch checklist (Islamabad)

- [ ] Phase 1 + Phase 2 exit criteria met; security checklist (Section 5) complete
- [ ] ZAP scan and ASVS L1 review done; critical and high findings fixed
- [ ] Backup restore tested
- [ ] Terms and privacy policy reviewed by a lawyer and published
- [ ] 300+ quality listings from real agents; 20+ verified providers per launch category
- [ ] Hosting, domain and map tiles moved to proper (paid or approved) plans
- [ ] Monitoring and a support channel (WhatsApp/email) ready
- [ ] Soft launch to a limited group for 2 weeks, then public launch focusing on a few sectors first

---

## 10. Prompt templates to use with Copilot

**Start a task:**

> Read `EXECUTION_PLAN.md` and `.github/copilot-instructions.md`. Implement task **P1-01** only. First give me a short implementation plan (files to create/change). Wait for my approval, then implement it with tests. Do not add any paid or card-requiring service.

**Audit the repo against the plan:**

> Audit the repository against tasks **P0-01 to P0-09**. For each task say done, partly done, or missing, and why. Do not change code.

**Security review of a finished task:**

> Review the code for task **P1-04** against Section 5 of `EXECUTION_PLAN.md`. List broken access control, missing validation, injection risks, or data exposure. Add missing tests.

**Fix and verify:**

> Run lint, typecheck, and tests. Fix failures without disabling rules or tests, then summarize.

**Task done check:**

> Verify each acceptance criterion for task **P1-04** against the code and tests. List any that are not met.
