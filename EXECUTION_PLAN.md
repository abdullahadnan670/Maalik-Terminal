# EXECUTION PLAN: Property + Home Services Platform (Islamabad Launch)

> **For Copilot:** This file is the source of truth. Work on ONE task ID at a time (e.g. "Implement P1-03"). Follow `.github/copilot-instructions.md`. After each task, run lint and tests, then summarize. If a task needs a human action (keys, accounts, legal), stop and list what is needed.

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
5. **Provider trust system:** verified profiles, ratings, portfolios, fixed or quoted pricing, in-app chat
6. **Fast, light UX:** works on weak mobile connections, minimal forms, image optimization

### Out of scope for v1 (do NOT build)
Property valuation AI, mortgage/loan integration, e-signing of sale deeds, video tours/3D, multi-city support, provider payroll, native mobile apps (web is a responsive PWA first; mobile comes in Phase 5).

---

## 2. User roles

| Role | Can do |
|---|---|
| `visitor` | Browse and search listings, view public provider profiles |
| `user` (buyer/tenant/homeowner) | Favorites, saved searches, contact agents, request services, review providers |
| `agent` | Create/manage own listings, receive leads, chat. Needs verification to show the badge |
| `provider` | Service provider (plumber, electrician, mover, renovator, designer). Profile, portfolio, receive requests, send quotes |
| `moderator` | Review verification docs, listings, reports |
| `admin` | Everything above + manage users, categories, feature flags, view audit logs |

A user can be both `user` and `agent`/`provider` (roles are additive). Authorization is enforced server-side per request (ownership + role).

---

## 3. Tech stack (decided; do not change without asking)

| Layer | Choice |
|---|---|
| Monorepo | pnpm workspaces + Turborepo |
| API | NestJS + TypeScript, REST + OpenAPI (Swagger) |
| Web | Next.js (App Router), TypeScript, Tailwind, next-intl (en/ur), PWA |
| Mobile (Phase 5) | Expo React Native, reusing `packages/shared` |
| DB | PostgreSQL 16 + PostGIS, Prisma ORM |
| Search | Postgres full-text + PostGIS for MVP; migrate to Meilisearch when listings > ~20k or search is slow |
| Auth | Firebase Authentication (phone OTP + email/Google); API verifies ID tokens |
| Storage | S3-compatible bucket (public bucket for listing images via CDN; private bucket for verification documents) |
| Cache/queues | Redis + BullMQ (emails, SMS, image processing, alerts) |
| Maps | Mapbox or Google Maps (decide in P0-06) |
| Notifications | Push (FCM), SMS (local gateway), email (Resend/SES) |
| Payments | Phase 4: JazzCash / Easypaisa / card gateway via hosted checkout |
| Infra | Docker, docker-compose for local; GitHub Actions CI; deploy to a single cloud region near Pakistan (e.g. AWS Mumbai or Bahrain) |
| Monitoring | Sentry (errors), Better Stack or Grafana (logs/uptime) |

### Repo structure
```
/
├── apps/
│   ├── api/            # NestJS
│   ├── web/            # Next.js
│   └── mobile/         # Expo (Phase 5)
├── packages/
│   └── shared/         # zod schemas, types, constants
├── infra/              # docker, deployment configs, IaC
├── docs/               # ADRs, API notes, runbooks
├── .github/
│   ├── copilot-instructions.md
│   └── workflows/
├── EXECUTION_PLAN.md
└── .env.example
```

---

## 4. Data model (initial)

Use Prisma. All tables have `id` (uuid), `createdAt`, `updatedAt`. Soft delete (`deletedAt`) for user-generated content.

- **User**: firebaseUid (unique), phone, email, name, avatarUrl, roles[], language, status (active/suspended)
- **AgentProfile**: userId, agencyName, bio, areasServed[], verificationStatus (none/pending/verified/rejected), verifiedAt
- **ProviderProfile**: userId, businessName, categories[], bio, serviceAreas[], verificationStatus, ratingAvg, ratingCount, portfolio media
- **VerificationDocument**: ownerUserId, type (cnic_front/cnic_back/license/other), storageKey (private), status, reviewedBy, reviewNote
- **Property**: ownerUserId, agentProfileId?, purpose (sale/rent), type (house/flat/plot/commercial), title, description, pricePkr (int), areaValue, areaUnit (marla/kanal/sqft), bedrooms, bathrooms, furnished, amenities[], address text, sector/society, location (PostGIS point), status (draft/pending/active/sold/rented/expired/rejected), verifiedAt, featuredUntil, publishedAt, expiresAt
- **PropertyMedia**: propertyId, storageKey, type (image/video), order, width, height
- **PropertyPriceHistory**: propertyId, pricePkr, changedAt
- **Favorite**: userId, propertyId
- **SavedSearch**: userId, filters (json), alertFrequency
- **Conversation** / **Message**: participants, optional propertyId or serviceRequestId, body, readAt
- **ServiceCategory**: slug (shifting, renovation, interior-design, electrician, plumber), name en/ur, active
- **ServiceRequest**: userId, categoryId, propertyId?, description, address, location, preferredDate, budgetRange?, status (open/quoted/booked/in_progress/completed/cancelled), details (json per category)
- **Quote**: serviceRequestId, providerProfileId, pricePkr, message, validUntil, status (sent/accepted/rejected/expired)
- **Booking**: serviceRequestId, quoteId, scheduledAt, status, completedAt
- **Review**: bookingId, reviewerId, providerProfileId, rating (1-5), comment, status (visible/hidden). One review per booking
- **Payment** (Phase 4): bookingId, amountPkr, gateway, gatewayRef, status, escrowState
- **Report**: reporterId, targetType (property/user/provider/message), targetId, reason, status
- **Notification**: userId, type, payload, readAt
- **AuditLog**: actorId, action, targetType, targetId, ip, metadata, createdAt (append-only)

Indexes: Property (status, purpose, type, price, sector, GIST on location), ServiceRequest (status, categoryId), Message (conversationId, createdAt).

---

## 5. Security requirements (apply to every task)

- Server-side authorization on every endpoint (role + ownership). Add a test for "user A cannot access user B's resource" for each resource
- Input validation on all DTOs; whitelist and reject unknown fields
- Parameterized queries only
- Helmet, strict CORS allowlist, HTTPS only, secure headers on web (CSP)
- Rate limiting: OTP requests, login, search, messaging, uploads, report submission
- Uploads: validate by content type, size limits (images 10 MB, docs 10 MB), randomized keys, strip EXIF GPS from public images, verification documents in a private bucket accessed only via short-lived signed URLs by moderators
- Secrets only via env/secret manager; `.env` git-ignored; secret scanning enabled
- No PII in logs; mask phone numbers and CNICs in admin UI unless needed
- Audit log for admin/moderator actions and verification decisions
- Payments: never handle raw card data; hosted checkout only; verify webhook signatures; idempotency keys
- Dependency hygiene: Dependabot, `pnpm audit` in CI, CodeQL in CI
- Account safety: OTP attempt limits, suspicious-login handling, ability for admin to suspend accounts
- Data rights: user can delete account and export data (soft-delete + scheduled hard-delete)
- Abuse protection: report buttons, listing duplicate detection, phone/contact number masking before inquiry (reduces scraping)
- Backups: automated daily Postgres backups, tested restore
- Before public launch: external or structured penetration test and OWASP ASVS Level 1 checklist review

---

## 6. Phases and tasks

Each task has acceptance criteria (AC). A task is **done** only when: code + tests exist, lint passes, AC are verified, and docs/`.env.example` are updated.

### Phase 0: Foundations (week 1-2)

- **P0-01 Monorepo setup.** pnpm workspaces, Turborepo, shared ESLint/Prettier/tsconfig, Husky + lint-staged, commit lint. *AC:* `pnpm lint`, `pnpm test`, `pnpm build` run from root.
- **P0-02 Local dev environment.** docker-compose with Postgres+PostGIS, Redis, MinIO (S3), Mailpit. *AC:* `docker compose up` gives a working stack; README documents setup.
- **P0-03 API skeleton.** NestJS app, config module with env validation, global validation pipe, Helmet, CORS, rate limiting, health endpoint, Swagger, structured logging with PII redaction. *AC:* `/health` works; invalid env fails startup.
- **P0-04 Database + Prisma.** Schema for User first, migrations, seed script, PostGIS extension enabled. *AC:* migrate and seed run cleanly on empty DB.
- **P0-05 Web skeleton.** Next.js with Tailwind, next-intl (en/ur, RTL), base layout, design tokens, responsive nav, error and loading states. *AC:* language switch flips direction; Lighthouse performance > 85 on home page.
- **P0-06 Decisions record.** Create `docs/adr/` with decisions on map provider and SMS gateway (needs human input: see Section 7).
- **P0-07 CI/CD.** GitHub Actions: lint, typecheck, test, build, `pnpm audit`, CodeQL; Dependabot config; PR template. *AC:* CI runs on every PR; main is protected.
- **P0-08 Error tracking and logging.** Sentry in api and web. *AC:* a test error shows up in Sentry (with PII scrubbed).
- **P0-09 Home screen.** Implement the public home page from `docs/design/HOME_SCREEN_SPEC.md`, using `docs/design/home.reference.html` as the visual reference. *AC:* see the acceptance criteria in the spec. Depends on P0-05.

### Phase 1: Core marketplace MVP (week 3-8)

**Auth and profiles**
- **P1-01 Auth.** Firebase ID token guard in API, `POST /auth/session` creates/updates the User, role guard decorators, web login with phone OTP + email. *AC:* protected routes reject missing/invalid tokens; tests for role guards.
- **P1-02 User profile.** View/update profile, language preference, avatar upload, account deletion request. *AC:* user can edit only own profile.
- **P1-03 Agent onboarding.** Become-an-agent flow creates AgentProfile (pending). *AC:* agent can edit own profile only.

**Listings**
- **P1-04 Property CRUD (API).** Create/edit/delete/publish with status workflow (draft → pending → active). Owner-only edit. Plan-based listing limits via config. *AC:* validation on all fields; ownership tests.
- **P1-05 Media upload.** Pre-signed upload, image resize/compress to WebP in a BullMQ worker, EXIF strip, order, cover image, max 15 images. *AC:* oversized or non-image files are rejected.
- **P1-06 Listing creation UI.** Multi-step form with autosave draft, map pin picker, sector/society autocomplete, mobile friendly, minimal required fields. *AC:* can post a listing in under 3 minutes on mobile.
- **P1-07 Moderation queue.** Moderator UI to approve/reject new listings with reason. *AC:* only moderators access it; actions written to AuditLog.
- **P1-08 Listing details page.** Gallery, specs, map, agent card, "Call / WhatsApp / Message" actions (contact revealed on click, rate-limited), share link, SEO (SSR, structured data, canonical URLs, sitemap). *AC:* Open Graph preview works; Lighthouse SEO > 90.

**Search**
- **P1-09 Search API.** Filters: purpose, type, price range, area, bedrooms, bathrooms, furnished, amenities, sector/society, sort, cursor pagination; bounding-box query for map. *AC:* p95 < 300 ms on 10k seeded listings; indexes verified with EXPLAIN.
- **P1-10 Search UI.** List + map split view, filter drawer, URL-synced filters, skeleton loaders, empty states. *AC:* shareable URLs reproduce the same search.
- **P1-11 Favorites and saved searches.** Heart toggle; save search; daily email/push digest of new matches (BullMQ cron). *AC:* users can only read their own; alert job is idempotent.

**Communication and admin**
- **P1-12 Inquiries and chat.** Conversation per user+listing, text messages, unread counts, polling or WebSocket, spam rate limits, block/report. *AC:* only participants can read; tests for access control.
- **P1-13 Reports and abuse tools.** Report listing/user/message; moderator review; suspend user. *AC:* every action audited.
- **P1-14 Admin panel (basic).** Users, listings, reports, verification queue, categories, feature flags. *AC:* admin-only; MFA required for admin accounts.
- **P1-15 Seed data and demo.** Realistic seed script (Islamabad sectors, sample listings with placeholder images). *AC:* `pnpm seed` produces a demoable app.
- **P1-16 Basic analytics.** Privacy-respecting events (search, listing view, contact click) via PostHog or Plausible. *AC:* no PII in events.

**Exit criteria for Phase 1:** a real agent can sign up, post a listing, get it approved, and a buyer can find it via map search, favorite it, and message the agent. Security checklist in Section 5 reviewed.

### Phase 2: Trust and first service (week 9-12)

- **P2-01 Verification flow.** Upload CNIC and documents to the private bucket; moderator reviews with signed URLs; status updates; "Verified" badge on agents/listings; notification on decision. *AC:* documents are never publicly accessible; access is audited.
- **P2-02 Duplicate and fake listing detection.** Image hash and text similarity checks, same-phone multi-account flags, flagged-to-moderation. *AC:* known duplicates are flagged in tests.
- **P2-03 Service categories and provider onboarding.** ServiceCategory seeded (electrician, plumber first), provider profile, service areas, portfolio photos, verification. *AC:* provider cannot appear publicly until verified (configurable).
- **P2-04 Service request flow (electrician/plumber).** User picks a category, describes the issue with photos, address, and preferred time. Request is matched to verified providers in the area (notifications). *AC:* request visible only to the owner and matching providers.
- **P2-05 Quotes and booking.** Providers send quotes; user accepts; booking created with a scheduled time; both sides can reschedule/cancel with rules. *AC:* state machine tested; invalid transitions are rejected.
- **P2-06 Chat for service requests.** Reuse the P1-12 module with serviceRequestId context.
- **P2-07 Completion and reviews.** Provider marks complete, user confirms, user leaves a review (one per booking), rating aggregates updated. *AC:* only booking participants can review; no duplicate reviews.
- **P2-08 Listing-to-service integration.** On a listing page and a "saved home" page: "Need an electrician/plumber for this home?" prefilling address and location. *AC:* prefill works from listing.

### Phase 3: Remaining services (week 13-18)

- **P3-01 Home shifting.** Request details: from/to addresses, floor/lift info, inventory checklist, vehicle size, date. Quote comparison view. Optional: price estimator by distance and volume.
- **P3-02 Home renovation.** Project request with scope (rooms, work types), photos, budget range, timeline; multi-stage quote with milestones. Site-visit scheduling.
- **P3-03 Interior design.** Designer profiles with portfolio galleries; request consult; quote by package or per room; project milestones.
- **P3-04 Provider dashboard.** Leads, quotes, bookings, earnings summary, availability calendar, response time stats.
- **P3-05 Service marketplace pages.** SEO landing pages per category + sector (e.g. "plumber in G-13"), provider listing, filters, ratings.

*AC for each:* per-category `details` validated with zod schemas in `packages/shared`; tests for the quote/booking state machine variations.

### Phase 4: Money, trust, and growth (week 19-24)

- **P4-01 Payments.** Gateway integration via hosted checkout (JazzCash/Easypaisa/cards), webhook signature verification, idempotency, payment records. Start with: promoted/featured listings and service booking deposits.
- **P4-02 Escrow-style flow.** Hold deposit until job completion confirmation; dispute window; admin dispute tools. *Needs legal review before enabling (see Section 7).*
- **P4-03 Subscriptions for agents.** Listing packages, featured slots, invoices.
- **P4-04 Price insights.** Price-per-marla by sector from historical listings; price history chart per listing; "price drop" alerts.
- **P4-05 Meilisearch migration** (only if needed): sync pipeline, typo tolerance, Urdu/English synonyms.
- **P4-06 Notifications center.** In-app, push, email, SMS preferences.
- **P4-07 Admin analytics dashboard** and finance reports.

### Phase 5: Mobile apps and scale (week 25+)

- **P5-01 Expo app** reusing the shared package: auth, search, listing detail, favorites, chat, service requests, push notifications.
- **P5-02 Performance and offline-tolerance:** image CDN tuning, caching, low-bandwidth mode.
- **P5-03 Load testing and scaling:** k6 tests, DB tuning, read replica if needed.
- **P5-04 Store releases:** Play Store and App Store submissions.

---

## 7. Tasks only a human can do (Copilot cannot)

Complete these in parallel; several block specific tasks.

| # | Task | Blocks |
|---|---|---|
| H1 | Register the business (SECP/sole proprietorship), open a business bank account, and get an NTN | Payments, app stores, contracts |
| H2 | Create accounts and keys: GitHub org, Firebase, cloud provider, Mapbox/Google Maps, Sentry, email provider, SMS gateway (a local provider with reliable delivery in Pakistan) | P0-06 onward |
| H3 | Buy the domain, set up DNS and email | Launch |
| H4 | Apply for payment gateway merchant accounts (JazzCash/Easypaisa/bank gateway); this takes weeks and needs business documents | P4-01 |
| H5 | Get legal advice: terms of service, privacy policy, agent/provider agreements, listing rules, CNIC data handling, escrow/payments rules, and any real estate advertising requirements in ICT. Do not rely on AI for this | Launch, P2-01, P4-02 |
| H6 | Design: logo, brand colors, and key screens (Figma or similar); Copilot builds UI better from a reference design | P0-05 onward |
| H7 | Write the content: Urdu translations (have a native speaker review), help pages, category descriptions | Launch |
| H8 | Supply and onboard: recruit the first 50-100 agents and 30-50 verified providers per category in Islamabad, manually | Launch |
| H9 | Review every pull request, especially auth, uploads, payments, and admin code | Always |
| H10 | Test on real low-end Android phones and slow networks | Each phase |
| H11 | Run a penetration test or structured security review before public launch | Launch |
| H12 | Set up backups, uptime monitoring, an on-call/incident plan, and a support channel (WhatsApp/email) | Launch |
| H13 | Define business rules: commission, listing fees, cancellation policy, provider vetting standards, review dispute rules | P2-05, P4 |

---

## 8. Launch checklist (Islamabad)

- [ ] Phase 1 + Phase 2 exit criteria met; security checklist (Section 5) complete
- [ ] Penetration test done; critical and high findings fixed
- [ ] Backups verified by an actual restore
- [ ] Terms, privacy policy, and agreements reviewed by a lawyer and published
- [ ] 300+ quality listings seeded with real agents; 20+ verified providers per launch category
- [ ] Monitoring and alerts live; support process ready
- [ ] Soft launch to a limited group (agents + friends) for 2 weeks; fix issues
- [ ] Public launch focusing on a few sectors first, then expand

---

## 9. Prompt templates to use with Copilot

**Start a task:**
> Read `EXECUTION_PLAN.md` and `.github/copilot-instructions.md`. Implement task **P1-04** only. First give me a short implementation plan (files to create/change). Wait for my approval, then implement it with tests.

**Security review of a finished task:**
> Review the code for task **P1-04** against Section 5 of `EXECUTION_PLAN.md`. List any broken access control, missing validation, injection risks, or data exposure. Add missing tests.

**Fix and verify:**
> Run lint, typecheck, and tests. Fix failures without disabling rules or tests, then summarize.

**Task done check:**
> Verify each acceptance criterion for task **P1-04** against the code and tests. List any that are not met.
