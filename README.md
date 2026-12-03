# Logistics & Distribution Management App

A full-stack web application for running a small distribution business: products, customers, orders, couriers and shipments, with Google Maps routing and PDF documents.

Built with **NestJS, Prisma, PostgreSQL (Supabase) and React + TypeScript**, using **Claude Code** as an AI pair programmer, and covered by a **Playwright API and UI test suite** that runs in CI.

> The user interface is in Turkish, since the app was built for a Turkish-speaking operations team. Code, tests and documentation are in English. A Turkish version of this README (including Windows installer details) is in [`docs/README.tr.md`](docs/README.tr.md).

---

## Features

| Module | What it does |
|---|---|
| **Dashboard** | Order and shipment KPIs, revenue, return/shortage rate, top customers, product sales |
| **Products** | Price plus free-form product info (unique labels, order preserved) |
| **Customers** | Categories, location from a Google Maps link, order history |
| **Orders** | Multi-line orders with VAT, delivery-note photos, invoice PDF, order document PDF, unit-price snapshot at order time |
| **Couriers** | Courier and vehicle records |
| **Shipments** | Assign pending orders to a courier, order the stops, generate a free Google Maps route link, export a PDF list |

### Shipment state machine

```
DRAFT ──report──▶ REPORT_CREATED ──start──▶ STARTED ──deliver──▶ COMPLETED
  ▲                    │                                ▲
  └──────unreport──────┘────────────deliver─────────────┘

Orders:  PENDING ──(report)──▶ IN_SHIPMENT ──(deliver)──▶ DELIVERED
```

- Orders in a shipment are locked: they cannot be edited or deleted.
- An order can belong to only one shipment.
- Started and completed shipments are read-only.
- Delivery writes per-item feedback (delivered and returned quantities) and marks every linked order as delivered in a single transaction.

## Architecture

```
web/       React 18 + Vite + TanStack Query  (admin panel, :5173)
backend/   NestJS 11 REST API + Prisma 5     (/api/v1, :3000)
           └─ PostgreSQL (Supabase), Supabase Storage, Google Maps APIs, PDFKit
e2e/       Playwright tests (API + UI + accessibility)
```

- The Google Maps key stays on the server. The browser only talks to the `/api/v1/maps/*` proxy.
- Every request is validated with `class-validator`: whitelisting, rejection of unknown fields, and typed, range-checked parameters.
- See [`backend/SECURITY.md`](backend/SECURITY.md) for the dependency audit (22 → 3 known vulnerabilities) and the upload hardening (size, count and MIME whitelist).

## Getting started

**Requirements:** Node.js 20+ and a PostgreSQL database (Supabase or local).

```bash
# 1. Configure the backend
cp backend/.env.example backend/.env      # set DATABASE_URL / DIRECT_URL (+ Supabase Storage, Google Maps keys)

# 2. Install, generate the Prisma client and apply migrations
cd backend && npm install && npx prisma generate && npx prisma migrate deploy
npm run seed                               # optional sample data
cd ..

# 3. Start backend (:3000) and web (:5173) together
./run.sh                                   # Windows: powershell -ExecutionPolicy Bypass -File .\run.ps1
```

Open http://localhost:5173.

> **Supabase tip:** use the *session-mode pooler* (port 5432) with `connection_limit=3`. See `backend/.env.example` for details.

## Testing

The test suite lives in [`e2e/`](e2e) and uses **Playwright** for both API and browser tests. It currently has **54 tests** in two projects:

| Project | Scope | Examples |
|---|---|---|
| `api` (39) | REST API, no browser | Shipment state machine and order locking, unit-price snapshot, filters and pagination, input validation, mass-assignment protection, error-response hygiene, PDF generation |
| `ui` (15) | React panel in Chromium | Navigation smoke test, courier CRUD, product form validation, shipment workflow from draft to delivered, **axe-core accessibility scans** |

### Test approach

- **Risk-based:** most of the effort goes into the shipment lifecycle, because a wrong state transition there would ship, lock or lose real orders. Every transition, including the invalid ones, is covered.
- **Independent and parallel:** each test creates its own data through small API factories (`e2e/helpers/factories.ts`) with unique names. No test depends on seed data or on another test.
- **API for setup, UI for behaviour:** UI tests build their preconditions through the API, which is fast and deterministic, and then drive only the behaviour under test through the browser.
- **Known defects as executable documentation:** bugs found by the suite are written as `test.fail()` tests with a description. The suite stays green while a bug exists. Once the bug is fixed, the test starts passing, Playwright reports it as unexpected, and the annotation can be removed.
- **Accessibility baseline:** axe-core runs on every page. Existing issues are recorded as a baseline, so any *new* critical or serious violation fails the build.

### Running the tests

```bash
# app must be running (./run.sh) against a test database
cd e2e
npm install
npx playwright install chromium
npm test                 # all tests
npm run test:api         # API only (fast, no browser)
npm run test:ui          # browser tests only
npm run report           # open the HTML report
```

`API_URL` (default `http://localhost:3000/api/v1/`) and `WEB_URL` (default `http://localhost:5173`) can be overridden with environment variables.

> Tests create records prefixed with `e2e`. Run them against a local or dedicated test database, not production.

### Continuous integration

[`.github/workflows/e2e.yml`](.github/workflows/e2e.yml) runs on every push and pull request. It starts a PostgreSQL 16 service, applies the migrations, starts the backend and the web app, runs the full Playwright suite, and uploads the HTML report as an artifact.

### Findings from the test suite

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | **High** | `OrderItem.unitPrice` and `Shipment.note` existed in `schema.prisma` but no migration created them, so a fresh install failed on every order and shipment creation | **Fixed** (migration `20261203120000_sync_missing_columns`) |
| 2 | Medium | Requests for non-existent records return **500** instead of 404, because Prisma's `P2025` error is not mapped | Open, `test.fail` |
| 3 | Medium | Unique and foreign-key violations (duplicate category, deleting a product used in an order, order for an unknown customer) return **500** instead of 409/400 | Open, `test.fail` |
| 4 | Medium | Orders with zero items are accepted | Open, `test.fail` |
| 5 | Low | Invalid dates on `/stats/*` return 500 instead of 400 | Open, `test.fail` |
| 6 | Low | Courier search lowercases with the Turkish locale, so `UI` becomes `uı` and typing `ui` finds nothing | Open, `test.fail` |
| 7 | Accessibility | Form labels are not linked to their inputs, and filter dropdowns have no accessible name | Open, `test.fail` |
| 8 | Risk | HTML in text fields is stored as-is. React escapes it in the UI, but other consumers (PDF, exports) should not trust it | Open, `test.fail` |

Most of findings 2 to 5 can be fixed in one place with a global NestJS exception filter that maps Prisma error codes (`P2025` → 404, `P2002` → 409, `P2003` → 409/400).

## Scope notes (MVP 1)

- No authentication or roles yet. Couriers receive their shipment list as a PDF.
- The courier mobile app (React Native) is planned for MVP 2.
- A Windows installer (single process serving API and UI on port 3000, with a tray icon) can be built with `scripts/build-windows-installer.*`. See the [Turkish README](docs/README.tr.md#windows-installer-exe-üretimi).

## Built with AI assistance

This project was developed with **Claude Code** as an AI pair programmer, used for planning, implementation, debugging and writing the test suite.
