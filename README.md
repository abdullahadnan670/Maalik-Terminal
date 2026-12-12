# Maalik Terminal

Property and home-services platform for Islamabad and Rawalpindi.

## Prerequisites

- Node.js 24+
- pnpm 9+
- Docker Desktop or Docker Engine with the Docker Compose v2 plugin

Verify Docker:

```bash
docker --version
docker compose version
```

## Local environment

1. Copy the environment template:

   ```bash
   Copy-Item .env.example .env
   ```

   PowerShell is shown above. On macOS/Linux, use `cp .env.example .env`.

2. Start PostgreSQL/PostGIS, Redis, MinIO, and Mailpit:

   ```bash
   docker compose up -d
   ```

3. Check that every service is healthy:

   ```bash
   docker compose ps
   ```

Wait until each service reports `healthy` before starting application services.

## Local service endpoints

| Service            | Endpoint              |
| ------------------ | --------------------- |
| PostgreSQL/PostGIS | `localhost:5433`      |
| Redis              | `localhost:6379`      |
| MinIO API          | http://localhost:9000 |
| MinIO Console      | http://localhost:9001 |
| Mailpit SMTP       | `localhost:1025`      |
| Mailpit web UI     | http://localhost:8025 |

## Useful commands

```bash
# Follow logs
docker compose logs -f

# Stop containers without deleting data
docker compose stop

# Start stopped containers
docker compose start

# Stop and remove containers/network
docker compose down

# Stop containers and delete all local service data
docker compose down -v

# Recreate containers after configuration changes
docker compose up -d --force-recreate
```

## Monorepo validation

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Web development

Run the responsive PWA web app:

```bash
pnpm --filter web dev
```

Open <http://localhost:3000>. Use the language switch to verify English/LTR and Urdu/RTL.

Run web component and browser tests:

```bash
pnpm --filter web test
pnpm --filter web test:e2e
```

## Continuous integration

GitHub Actions runs lint, typecheck, tests, builds, dependency audit, and
Gitleaks secret scanning on pushes and pull requests.

Dependabot runs weekly updates for npm dependencies and GitHub Actions.

The repository is private, so CodeQL is intentionally not enabled; GitHub offers
that separately for public repositories or paid plans.

## MapTiler development setup

Create a MapTiler account and API key for local development. Restrict the key to
`http://localhost:3000` and set:

```text
NEXT_PUBLIC_MAP_STYLE_URL=https://api.maptiler.com/maps/streets-v2/style.json?key=YOUR_RESTRICTED_KEY
```

This is browser-visible configuration. Never add a secret API key or service
credential in `NEXT_PUBLIC_MAP_STYLE_URL`. The map is for development only
until the provider decision is revisited for public/commercial use.

## Error tracking

Sentry is optional for local development. Create a Sentry account only if live
test events are required, then add one DSN for the API and one for the web app:

```text
SENTRY_DSN=https://public@example.ingest.sentry.io/api-project
SENTRY_ENVIRONMENT=development
NEXT_PUBLIC_SENTRY_DSN=https://public@example.ingest.sentry.io/web-project
NEXT_PUBLIC_SENTRY_ENVIRONMENT=development
```

PII scrubbing is enabled for authorization, cookies, passwords, secrets, tokens,
Firebase fields, CNIC values, phone numbers, and email fields. The test routes
are disabled in production:

- API: `GET /diagnostics/sentry-test`
- Web: `/sentry-test`

## API skeleton

Start the API after the local infrastructure services are healthy:

```bash
pnpm --filter api start:dev
```

The API defaults to <http://localhost:3001>.

- Health: <http://localhost:3001/health>
- Swagger: <http://localhost:3001/docs>

### Property drafts API

Property endpoints require a Firebase bearer token. `POST /properties` creates
an owner-scoped draft and accepts partial details for autosave. Owners can
retrieve or update only their own properties with `GET /properties/:id` and
`PATCH /properties/:id`; `DELETE /properties/:id` soft-deletes the draft or
listing. `GET /properties/me?limit=20&cursor=<id>` returns a cursor-paginated
list of the current user's properties.

Submit a complete draft for review with `POST /properties/:id/submit`. Required
listing details and an active area are checked before the status changes from
`draft` (or `rejected`) to `pending`. Users cannot set `active`; moderation and
publication are handled in a later task.

### Property image uploads

Request a private upload URL with
`POST /properties/:propertyId/media` and `{ "contentType": "image/jpeg",
"sizeBytes": 12345, "order": 0 }`. Upload the raw file to the returned URL with
the returned headers, then call
`POST /properties/:propertyId/media/:mediaId/complete`. BullMQ processes the
object in the API worker; poll `GET /properties/:propertyId/media` for its
status and signed read URL. Only JPEG, PNG, and WebP files up to 10 MB are
accepted, with at most 15 images per property. Processing validates image
content, strips metadata, and stores resized WebP output in the private bucket.
Use `PATCH /properties/:propertyId/media/order` with all media IDs in the
desired order to rearrange images.
Local MinIO receives browser upload origins from `CORS_ORIGINS`; configure the
same allowed origin and `PUT`/`Content-Type` headers on a hosted S3-compatible
bucket before using browser uploads there.

### Property moderation

Users submit complete property drafts for review. Moderators and admins can
review the authenticated, cursor-paginated queue at
`GET /admin/moderation/properties`, then approve with
`POST /admin/moderation/properties/:id/approve` or reject with
`POST /admin/moderation/properties/:id/reject` and a reason. Decisions update
the property and create an audit log record in the same database transaction;
rejection feedback is available to the owner when reopening the draft.

### Published property details

Only active, non-deleted properties are available publicly through
`GET /properties/public/:id`. Ready images are served with short-lived signed
URLs; owner phone numbers are omitted until the rate-limited
`POST /properties/public/:id/contact` action is requested. The web detail page
is server-rendered, emits property metadata and structured data, and includes
published detail routes in its sitemap.

Published listings can be searched through the rate-limited
`GET /properties/public/search` endpoint. It supports purpose, type, area,
price range, minimum bedrooms/bathrooms, furnished state, amenities, sort
(`newest`, `price_asc`, or `price_desc`), cursor pagination, and optional
PostGIS map bounds (`minLatitude`, `maxLatitude`, `minLongitude`,
`maxLongitude`). Pages are limited to 50 results.

### Creating a property listing

Signed-in users can create or resume a draft at `/properties/new`. The
multi-step form autosaves while editing, searches active Islamabad/Rawalpindi
areas through `GET /areas`, and stores an optional map pin in the PostGIS
property location. Selecting **Submit for review** sends the completed draft
to moderation; it does not publish or activate the property.

## Database setup

After copying `.env.example` to `.env`, generate Prisma's client and apply migrations:

```bash
pnpm --filter api prisma:generate
pnpm --filter api prisma:deploy
pnpm --filter api prisma:seed
```

Or run the complete database setup:

```bash
pnpm --filter api db:setup
```

Verify PostGIS and the seed data:

```bash
pnpm --filter api db:verify
```

The first migration enables the PostGIS extension and creates the initial `User` table.

## Firebase authentication

P1-01 uses Firebase Authentication for Email/Password and Google sign-in. In
Firebase Console, enable only those two providers and copy the web app settings
to the `NEXT_PUBLIC_FIREBASE_*` entries in `.env`. Set `FIREBASE_PROJECT_ID`
to the same project ID. The API verifies Firebase ID tokens and creates a
database user through `POST /auth/session`; it does not accept a client-supplied
user ID or role.

For local development, set `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` and
`FIREBASE_AUTH_EMULATOR_HOST` to the Auth emulator host and port (for example
`127.0.0.1:9099`), then start the emulator with
`firebase emulators:start --only auth --project YOUR_FIREBASE_PROJECT_ID`.
Without the emulator, the API uses Google Application Default Credentials;
point `GOOGLE_APPLICATION_CREDENTIALS` to a service account file stored
outside this repository. Never commit that file.

## User profile

The authenticated profile endpoints are `GET/PATCH /users/me`,
`POST /users/me/avatar`, and `POST /users/me/deletion-request`. The profile
route only acts on the Firebase-authenticated user. Contact phone numbers are
optional and unverified; a deletion request is recorded for review and does not
immediately sign the user out or remove their account.

Avatar uploads accept JPEG, PNG, or WebP up to 10 MB. The API validates image
content, re-encodes it as WebP, and stores it in the private MinIO/S3 bucket.
Set the `S3_*` values in `.env`; `S3_ENDPOINT` is reachable by the API, while
`S3_PUBLIC_ENDPOINT` must be reachable by the browser for short-lived signed
avatar URLs. Apply the profile schema migration with:

```bash
pnpm --filter api prisma:deploy
```

## Agent onboarding

Signed-in users can submit or update a pending agent application at
`/become-an-agent`. The API uses `GET /agents/me` and `POST /agents/apply`;
the current Firebase user's ID is derived on the server, and submitting an
application does not grant the `agent` role. Verification and role assignment
are reserved for a later review workflow.
