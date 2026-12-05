# Home Screen: Design Spec (task P0-09)

> **For Copilot:** Implement the public home page in `apps/web` from this spec. A static visual reference is in `docs/design/home.reference.html` (open it in a browser to see the target). It is plain HTML with inline styles. **Do not copy it as is.** Rebuild it as reusable React components with Tailwind, i18n (en/ur, RTL), and real data hooks. Follow `.github/copilot-instructions.md`.

## Goal
A search-first home page for a property marketplace in Islamabad with integrated home services. Search is the hero. The four services are visible without scrolling far.

## Design tokens (add to `tailwind.config.ts`)

| Token | Value | Use |
|---|---|---|
| `ink` | `#0F172A` | Main text, dark buttons |
| `body` | `#344054` | Paragraph text |
| `muted` | `#475467` | Secondary text (passes 4.5:1 on white) |
| `line` | `#E4E7EC` | Borders |
| `surface` | `#F5F7FB` | Section background |
| `brand` | `#2457D6` | Primary buttons, links |
| `brand-dark` | `#173A9E` | Link hover |
| `brand-soft` | `#E8EEFC` | Chips, icon tiles |
| `warm-soft` | `#FDE9DC` | Icon tiles (accent) |
| `warm-ink` | `#B2430F` | Icons on warm tiles |
| `verified` / `verified-soft` | `#067647` / `#ECFDF3` | Verified badge |
| `hero-gradient` | `linear-gradient(135deg, #E3EDFF, #FFF1E6)` | Hero background only |

- **Font:** Inter (Latin). For Urdu use a readable font such as Noto Nastaliq Urdu or Noto Sans Arabic (test at 16 px+; Urdu needs a larger size and line-height than Latin).
- **Radii:** cards 20 px, search card 24 px, inputs/buttons 12 px, pills 999 px.
- **Touch targets:** at least 44 px high.
- **Container:** max width 1100 px, horizontal padding `clamp(16px, 4vw, 48px)`.
- **Headings:** h1 `clamp(34px, 5.2vw, 58px)`, h2 `clamp(26px, 3.4vw, 36px)`.

## Sections (top to bottom)

1. **Header.** Brand name (placeholder `[YourBrand]`), nav (Buy, Rent, Services, Agents, Post a listing), language switch (اردو / English), Sign in button. On phones, collapse nav into a menu.
2. **Hero** (gradient background). Eyebrow "Islamabad & Rawalpindi", h1 "Find your home. Get it move-in ready.", one-line subtext, then the **search card**:
   - Tabs: **Buy / Rent / Services**. Buy and Rent show: Location (autocomplete for sectors and societies), Type (Any, House, Flat, Plot, Commercial), Budget, Search button. The Services tab swaps the fields to: Service category + Sector + Search.
   - Popular chips: F-6, G-13, E-11, DHA, Bahria Town (link to a prefilled search).
3. **Services row.** Heading "Settling in? We handle the rest." Four cards: Home shifting, Renovation, Interior design, Electrician & plumber. Each has an icon tile, a title, a one-line description, and a link ("Get quotes", "Start a project", "Find a designer", "Book a repair") to `/services/<slug>`.
4. **Featured verified listings.** Grid of listing cards (3 on desktop, 2 on tablet, 1 on phone) loaded from the API (`GET /properties?featured=true&verified=true&limit=6`). Card: cover photo, "Verified" badge, save button (heart, with `aria-label`), price in PKR, title, sector/society, area and beds/baths, **Message** and **Call** buttons (contact revealed only on click, rate-limited). Link "See all listings".
5. **"Three steps. Three minutes."** Three numbered steps: Search, Compare, Move in.
6. **Trust section.** Three cards: Verified agents and providers, Reviews from real bookings, Fake listing protection. **Do not add numbers or statistics until they are real.**
7. **Join cards.** "Agent or agency?" (Post a listing) and "Plumber, mover or designer?" (Join as a provider).
8. **Footer.** Brand, Islamabad Pakistan, About, Contact, Terms, Privacy, language switch.

## Components to create (`apps/web/src/components`)
`SiteHeader`, `LanguageSwitch`, `SearchCard` (with `SearchTabs`, `LocationAutocomplete`), `ServiceCard`, `ListingCard`, `StepList`, `TrustCard`, `JoinCard`, `SiteFooter`. Put shared styles in Tailwind classes, not inline styles.

## Behavior and data
- The search card builds a URL like `/search?purpose=sale&type=house&sector=F-11&maxPrice=...` and navigates. The search page itself is task P1-10.
- Location autocomplete: use a static list of Islamabad sectors and societies for now (`packages/shared/constants/areas.ts`), later replaced by an API.
- Listing cards use a skeleton while loading and an empty state if there are no results.
- The page is server-rendered (SEO): `<title>`, meta description, Open Graph tags, and `Organization` + `WebSite` + `SearchAction` structured data.
- Every string comes from i18n files (`en.json`, `ur.json`). Provide Urdu translations as placeholders marked `TODO: native review`.
- Layout flips to RTL when Urdu is selected (use logical Tailwind classes such as `ms-`, `me-`, `ps-`, `pe-`, `text-start`).

## Accessibility and performance
- Real `<button>`, `<a>`, `<label>` + `<input>` elements. Icon-only buttons need `aria-label`. Decorative SVGs get `aria-hidden="true"`.
- Text contrast at least 4.5:1. Visible focus rings. Keyboard operable tabs (use `role="tablist"` correctly).
- Images through `next/image`, WebP, lazy loading below the fold, explicit width and height.
- Targets: Lighthouse performance > 85 (mobile), accessibility > 95, SEO > 90.

## Acceptance criteria
- [ ] Matches `home.reference.html` visually on desktop (1280 px) and on phone (390 px) with no horizontal scroll
- [ ] Buy/Rent/Services tabs work and produce correct search URLs
- [ ] Urdu + RTL works across the whole page
- [ ] Listing cards load from the API with loading, empty, and error states
- [ ] No hardcoded text; no inline styles; no invented statistics
- [ ] Component tests (Vitest) for `SearchCard` and `ListingCard`; one Playwright test for "search from the home page"
- [ ] Lint, typecheck, and tests pass

## Prompt to give Copilot

> Read `EXECUTION_PLAN.md`, `.github/copilot-instructions.md`, and `docs/design/HOME_SCREEN_SPEC.md`. Open `docs/design/home.reference.html` as the visual reference. Implement task **P0-09** only. First give me a short plan (files to create/change). Wait for my approval, then implement it with tests.
