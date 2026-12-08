# Testing Guide — AgriNexcus

AgriNexcus uses **Vitest**, **Supertest**, **jsdom**, and **React Testing Library** to run isolated unit, API integration, and frontend component tests without touching production data or incurring paid external API calls.

## Prerequisites

- **Node.js 22+** (matching production `node server.ts` runtime)
- Dependencies installed via `npm install` (or `npm ci` in CI)

No external API keys (`GEMINI_API_KEY`, `VITE_GOOGLE_MAPS_API_KEY`, or `DATA_GOV_IN_API_KEY`) are required to run the automated test suite.

## Test Commands

| Command | Description |
| --- | --- |
| `npm test` | Run the entire test suite once (`unit` + `integration` + `frontend`) |
| `npm run test:watch` | Run Vitest in interactive watch mode |
| `npm run test:unit` | Run unit tests only (`tests/unit/`) |
| `npm run test:integration` | Run Express + SQLite API integration tests (`tests/integration/`) |
| `npm run test:frontend` | Run React component & navigation tests (`tests/frontend/`) |
| `npm run test:coverage` | Run all tests and generate V8 coverage reports in `./coverage` |
| `npm run lint` | Run strict TypeScript type-checking (`tsc --noEmit`) |
| `npm run build` | Verify the production Vite bundle builds cleanly |

## Test Suite Architecture

### 1. Unit Tests (`tests/unit/`)
- **`auth.test.ts`** — Password hashing salt uniqueness (`scrypt`), constant-time verification (`timingSafeEqual`), SHA-256 session token hashing, DB session creation/revocation/expiry cleanup, SQLite `ON DELETE CASCADE` foreign keys, and per-IP/path rate limiting (`429` + `Retry-After` + window reset).
- **`agronomy.test.ts`** — ICAR soil health scoring (`evaluateSoilLabParameters`), acidic/alkaline/saline/empty inputs, crop suitability ranking & bucket classification (`evaluateCropAgainstSoil`, `recommendCrops`), STCR `+/-25%` fertilizer dose scaling (`calculateFertilizerPlan`), live vs. demonstration market price handling (`fetchMarketPrices`), and Open-Meteo weather fallback (`fetchLocalWeather`).
- **`locationEconomics.test.ts`** — State agro-climatic profile matching, regional specialty detection, scaled profit/loss & ROI economics (`computeCropEconomics`), reverse geocoding Indian Revenue Division (`administrative_area_level_2` / `level_3`) parsing, strict error throwing when coordinates cannot be resolved (never guessing a city), and manual query lookup.
- **`magicBytes.test.ts`** — Binary header validation (`validateFileMagicBytes`) for JPEG, PNG, WebP, and PDF uploads plus rejection of spoofed MIME types, script payloads, and truncated buffers.
- **`preciseGps.test.ts`** — Strict GPS verification (`<= 1000 m`, rejecting `preset`, null accuracy, and `(0, 0)`), accuracy formatting, error mapping (`permission_denied`, `permissions_policy_blocked`, `timeout`, `coarse_location`), strict `enableHighAccuracy: true` & `maximumAge: 0` acquisition, Android Chrome monotonic boot-time timestamps, fail-fast permission errors, and `AbortController` cancellation.
- **`pdf.test.ts`** — Real `jsPDF` generation for `downloadSoilHealthPdf` (complete multi-section & null/unscored records) and `downloadTestReportPdf` (ASCII sanitization and multi-page pagination).
- **`apiClient.test.ts`** — In-memory Bearer token store (`setAuthToken`/`getAuthToken`), JSON & `FormData` request behavior, and error message parsing.
- **`uiGlossary.test.ts`** — Completeness of all 7 supported languages (`en`, `te`, `hi`, `ta`, `kn`, `mr`, `bn`), English fallback, and static dictionary generation.

### 2. API Integration Tests (`tests/integration/`)
Executed via **Supertest** directly against the real Express `app` exported from `server.ts` using an isolated in-memory SQLite database (`SQLITE_DB_PATH=:memory:`). Production `./data/soilcare.db` is never modified.

- **`auth-and-security.test.ts`** — `/healthz`, iframe-safe security headers, registration validation & duplicate blocking (`409`), login, password hash redaction, profile updates, language patching, password recovery & session revocation, seeded demo sandbox isolation, logout, and `401` enforcement across 18 protected routes.
- **`soil-and-reports.test.ts`** — Lab soil analysis persistence & cross-user isolation, soil photo upload validation (magic bytes, `image_preliminary` with `NULL` score, `502` on upstream failure), PDF soil report OCR upload, owner-only `/api/reports/:id/verify`, and `/api/reports/pdf-log` (`NULL` handling for omitted `referenceId`).
- **`farming-workflows.test.ts`** — Strict GPS accuracy validation on `/api/location/resolve`, popular hubs, crop catalog, `/api/crops/recommend`, `/api/crops/should-i-grow`, `/api/plants/scan`, `/api/disease/detect` (including severity score clamping to `0–100`), `/api/fertilizers/calculate` with rainfall advisory, `/api/profit/calculate` (profit, loss, ROI, negative input rejection), `/api/market/prices`, and `/api/history/overview` user isolation.
- **`chat-and-voice.test.ts`** — `/api/chat/message` validation, soil context injection, history persistence & clearing, `/api/voice/transcribe` MIME & error handling, `/api/voice/speak` WAV LRU cache hit/miss, `/api/voice/speak-stream` progressive PCM streaming & empty-stream `502`, and `/api/translate` schema validation + SQLite cache reuse.

### 3. Frontend Tests (`tests/frontend/`)
Executed in **jsdom** using `@testing-library/react`, `@testing-library/jest-dom`, and `@testing-library/user-event`.

- **`auth-screen.test.tsx`** — Mode tab switching (Sign In / Register / Recover), language selector accessibility, server error rendering, successful login token capture, and demo workspace button.
- **`navigation.test.tsx`** — Unauthenticated guard, sidebar route switching, desktop sidebar collapse toggle, mobile slide-over drawer at `375px` width (open + auto-close on navigation), Google Maps quota banner event handling, and logout session cleanup.
- **`nearby-shops.test.tsx`** — Nearby fertilizer dealer search via mocked `@vis.gl/react-google-maps` (`Place.searchByText`), driving route calculation (`Route.computeRoutes`), `RESOURCE_EXHAUSTED` quota event & error banner, GPS permission denial without guessing a default city, and manual village lookup backup.
- **`chatbot-and-voice.test.tsx`** — Chat history loading, message sending, `502` error banner, clearing history, language-switch translation payload (`targetLang`), and `VoiceAssistantView` error states (unsupported browser microphone, denied permission, and API errors).

## Mocking Policy

Only **external third-party services** are mocked inside isolated test files:
- **Gemini AI SDK** (`server/gemini.ts`) in API integration tests.
- **External HTTP APIs** (Google Maps Geocoding REST, Nominatim, Open-Meteo, `data.gov.in`) via `globalThis.fetch` spies.
- **Google Maps JS SDK** (`@vis.gl/react-google-maps`) in `NearbyShopsView` and `App` frontend tests.
- **Browser Web Audio / Geolocation APIs** where jsdom does not implement hardware drivers.

Production database queries, authentication cryptography, Express routing, Zod validation, soil/crop/fertilizer/profit algorithms, and React state run **unmocked**.

## Database Isolation

`server/db.ts` reads `process.env.SQLITE_DB_PATH`. Setting `SQLITE_DB_PATH=:memory:` opens a fresh per-test-worker SQLite database in RAM with `PRAGMA foreign_keys = ON`. Production startup leaves `SQLITE_DB_PATH` unset and uses `./data/soilcare.db` (or OS temp fallback on read-only containers).

## Continuous Integration

`.github/workflows/ci.yml` automatically runs on every push and pull request:
1. `npm ci`
2. `npm run lint`
3. `npm test`
4. `npm run build`

## Manual Verification Still Recommended

Because automated tests run headless in Node/jsdom without hardware sensors or live paid API quotas, verify the following manually before demos or releases:
- Physical **Android Chrome** and desktop browser GPS auto-detection with `Precise Location` enabled.
- Real live **Gemini API** OCR/vision/TTS responses with a configured `GEMINI_API_KEY`.
- Real **Google Maps** map rendering, pin dragging, and turn-by-turn polylines with an active `VITE_GOOGLE_MAPS_API_KEY`.
- Unicode Indic PDF canvas rendering (`downloadTestReportPdf` with Telugu/Hindi scripts) in a real browser canvas.
