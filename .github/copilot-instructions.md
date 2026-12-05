# Copilot Instructions: Property + Home Services Platform (Islamabad)

Read `EXECUTION_PLAN.md` at the repo root before doing any task. It is the source of truth for scope, stack, data model, and task order. If a request conflicts with it, ask before deviating.

## Stack (do not substitute without asking)

- Monorepo (pnpm workspaces): `apps/api` (NestJS + TypeScript), `apps/web` (Next.js App Router + TypeScript + Tailwind), `apps/mobile` (Expo React Native, later phase), `packages/shared` (types, zod schemas)
- DB: PostgreSQL 16 + PostGIS, accessed through Prisma (use raw SQL only for PostGIS queries, always parameterized)
- Auth: Firebase Authentication on the free Spark plan, Email/Password + Google only (no phone OTP in v1, it needs a paid plan). The API verifies Firebase ID tokens; never roll custom password auth
- Maps: MapLibre GL JS behind a `MapView` component; tile style URL from `NEXT_PUBLIC_MAP_STYLE_URL` (MapTiler free plan, development only); always show map attribution
- Local services run in Docker (Postgres on port 5433, Redis, MinIO, Mailpit)
- Storage: S3-compatible bucket with pre-signed uploads. Cache/queues: Redis (BullMQ)
- Tests: Jest (api), Vitest + Playwright (web)

## Coding rules

- TypeScript strict mode. No `any` unless commented with a reason
- One module per feature in `apps/api/src/modules/<feature>` with controller, service, DTOs, and tests
- Validate every input with DTOs (class-validator) or zod. Reject unknown fields
- Every endpoint is authenticated unless explicitly marked public. Check **authorization on the server** on every request (ownership and role). Never trust client-supplied user IDs or roles
- Use parameterized queries only. Never concatenate user input into SQL
- Never hardcode secrets. Read config from environment variables validated at startup. Update `.env.example` when adding variables
- Never log PII (phone, CNIC, tokens, addresses)
- File uploads: check MIME type by content, enforce size limits, generate random file names, store privately for documents (CNIC etc.)
- Add rate limiting to auth, OTP, search, chat, and upload endpoints
- All user-facing strings go through i18n (English + Urdu, RTL supported). No hardcoded UI text
- Money is stored as integer PKR (no floats). Times are stored in UTC, displayed in Asia/Karachi
- Pagination on every list endpoint (cursor-based). No unbounded queries; add DB indexes for filtered columns

## Workflow rules

- Work on one task ID at a time from `EXECUTION_PLAN.md`. Do not start the next task unprompted
- For each task: implement, write tests for the acceptance criteria, run lint + tests, then summarize what changed and what is left
- Small commits, conventional commit messages (`feat(listings): ...`)
- If something requires a human action (API keys, accounts, legal decisions), stop and list exactly what is needed instead of mocking it silently
- Free-first: never add a paid service, a service that needs a credit card, or a non-free licence without asking. Anything costly is deferred (see Section 8 of `EXECUTION_PLAN.md`)
- Do not add dependencies without stating why. Prefer well-maintained, widely used packages
- Never disable security features, lint rules, or tests to make something pass
