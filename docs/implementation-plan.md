# Jeeb Plan implementation plan

**Planning status** — Specification and repository review complete. Implementation, provider access, pilot data coverage and deployment evidence are pending.

- **DESIGN** — [MVP design scope](specs/design-scope.md). English section references below identify its screens, flows, design behaviors, navigation and launch, and visual rules.
- **PRD** — [Product specification v1.2](specs/product-spec.md). This is the source for product behavior and the 36 acceptance criteria in §17.
- **TECH** — [Technical specification v1.1](specs/tech-spec.md). This is the source for implementation and API contracts. This plan records sequencing, decision rationale, verification and release gates.

## 3.1 Overview

Jeeb Plan helps Persian-speaking visitors discover local leisure options and turn available time, party size and budget into an itinerary they can use. The Tehran pilot starts with automatically refreshed, permitted attraction data and uses location, opening hours, route and group-cost evidence to produce feasible outings. Visitors can browse without creating an account and use a same-browser guest session to build, save, revise and give feedback on plans and receive Tehran recommendations. Rasht, Shiraz and dated events each become available after their own live data gates pass. (PRD §§1–6, 18. DESIGN §§Screens, Navigation and launch.)

**In scope** — Public catalog, guest planner and private retention, data administration, ingestion and generation workers, one staged Tehran production release and subsequent gated trip/event activation. **Out of scope** — Payments and booking, automatic accommodation, intercity travel legs, end-user accounts and cross-device sync, social/chat, calendar, weather, notifications/Web Push, interactive maps, advanced replacement and custom model training. The simple versioned stop replacement remains in scope. (PRD §§1.2, 3, 18.)

Keep the App Router, Prisma schema history, Persian profile, Zod, owned UI kit and existing test tooling. Extend the services layer for the web and Node worker, add a transactional pg-boss boundary, and deploy two images from one commit. Route Handlers carry the specified product API. (TECH §§1–3, 5, 7, 9. ADRs 001 and 008.)

## 3.2 Assumptions and decisions

### Assumptions

1. **A-01** — The exact packages in the checked-in lockfile describe the baseline. Linux build, current security support, production runtime compatibility and privileges are Foundation evidence, with Q-01 covering platform results. (TECH §§1–2, 9; `package-lock.json`, `.nvmrc`.)
2. **A-02** — The repository has an initial local-auth migration. Its production data footprint is unknown. All schema rollout plans begin with additive changes and test upgrades from the checked-in baseline. (TECH §§4, 10; `prisma/migrations/0001_init/migration.sql`.)
3. **A-03** — Local fakes and controlled staging fakes support development and failure injection. Live source, route, model and IdP evidence are required where the release gate calls for it. No provider candidate in PRD §7.1 is selected by this plan. (TECH §§12–13.)
4. **A-04** — Estimates compare PR effort, including targeted tests. They exclude calendar time for approvals, external integration and production pilot observation.
5. **A-05** — One web and one worker replica are pilot sizing assumptions. Database constraints, rate limits and job correctness must already work across replicas. (TECH §§6–7, 10.)

### Decisions

| ID   | Context and options                                                                                                      | Decision and rationale                                                                                                                                                                                                                                                                                    | References                                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| D-01 | QuestUI predates the MVP design.                                                                                         | Use the product specification for behavior and the MVP design scope for visuals. QuestUI is marked archived.                                                                                                                                                                                              | PRD §§14.1, 20. DESIGN visual rules. [Archived QuestUI](specs/questui-DESIGN.md). |
| D-02 | The local reference uses Server Actions and an authenticated shell.                                                      | Keep the existing service and validation layers. Product Route Handlers and page groups follow TECH. The local reference lives in a separate build entry.                                                                                                                                                 | PRD §§12–13. TECH §§3, 5, 9. ADRs 001 and 005.                                    |
| D-03 | Prisma 6 and its migrations are the current baseline.                                                                    | Use the narrow transaction boundary defined in TECH. T-002 proves whether the pinned queue and Prisma versions can share a transaction.                                                                                                                                                                   | TECH §§1–2, 7, 13. ADR 008.                                                       |
| D-04 | Guest, deployed admin and legacy password credentials have different trust boundaries.                                   | Use independent OIDC/MFA admin and guest identities, distributed request controls and a separate build for local password tools.                                                                                                                                                                          | PRD §§3–4, 15. TECH §§5–6, 9–10. Q-05.                                            |
| D-05 | A single Persian locale drives rendering.                                                                                | Use `fa-IR`, RTL and Jalali from the profile. Use locale-prefix selectors and user-initiated same-origin location access.                                                                                                                                                                                 | PRD §§5.1, 14. TECH §8.                                                           |
| D-06 | Stored money, model input and public display have distinct boundaries.                                                   | Compute in integer IRR. Project `*_irr` to the model and `*_toman` to the product API. Round per-person bounds only for display as specified.                                                                                                                                                             | PRD §§8.3, 10.3, AC-24. TECH §§4, 7.                                              |
| D-07 | TECH calls for an end-at-midnight test. Inclusive versus half-open boundaries affect the two-local-date cap.             | Count occupied destination dates in `[start,end)`. A boundary at 00:00 contributes no time to the following day. Preserve the explicit end date/time, reject a third occupied trip date and allow a Tehran overnight outing. Weekend defaults come from the locale/destination rules and remain editable. | PRD §§5.3, 8.2, AC-23/36; TECH §§4, 7.                                            |
| D-08 | A reserve affects which options pass the budget cap.                                                                     | Use 0% for the Tehran pilot and verify the nonzero reserve separately with a 10% fixture. Q-07 signs off the pilot cases and route-time margin.                                                                                                                                                           | PRD §§8.3–4, 19, AC-05. TECH §§7, 12–13.                                          |
| D-09 | A previous product draft allowed 403 or 404 for the wrong owner. Both product requests and HTTP errors use `request_id`. | Adopt TECH §5. Use 401 for missing required credential, 403 for denied admin role and 404 for owner miss. In success `request_id` is the plan request ID where defined. In errors it matches the HTTP correlation header.                                                                                 | PRD §12; TECH §5.                                                                 |
| D-10 | The baseline web runs startup DDL and exposes a single DB health route.                                                  | Use the worker image's one-shot migration command and separate migration identity. Keep `/api/health` as a temporary readiness alias through the probe migration.                                                                                                                                         | TECH §§5, 9–10. T-009–T-011.                                                      |
| D-11 | The model proposes options, and user selections outlive generation.                                                      | Derive request states from validated server coverage. Save and select independently on immutable versions, including after a revision.                                                                                                                                                                    | PRD §§5.4, 6.3, 8.4, 10.4, 11. TECH §§4, 7.                                       |
| D-12 | Clients and workers share wire fields and outcome codes.                                                                 | Use the catalog and feed pagination, result fields, cancellation outcomes and error semantics in TECH §5.                                                                                                                                                                                                 | PRD §§5.4, 8.4, 12. TECH §§5, 7.                                                  |
| D-13 | Public catalog caching and private suggestion reuse have separate lifetimes.                                             | Use the HTTP cache and owner-keyed suggestion rules in TECH, including the precise-location exclusion and same-tab draft limits.                                                                                                                                                                          | PRD §§10.2, 15. TECH §§5–7.                                                       |
| D-14 | The guest's home geography stays fixed while discovery and trip destinations can change.                                 | Rank daily and feed items inside the official Tehran boundary. Use the versioned feed cursor and generic ranking when personalization is off.                                                                                                                                                             | PRD §§3, 5.5, 6.4–6, 9. TECH §§5, 8.                                              |
| D-15 | Provider calls can be slow or return invalid proposals.                                                                  | Use worker budgets, deterministic fallback and server validation. Build daily recommendations without a model call for the page view.                                                                                                                                                                     | PRD §§8–10. TECH §§7–8.                                                           |
| D-16 | Learned history and explicit settings have different reset lifecycles.                                                   | Reset learned signals and invalidate derived results while preserving the explicit settings and saved choices listed in PRD. A saved light/dark choice wins over OS from first paint. With system mode or no saved choice, follow the OS.                                                                 | PRD §§6.6, 14.2, 15, AC-17, AC-27. TECH §§5–6, 8. DESIGN visual rules.            |
| D-17 | Revisions and admin changes need stable operations.                                                                      | Use the revision discriminator, desired-state admin writes and audited access in TECH §5.                                                                                                                                                                                                                 | PRD §§6.7, 12. TECH §§5–7.                                                        |
| D-18 | GPS, optional storage and search extensions depend on need and available permissions.                                    | Apply optional location, allowlisted images and indexed PostgreSQL search. Assess S3 or `pg_trgm` after evidence and approval.                                                                                                                                                                            | PRD §§5.1, 7, 15. TECH §§4, 6, 8.                                                 |
| D-19 | Public browsing is session-free, and guest metrics require a valid identity.                                             | Use the guest-only browser event endpoint and short-lived in-memory buffer in TECH §5. Record durable mutation outcomes on the server.                                                                                                                                                                    | PRD §§5.2, 12, 16. TECH §§5–6, 11.                                                |

## 3.3 Open questions

Implementation can proceed through local contracts, provider-independent code and controlled fixtures while the following evidence is collected. A task dependency requires the predecessor's local or CI acceptance when that work is available with fixtures. The live portion remains open until the corresponding evidence below is recorded. Staging and release sign-off require their applicable live evidence.

| ID   | Status           | Question and evidence required                                                                                                                                                                                                                                               | Owner                                 | Blocked work                                                                                               |
| ---- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Q-01 | **BLOCKING**     | Which Darkube zone/registry/architecture supports private PostgreSQL TLS, pool and queue permissions, PITR, one-off migrations, immutable deploys, health probes, shutdown and candidate load? Confirm staging/production domains, trusted proxy behavior and recovery plan. | Platform lead                         | Stage portion of T-012, T-405–T-408.                                                                       |
| Q-02 | **BLOCKING**     | Which Tehran source grants automated acquisition, storage and display, and supplies accurate links, hours and prices? Record quotas, expiry and restrictions, plus named owner and evidence of an unattended refresh.                                                        | Data lead + product owner             | Live adapter in T-103, unattended proof in T-105 and Tehran release T-407–T-408.                           |
| Q-03 | **BLOCKING**     | Which route provider is reachable and licensed for accepted modes, directed/return legs and cache rights? What constitutes a valid labeled estimate for uncovered cases?                                                                                                     | Integrations lead + product owner     | Live routing in T-204, route-dependent pilot proof in T-407 and trip gates.                                |
| Q-04 | **BLOCKING**     | Which DeepSeek JSON-capable model, quota and daily spend cap are approved? Demonstrate authenticated JSON, latency/failure and Persian quality in-zone. Is rules-only public pilot allowed if paid model approval fails?                                                     | Product owner + integrations lead     | Real configuration/sign-off in T-211 and T-407. A rules-only exception requires explicit product approval. |
| Q-05 | **BLOCKING**     | Which admin IdP/claims demonstrate MFA, exact callbacks, issuer/subject enrollment, revocation and responsible credential rotation?                                                                                                                                          | Security lead                         | Real OIDC portion of T-013 and T-012. Release with no independent admin is blocked.                        |
| Q-06 | **BLOCKING**     | Approve idle/max guest, location payload TTL, raw events, logs, backups and deletion-marker storage/retention. Who approves Persian policy/terms, and can deletion replay survive a restore?                                                                                 | Product/privacy owner + platform lead | Live policy activation in T-304/T-307, T-401 and T-406–T-408.                                              |
| Q-07 | **BLOCKING**     | Sign off representative cost scenarios at the specified 0% pilot reserve and approve the route-time safety margin.                                                                                                                                                           | Product owner                         | Live cost/time scenario sign-off in T-407. Local development uses 0% with a separate nonzero fixture.      |
| Q-08 | **BLOCKING**     | Approve the authoritative Tehran boundary, city center and fixture/live scenario matrix, including representative time/budget pairs. For each later city approve official boundary and eligible periphery, and for each event category approve source-specific freshness.    | Product owner + data lead             | Live scope in T-101/T-305 and T-407. Separate decisions block individual T-501/T-502/T-503 gates.          |
| Q-09 | **NON-BLOCKING** | Does the pilot need additional brand assets beyond the approved tokens and wordmark?                                                                                                                                                                                         | Design lead                           | Use existing local branding until instructed.                                                              |
| Q-10 | **NON-BLOCKING** | What adoption targets should follow the first production baseline? Confirm optional analytics dimensions after measuring.                                                                                                                                                    | Product owner                         | Ship the specified instrumentation and record the baseline in T-407.                                       |
| Q-11 | **NON-BLOCKING** | Which text ambiguity patterns warrant a user-facing confirmation prompt versus ignoring that optional preference? Review first fixture results.                                                                                                                              | Product owner + design lead           | Ship explicit structured constraint precedence in T-210/T-213.                                             |

## 3.4 Boilerplate strategy

| Classification                      | Verified paths                                                                                                                                                                                                                       | Use and cost                                                                                                                                                                                                                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reuse as-is                         | `src/lib/t.ts`, `src/messages/index.ts`, `src/components/UiComponents.tsx`, `src/components/ui/card.tsx`, `src/components/ui/form-field.tsx`, `src/components/ui/bidi.tsx`, `src/app/fonts/Vazirmatn.woff2`, `src/app/fonts/OFL.txt` | Keep dictionary lookup, UI import surface, label/error wiring, bidi and licensed local font. Add domain components and dictionary entries at the same boundaries.                                                                                                               |
| Reuse as-is                         | `src/services/user.service.ts`, `src/actions/user.actions.ts`, `src/lib/validations/user.ts`, `src/__tests__/helpers/prisma-mock.ts`, `src/__tests__/factories/index.ts`                                                             | Preserve the Users logic in the separate local reference under T-013. Product services and credentials stay independent.                                                                                                                                                        |
| Reuse as-is                         | `tsconfig.json`, `postcss.config.mjs`, `.prettierrc`, `.editorconfig`, `renovate.json`                                                                                                                                               | Strict TS with `@/*`, Tailwind 4/PostCSS, existing formatter and dependency policy. Keep prior migration immutable.                                                                                                                                                             |
| Extend                              | `src/app/layout.tsx`, `src/app/globals.css`, `src/lib/locale.ts`, `src/lib/theme.ts`, `src/lib/format.ts`, `src/lib/persian.ts`, `src/lib/navigation.ts`, `src/messages/fa.ts`                                                       | Reuse layout, direction, token palette and normalization. Complete token sizing, `fa-IR` CSS, three-state theme, mobile nav, exact money handling, half-space search and city-time display. The current formatter defaults to whole currency display and accepts JS numbers.    |
| Extend                              | `src/components/ui/date-picker.tsx`, `src/components/ui/stepper.tsx`, `src/components/layout/ThemeToggle.tsx`, `next.config.ts`                                                                                                      | Harden keyboard and 320px date UI. Extend two-mode theme to system. Current global Permissions-Policy disables geolocation, so permit only same-origin when a user opts in. Keep security primaries and gated image hosts.                                                      |
| Extend                              | `prisma/schema.prisma`, `prisma.config.ts`, `prisma/seed.ts`, `src/lib/env.ts`, `src/lib/prisma.ts`, `src/lib/logger.ts`                                                                                                             | Add domain migrations, separate role/runtime validation and log schemas. T-013 moves the password-user seed to the local reference. A plain Node worker needs an unpoisoned construction seam because `src/lib/prisma.ts` and `src/lib/env.ts` currently import `server-only`.  |
| Extend                              | `eslint.config.mjs`, `scripts/rtl-smoke-check.mjs`, `vitest.config.mts`, `e2e/playwright.config.ts`, `.github/workflows/ci.yml`                                                                                                      | Preserve layer/RTL checks and unit conventions. Add real PostgreSQL target, guest browser contexts, worker build/smoke and release gating. Existing browser project borrows password admin storage state and does not prove guest isolation.                                    |
| Replace production role             | `src/proxy.ts`, `src/app/(app)/layout.tsx`, `src/app/(app)/admin/layout.tsx`, `src/lib/auth.ts`, `src/services/auth.service.ts`, `src/app/(auth)/login/page.tsx`                                                                     | Introduce product and OIDC layouts and move the password tool and its actions out of the product build entry under T-013. Medium integration and regression cost because the current proxy routes most unauthenticated pages to `/login` and the local throttle is per process. |
| Replace placeholder                 | `src/app/page.tsx`, `src/components/layout/Header.tsx`, `src/components/layout/Sidebar.tsx`                                                                                                                                          | Replace placeholder root with discovery and use new product nav. Keep the sidebar and header for the local legacy reference. Medium UI effort and a new responsive regression surface.                                                                                          |
| Replace startup/deployment behavior | `Dockerfile`, `docker-entrypoint.sh`, `docker-compose.yml`, `.dockerignore`, `src/app/api/health/route.ts`                                                                                                                           | Replace one runner with two named targets and move startup DDL to a controlled migrator. Split health probes. High integration cost because release permissions and recovery need real Linux/PostgreSQL/Darkube validation.                                                     |
| Add                                 | `src/app/(site)/`, `src/app/(admin)/`, domain paths under `src/services/`, `src/runtime/`, `src/worker/`, `tests/integration/`, `docs/runbooks/`                                                                                     | Product pages, thin API, domain/adapters, web/worker runtime entry points, database proofs and operational procedures. Treat additions as proposed paths.                                                                                                                       |

Baseline versions verified from `package-lock.json`: Next 16.3.5, React 19.3.0, Prisma 6.19.3, TypeScript 6.0.3, Zod 4.6.5, Tailwind 4.3.3, React Hook Form 7.88.0, Pino 10.3.1, Vitest 5.0.0, Playwright 1.63.0, ESLint 9.39.5 and Prettier 3.9.6. `.nvmrc` sets Node 24.23.0, ADR 008 records npm 11.21.3, and CI and local Compose use PostgreSQL 17 Alpine images. No CONTRIBUTING file was found in the repository. Local Next guides consulted are `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md`, `16-proxy.md` in the same folder and `01-app/02-guides/self-hosting.md` below the same docs root.

### Dependency additions

| Candidate           | Use, alternative and maintenance evidence                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pg-boss`           | Spec-mandated queue. Keep one PostgreSQL service and avoid a custom queue or Redis. Verify supported candidate on Node 24/PostgreSQL 17 and pin package/schema pair with security advisory review. Upstream publishes fixes and schema changes. [Releases](https://github.com/timgit/pg-boss/releases).                                                                                                           |
| `pg`                | Direct runtime dependency only for the narrow shared transaction seam and pool if the Prisma 6 route fails T-002. Use one client for begin/job/request/commit and retain Prisma elsewhere. Review its current support, types and release compatibility when pinning. [Transactions](https://node-postgres.com/features/transactions) and [maintenance history](https://github.com/brianc/node-postgres/releases). |
| `openid-client` 6.x | Candidate for OIDC protocol validation and PKCE. Prefer maintained protocol support to hand-rolled OIDC or a broad user-account framework. Confirm chosen IdP interoperability and support at T-013. [Supported versions](https://github.com/panva/openid-client#supported-versions).                                                                                                                             |
| `esbuild`           | Promote the existing transitive lockfile dependency to an explicit build-only dependency for Node entrypoints and aliases, with Prisma engine/runtime modules external. Compare to `tsc` output with unresolved aliases and runtime `tsx`. Keep `tsc --noEmit` for types. [External packaging](https://esbuild.github.io/api/#external) and [release maintenance](https://github.com/evanw/esbuild/releases).     |

### Target tree

```text
src/
  app/
    layout.tsx, globals.css, fonts/
    (site)/                    # /, explore, items/[id], planner, plans, for-you, saved, settings
    (admin)/admin/              # deployed OIDC admin data console
    api/                       # JSON contract and live/ready probes
  components/                  # existing UI barrel/kit plus catalog, planner, recommendations, settings
  lib/                         # locale/format, HTTP/session edge and shared validations
  messages/                    # Persian dictionary
  services/
    admin/  ai/  analytics/  catalog/  ingestion/  ops/
    personalization/  planner/  pricing/  queue/  recommendations/  routing/  session/
  runtime/                     # Node process configuration and DB construction
  worker/                      # consume, reconcile, schedule, migrate, heartbeat
  __tests__/                   # Vitest domain and handler tests
dev/legacy/                    # separate local Next.js entry, /login and /admin/users, actions and seed
prisma/
  schema.prisma, migrations/
tests/integration/             # real PostgreSQL and mock upstreams
tests/performance/
e2e/                           # Playwright local reference and product projects
docs/runbooks/
.github/workflows/
Dockerfile
docker-compose.yml
```

## 3.5 Architecture overview

```mermaid
flowchart LR
  Browser["Persian SSR and client islands"] --> Edge["Darkube ingress / TLS"]
  Edge --> Web["Next.js product API and site"]
  Web --> Domain["Shared services and validation"]
  Web --> IdP["Admin IdP / MFA"]
  Domain --> DB[("Private PostgreSQL")]
  DB --- Jobs["pg-boss queue schema"]
  Worker["Private Node worker and UTC scheduler"] --> Jobs
  Worker --> Domain
  Worker --> Source["Licensed catalog adapters"]
  Worker --> Route["Route provider"]
  Worker --> DS["DeepSeek JSON"]
```

- **Discovery** — Scheduled source slots produce validated, provenance-aware batches. Publication updates catalog/field freshness and city version. Web SSR calls catalog services directly. Version and TTL control public HTTP cache invalidation. Precise-distance queries are private or uncached. Licensed images have a local fallback. (TECH §§3–5, 7–8.)
- **Planner** — Guest POST validates schema, policy and shared quota, then atomically commits the request and its queue job. Worker claims an attempt, takes an eligible catalog snapshot, prices/schedules, asks DeepSeek within its budget, runs final validation and falls back as needed. Only current attempt with active owner and an open request can commit plans/stops and terminal state. Cancellation and expiry race against that commit. Web reads and polls PostgreSQL state without relying on process memory. (TECH §§4–7.)
- **Retention** — Saves and selection are separate unique owner relations. Reaction and visibility are separate, reversible channels. Recency/weights affect only soft ranking. Daily and feed filter official Tehran before scoring and invalidate on catalog, date and preference changes. Deletion revokes first, then cleans and retains a minimal recovery marker. (TECH §§4–8.)
- **Operations** — OIDC principal authorizes admin with immutable actor/target audit. A separate migration role handles schema. Web and worker have least privileges. The worker stores heartbeat and lease evidence. (TECH §§6, 9–12.)

### Data and asynchronous contracts

| Area      | Model and invariants                                                                                                                                                                                                                                                                                                                                                | Reference          |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Identity  | `guest_sessions`, `session_settings`, `admin_users`, independent admin credentials and `admin_audit_log`. Unique hashed guest credentials, server-established home, expiry/revocation, issuer+subject admin allowlist, actor/target audit.                                                                                                                          | TECH §§4, 6        |
| Catalog   | `cities` (IANA tz, IRR, center, GeoJSON boundary), `city_categories`, allowed trip-periphery relation, `sources`, `catalog_items`, `item_sources`, `occurrences`, `opening_hours`, `price_quotes`, `ingestion_runs`. City/status/category, item/start, source/external ID and per-source slot indexes/uniques. Correlation and versions from actual verified facts. | TECH §§4, 7–8      |
| Planner   | `plan_requests`, `plans`, `plan_stops`, scoped unique idempotency key and input hash, owner composite FKs, dates and unique within-day order, immutable source/price/path snapshot and parent ID. `timestamptz` for instants, `date` for local calendar-day keys, local weekly hours.                                                                               | TECH §§4–5, 7      |
| Retention | `interactions`, `feedback_state`, `session_preferences`, `saved_items`, `plan_selections`, `daily_recommendations`, owner/time indexes and versioned daily rows keyed by session/home city/date. Deletion marker lives through eligible backup expiry.                                                                                                              | TECH §§4, 6, 8, 10 |
| Jobs      | `plan.generate`, `catalog.ingest`, `maintenance.cleanup`. A payload carries only schema version and persistent work ID. UTC scheduling, current-side-effect attempt fencing and compatible deserialization. Worker owns provider calls and drain, and migration owns DDL.                                                                                           | TECH §§7, 9–10     |

### HTTP contracts

The table is a delivery index. Use [TECH §5](specs/tech-spec.md#۵-قرارداد-وب-و-api) for response fields, pagination, cancellation and revision payloads, and event validation. Use [TECH §10](specs/tech-spec.md#۱۰-استقرار-روی-darkube-هم‌روش) for probe behavior and the alias retirement rule.

| Endpoint                                                                                      | Implementation tasks |
| --------------------------------------------------------------------------------------------- | -------------------- |
| `GET /api/cities`, `GET /api/items`, `GET /api/items/:id`                                     | T-106, T-107         |
| `POST /api/session`, `DELETE /api/session`                                                    | T-006, T-304         |
| `GET/PATCH /api/session/settings`, `POST /api/session/reset-preferences`                      | T-303                |
| `POST /api/session/events`                                                                    | T-308                |
| `POST /api/plan-requests`, `GET /api/plan-requests/:id`, `POST /api/plan-requests/:id/cancel` | T-207, T-208         |
| `GET /api/plans/:id`, `POST /api/plans/:id/select`, `POST /api/plans/:id/revise`              | T-215, T-217, T-310  |
| `GET/POST /api/saved`, `DELETE /api/saved/:id`                                                | T-302                |
| `PUT/DELETE /api/feedback/:type/:id`                                                          | T-301                |
| `GET /api/recommendations/daily`, `GET /api/recommendations/feed`                             | T-305                |
| `/api/admin/auth/*`, `GET /api/admin/catalog`, `PATCH /api/admin/catalog/:kind/:id`           | T-013, T-111         |
| `GET /api/health/live`, `GET /api/health/ready`, `GET /api/health`                            | T-011                |

## 3.6 Phased implementation roadmap

The numbered steps within each phase show suggested execution order. Task IDs remain stable for traceability. The Foundation flow runs T-013 before T-012. In Planner, the form track can start before worker integration, and T-219 precedes T-209 and T-210. Use the explicit dependencies in §3.7 to start independent work in parallel.

### Phase 0 — Foundation

Prove the stack and build a secure web/worker base.

**Exit criteria** — Linux clean/upgrade builds and atomic queue proof pass. Same-commit web, worker and DB stage smoke, separate guest/admin credentials, migration role, HTTPS, static assets and first provider reachability checks are recorded. Q-01/Q-05 can block stage completion while local work advances.

1. T-001 — Record and reproduce the Linux baseline
2. T-002 — Prove atomic queue transactions and choose the driver boundary
3. T-003 — Validate hosting and provider prerequisites
4. T-004 — Establish role-specific runtime configuration and server boundaries
5. T-005 — Wire the shared HTTP boundary and product route access
6. T-006 — Create a guest identity and ownership seam
7. T-007 — Enforce distributed request limits and verify trusted proxy identity
8. T-008 — Define separate admin identity, allowlist and audit storage
9. T-009 — Package the private worker and a controlled migration command
10. T-010 — Build the web/worker images and local Compose workflow
11. T-011 — Split liveness and readiness and add heartbeat
12. T-013 — Wire the OIDC browser flow and protect admin route groups
13. T-012 — Gate Foundation on CI and Darkube staging smoke

### Owner-approved first delivery

The Tehran pilot is the active delivery scope as of 2026-12-11. It uses the accepted Foundation and the three acceptance actions in ADR 022. The following phases retain their original task IDs and remain the broader backlog. [Tehran pilot decision](decisions/022-tehran-first-pilot.md)

### Phase 1 — Discovery

Publish a searchable, authorized and fresh Tehran catalog.

**Exit criteria** — A permitted static source completes unattended refresh and failure/replay tests. Public RTL routes work without guest credentials, switching city and filtering have safe empty states, and admin changes are audited. Dated events remain gated. Q-02/Q-08 can block live evidence.

1. T-101 — Add city, availability and source registry data
2. T-102 — Model item provenance, occurrences, and versioned price/hours
3. T-103 — Build the approved-source adapter and network safety layer
4. T-104 — Publish complete or partial catalog batches safely
5. T-105 — Schedule ingest with a single durable slot per source
6. T-106 — Implement public list/search and version-aware cache
7. T-107 — Implement public item details and eligible planner handoff
8. T-108 — Implement the Persian public shell and visual tokens
9. T-109 — Implement three-mode theme without flash
10. T-110 — Build the public discovery home
11. T-111 — Build audited admin data controls
12. T-112 — Deliver searchable explore with bounded filters and sorting

### Phase 2 — Planner

Produce constrained, durable and revisable results.

**Exit criteria** — Demonstrate authenticated enqueue → valid result/partial/no fit, cancel/race/restart and owned snapshot revision. Exercise both rule-only and DeepSeek fault modes with fakes, plus authorized routing/model staging proof. Q-03/Q-04/Q-07 gate live behavior.

1. T-201 — Normalize planner inputs and destination-local dates
2. T-202 — Compute exact group costs and API money values
3. T-203 — Retrieve and rank eligible documented candidates
4. T-204 — Implement the route adapter and verified estimate policy
5. T-205 — Validate schedules using real occurrence, route and cost evidence
6. T-206 — Add request and immutable plan persistence schema
7. T-207 — Expose atomic create and owner-only status APIs
8. T-208 — Implement cancellation and fenced state transitions
9. T-212 — Build planner form for time, location and companions
10. T-213 — Add budget, preferences and submission/retry UI
11. T-219 — Generate stable alternatives and partial/no-result classifications
12. T-209 — Wire worker generation, retry and reconciliation
13. T-210 — Add DeepSeek schema, prompt and privacy boundary
14. T-211 — Integrate model budgets, caching and safe failover
15. T-214 — Build results states, polling and cancellation UX
16. T-215 — Implement owner snapshots and live validity overlays
17. T-216 — Render timeline and category cost breakdown
18. T-217 — Implement versioned revise and constrained stop replacement
19. T-218 — Wire change, refresh and replacement actions to planner surfaces

### Phase 3 — Retention

Make same-browser returns and preferences reliable.

**Exit criteria** — Show independent save/select/reactions, same-browser settings and guest cleanup, update by refresh and immutable Tehran feed geography, plus privacy-safe analytics and tests for another browser.

1. T-301 — Persist reversible feedback and per-feature preferences
2. T-302 — Save places and plans independently and show the private lists
3. T-303 — Expose guest settings and coherent preference reset
4. T-304 — Implement privacy deletion and cancellation fence
5. T-305 — Rank the Tehran feed and persist daily recommendations
6. T-306 — Build the For You page and shared interaction controls
7. T-307 — Implement data cleanup, expiry and restore-deletion evidence
8. T-310 — Implement optional plan selection as a separate signal
9. T-308 — Record privacy-minimal product analytics
10. T-309 — Verify cross-domain privacy and UX flows

### Phase 4 — Release

Approve evidence and ship Tehran static coverage.

**Exit criteria** — Complete representative live Tehran short/day outings, P0 test evidence, a11y/performance checks, approved policies, alerts, immutable promotion and tested rollback/restore. Verify production publicly with a clean guest.

1. T-401 — Harden release headers, privacy and dependency controls
2. T-402 — Publish safe operational metrics, correlation and alerts
3. T-403 — Measure performance and tune pilot capacity
4. T-404 — Audit mobile RTL, accessibility and resilient UX
5. T-405 — Prove immutable promotion, migration and rollback
6. T-406 — Exercise backup/PITR, recovery and deletion replay
7. T-407 — Validate the live Tehran launch gate
8. T-408 — Promote the approved Tehran release and verify production

### Phase 5 — Gated activation

Enable individual travel cities and dated categories after live proof.

**Exit criteria** — Each enabled destination passes both one-day and complete two-day scenarios with current evidence. Each dated category passes its own source change/cancel TTL test. Additional gates may remain closed after Tehran release.

1. T-501 — Validate and enable Rasht short trips
2. T-502 — Validate and enable Shiraz short trips
3. T-503 — Validate each dated-event source before category activation

## 3.7 Task breakdown

Each task targets one focused PR. XS means a targeted config or documentation change, S a small vertical slice, M one service, API or UI behavior with tests, and L a bounded integration change. Reassess the estimate at PR start. Files listed include current and proposed paths. Tests run at the nearest practical layer using §3.9 suites.

### Phase 0 — Foundation

#### T-001 — Record and reproduce the Linux baseline

Run a clean lockfile install, generate Prisma, and build on the candidate Node 24 Debian slim image with no reachable DB. Record npm, exact package versions, base image digest and PostgreSQL parity. Align the manifest/runtime if required.

- **Files** — `README.md`, `package.json`, `package-lock.json`, `.nvmrc`, `docs/decisions/008-project-bootstrap.md`.
- **Dependencies** — None. **Size** — S. **Risks** — K-01.
- **Trace** — R-01.
- **Acceptance** — Linux install and build are reproducible, with ABI and PostgreSQL version recorded for all environments.
- **Tests** — Build smoke with unreachable DB and no provider configuration.

#### T-002 — Prove atomic queue transactions and choose the driver boundary

Pin a supported pg-boss release. Prove create-request and queue send on one PostgreSQL connection. Use a documented compatible Prisma adapter only if verified with the pinned Prisma version. Otherwise use a narrow pg transaction and parameterized SQL for the atomic paths. Expose one send seam that takes the existing transaction.

- **Files** — `package.json`, `package-lock.json`, `src/services/queue/transaction.ts`, `tests/integration/queue-transaction.test.ts`.
- **Dependencies** — T-001. **Size** — M. **Risks** — K-02.
- **Trace** — R-02, R-05, AC-21.
- **Acceptance** — On deliberate rollback neither row persists. Both persist exactly once on commit, even when two connections race the same key. Record driver, queue schema and connection budgets.
- **Tests** — PostgreSQL commit/rollback/race test against the pinned queue library.

#### T-003 — Validate hosting and provider prerequisites

Run a temporary Linux connectivity probe from the candidate Darkube zone. Record registry/digest, architecture, ingress/probe, shutdown, private runner or one-off command and PG TLS/PITR evidence. Collect legal and operational evidence for the Tehran source, routing, DeepSeek and admin IdP. Parallelize those checks. Log only redacted evidence.

- **Files** — `docs/runbooks/staging-evidence.md`.
- **Dependencies** — T-001. **Size** — M. **Risks** — K-03, K-04, K-05.
- **Trace** — R-01, R-23, R-24, R-39, R-49, R-50.
- **Local acceptance** — Record a named owner, an outcome or a specific blocker, and fixture inputs for each prerequisite.
- **Live acceptance** — Record verified platform and provider outcomes as access becomes available. Real source refresh and rollout smoke are later tasks.
- **Tests** — Manual control-plane checks and minimal HTTP/JSON, route, OIDC discovery and TLS/DB probes from the candidate zone.

#### T-004 — Establish role-specific runtime configuration and server boundaries

Split lazy web/build validation from worker and migration boot validation and factor worker-safe Prisma construction. Add lint rules for runtime, services, Route Handler and client imports. Add roles, TLS and bounded connection config without printing values.

- **Files** — `.env.example`, `src/lib/env.ts`, `src/lib/prisma.ts`, `src/runtime/env.ts`, `src/runtime/database.ts`, `eslint.config.mjs`.
- **Dependencies** — T-001. **Size** — M. **Risks** — K-01.
- **Trace** — R-01, R-03, R-19, R-43.
- **Acceptance** — Web builds with no secrets or live DB, worker runs outside React, runtime rejects a missing required var by name and private dependencies cannot be imported from client code.
- **Tests** — Vitest env modes and lint negative fixtures or rule checks.

#### T-005 — Wire the shared HTTP boundary and product route access

Define the product proxy, route groups and per-entry role checks independently of local password auth. Add the JSON error mapper, server-generated correlation ID, no-store helper, mutation origin policy and explicit same-origin geolocation policy. Follow the Route Handler boundary in AGENTS.md. T-013 moves the local reference to its separate build entry.

- **Files** — `src/proxy.ts`, `src/lib/http.ts`, `next.config.ts`, `src/messages/fa.ts`, `src/app/(app)/layout.tsx`, `AGENTS.md`.
- **Dependencies** — T-004. **Size** — M. **Risks** — K-06.
- **Trace** — R-03, R-06, R-07, R-08, AC-01.
- **Acceptance** — Public pages are readable cookie-free. Private responses and Set-Cookie are no-store. Errors use the prescribed statuses and unknown errors are redacted. Geolocation needs an explicit action.
- **Tests** — Playwright header/matcher checks and Vitest response/Origin tests.

#### T-006 — Create a guest identity and ownership seam

Create minimal city and guest/session-setting tables plus a stable Tehran home row and required FK. T-101 extends cities with verified geography and activation. Hash at least 32 random bytes, establish expiry/revocation lookup and implement lazy POST creation/recovery. Add a shared in-flight client bootstrap for simultaneous operations.

- **Files** — `prisma/schema.prisma`, `prisma/migrations/`, `src/services/session/guest.ts`, `src/lib/guest-session.ts`, `src/app/api/session/route.ts`, `src/lib/guest-bootstrap.ts`.
- **Dependencies** — T-004, T-005. **Size** — M. **Risks** — K-06.
- **Trace** — R-04, R-06, R-08, R-09.
- **Acceptance** — Cookie attributes match TECH §6, only a hash persists, valid cookie restores its session and bad/expired/revoked credentials fail. No authenticated user account is created.
- **Tests** — Real DB expiry, cookie and same-browser restart tests; Playwright shared bootstrap check.

#### T-007 — Enforce distributed request limits and verify trusted proxy identity

Use atomic PostgreSQL counters for short-lived HMAC network keys and session keys. Put limits at session creation and admin authentication, expose the planner quota seam. Verify origin and trusted ingress assumptions before enabling network-based limits.

- **Files** — `prisma/schema.prisma`, `prisma/migrations/`, `src/services/session/rate-limit.ts`, `src/lib/network-identity.ts`.
- **Dependencies** — T-005, T-006. **Size** — M. **Risks** — K-06.
- **Trace** — R-10, R-19.
- **Acceptance** — Concurrent replicas agree on limits. Untrusted forwarding headers cannot reset a quota; 429 includes time to retry where known.
- **Tests** — Real DB concurrent limits, spoofed header and missing-trust tests.

#### T-008 — Define separate admin identity, allowlist and audit storage

Add admin_users with local issuer/subject authorization, independent hashed admin session lifecycle, revocation and admin audit storage. Supply a minimal authenticated principal for OIDC callbacks and recheck current role per operation.

- **Files** — `prisma/schema.prisma`, `prisma/migrations/`, `src/services/admin/identity.ts`, `src/lib/admin-session.ts`.
- **Dependencies** — T-003, T-005, T-007. **Size** — M. **Risks** — K-06.
- **Trace** — R-08, R-11, R-12.
- **Acceptance** — Guest and local password credentials cannot resolve as an admin principal. Changing the allowlist denies a subsequent call even with a still-valid cookie.
- **Tests** — DB integration for admin credential isolation, expiry/revocation, issuer-subject match and audit fields.

#### T-009 — Package the private worker and a controlled migration command

Emit dist/worker.js and dist/migrate.js with alias resolution and external native/production modules. Apply app and queue DDL through one release lock and separate migration identity. Bootstrap queue definitions with the release runner. Runtime consumes without applying migrations and drains on SIGTERM.

- **Files** — `src/worker/index.ts`, `src/worker/migrate.ts`, `scripts/build-worker.mjs`, `package.json`, `prisma.config.ts`.
- **Dependencies** — T-002, T-004. **Size** — M. **Risks** — K-01, K-02.
- **Trace** — R-02, R-05, R-43, R-44.
- **Acceptance** — Empty DB and upgrade from baseline work, rerunning migration is safe, concurrent migration serializes, and normal web/worker roles cannot perform DDL.
- **Tests** — Linux build/entrypoint checks and real DB migration/role/stop tests.

#### T-010 — Build the web/worker images and local Compose workflow

Add named non-root web/worker targets, exact Linux base, lockfile-based runtime dependency install, copied standalone assets, checked build context and one-shot migrate after healthy PostgreSQL. Remove startup DDL and keep a local DB-only command.

- **Files** — `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `docker-entrypoint.sh`, `.gitignore`, `package.json`.
- **Dependencies** — T-009. **Size** — M. **Risks** — K-01, K-03.
- **Trace** — R-01, R-43, R-44.
- **Acceptance** — Compose config validates and web/worker start only after successful migration. a failed migration blocks startup. Static assets load and only web is externally exposed in the full stack.
- **Tests** — Linux two-target and Compose smoke, including empty and upgraded DB.

#### T-011 — Split liveness and readiness and add heartbeat

Serve liveness without DB dependency, bound readiness by DB time and app/queue schema compatibility, and record worker heartbeat with replica ID. Route `/api/health` through the same readiness logic. Point new probes to the explicit paths and retire the alias under TECH §10.

- **Files** — `src/app/api/health/`, `src/services/ops/readiness.ts`, `src/worker/heartbeat.ts`, `e2e/health.spec.ts`.
- **Dependencies** — T-009. **Size** — S. **Risks** — K-03.
- **Trace** — R-45, R-46.
- **Acceptance** — Live stays `200` during DB failure. Readiness and alias share their `200` and bounded `503` contract. Provider outages leave probe status independent.
- **Tests** — Unit probe states, HTTP parity of readiness and alias with the DB healthy and unavailable, and process restart smoke.

#### T-013 — Wire the OIDC browser flow and protect admin route groups

Use a maintained OIDC client for code flow with PKCE, state and nonce. Build and verify callback/logout with a fake IdP first. Configure the approved IdP once Q-05 is resolved. Move the password login, Users tool, their Server Actions and password-user seed to `dev/legacy/`. Build the product from a separate entry that excludes those modules. Bind the independent admin identity before any product admin page or handler read.

- **Files** — `src/app/api/admin/auth/`, `src/app/(admin)/admin/layout.tsx`, `src/proxy.ts`, `dev/legacy/`, `e2e/auth.spec.ts`, `e2e/product-admin.spec.ts`, `.github/workflows/ci.yml`.
- **Dependencies** — T-005, T-008. **Size** — M. **Risks** — K-06.
- **Trace** — R-03, R-08, R-11, R-12, DES-10.
- **Local acceptance** — The fake IdP completes the callback. Bad state, replay, guest cookie, legacy cookie and removed role all fail authorization on the product admin surface. A clean product build has no legacy routes, action registrations or password seed. A separate local build retains the reference flow.
- **Live acceptance** — An approved admin completes MFA with the exact staging callback, and deployed images deny guest or legacy credentials and revoked roles.
- **Tests** — Fake IdP integration and clean product artifact checks for route/action absence and legacy-only files. Exercise `/login` and `/admin/users` with and without a legacy cookie and assert `404` without a redirect. Verify product `/admin` follows OIDC. Run real callback, MFA and revocation smoke in Darkube.

#### T-012 — Gate Foundation on CI and Darkube staging smoke

Add PostgreSQL integration and split Playwright guest/admin/local projects. Build and smoke both targets with a test-only job off the product surface. Stage same-commit images after controlled migration and record prerequisites separately from fixture results.

- **Files** — `.github/workflows/ci.yml`, `vitest.integration.config.mts`, `e2e/playwright.config.ts`, `docs/runbooks/staging-evidence.md`.
- **Dependencies** — T-003, T-006, T-010, T-011, T-013. **Size** — M. **Risks** — K-03, K-06.
- **Trace** — R-01, R-43, R-44, R-45, R-50, R-51.
- **CI acceptance** — CI runs lint/unit/build/integration/e2e/image smoke. The product image passes T-013's artifact and HTTP checks, and the separate local project passes the legacy Users regression. This unblocks local Discovery work.
- **Live acceptance** — Two staging processes, private DB, HTTPS, static assets, restart persistence and admin isolation are demonstrated. This signs off M0 and is required before T-405.
- **Tests** — CI clean/upgrade/migration smoke and Darkube manual stage validation.

### Phase 1 — Discovery

#### T-101 — Add city, availability and source registry data

Extend the minimal city model from T-006 with category switches, approved official boundaries and centers, permitted trip periphery links, approved source config with secret references and city catalog version. Introduce explicit dev-only sample fixtures and keep preexisting guest home IDs valid.

- **Files** — `prisma/schema.prisma`, `prisma/migrations/`, `src/services/catalog/cities.ts`, `src/services/ingestion/sources.ts`, `prisma/seed.ts`.
- **Dependencies** — T-006, T-012. **Size** — M. **Risks** — K-04.
- **Trace** — R-04, R-13, R-14, R-19, AC-20.
- **Acceptance** — Tehran home and discovery/trip switches have independent semantics. No fixture sources or items appear in staging/production seed paths.
- **Tests** — Real DB migration, boundary data and fixture isolation checks.

#### T-102 — Model item provenance, occurrences, and versioned price/hours

Add normalized item, source link, occurrence, hours/holiday and price quote models, uniqueness and indexes. Store original amount/unit/basis, integer IRR, provenance and field-specific freshness. Prepare canonical Persian index text.

- **Files** — `prisma/schema.prisma`, `prisma/migrations/`, `src/lib/validations/catalog.ts`, `src/services/catalog/normalize.ts`.
- **Dependencies** — T-101. **Size** — M. **Risks** — K-04, K-07.
- **Trace** — R-13, R-14, R-15, R-16, AC-24.
- **Acceptance** — Separate showtimes survive, quotes preserve scales and updates keep historical prices/status. Invalid/untraceable records cannot enter the active catalog.
- **Tests** — Vitest normalization/quote tests and DB constraint/index integration.

#### T-103 — Build the approved-source adapter and network safety layer

Implement and test the validated adapter contract and shared fetch controls with fixtures. Map the approved Tehran static attraction feed or API after Q-02. Limit methods, DNS/addresses, redirects, bytes, timeout, retry/backoff/circuit and rate according to provider. Store provenance and allowed image metadata.

- **Files** — `src/services/ingestion/adapter.ts`, `src/services/ingestion/fetch.ts`, `src/services/ingestion/tehran-source.ts`.
- **Dependencies** — T-003, T-101. **Size** — M. **Risks** — K-04.
- **Trace** — R-16, R-17, R-19, R-50, AC-25.
- **Local acceptance** — Fixtures exercise explicit failed, partial and successful batches in the adapter contract.
- **Live acceptance** — The approved adapter returns validated data, with documented display, cache and storage rights.
- **Tests** — Vitest recorded safe/partial/error responses, allowlist and network policy tests. Authorized source staging sample.

#### T-104 — Publish complete or partial catalog batches safely

Upsert by source ID and deduplicate by normalized name/venue/time across sources, preserve independent occurrences and prefer fresh official provenance. Keep prior data for omissions in partial batches and advance version only on effective publication.

- **Files** — `src/services/ingestion/publish.ts`, `src/services/catalog/freshness.ts`, `prisma/schema.prisma`, `prisma/migrations/`.
- **Dependencies** — T-102, T-103. **Size** — M. **Risks** — K-04, K-07.
- **Trace** — R-14, R-15, R-16, R-18, AC-35.
- **Acceptance** — Reruns do not duplicate. Partial failure does not refresh stale evidence or remove missing records. Cancellation/past occurrence leaves the active catalog and affects reads.
- **Tests** — Real DB repeat/replay/partial feed, conflict, staleness and atomic version publication tests.

#### T-105 — Schedule ingest with a single durable slot per source

Use UTC ticks and atomic due time, ingestion-run and queue insertion. Handle missed windows without a catch-up flood. Limit different job types independently. Report last success, failure and counts.

- **Files** — `src/worker/ingestion.ts`, `src/worker/scheduler.ts`, `src/services/ingestion/schedule.ts`, `prisma/schema.prisma`, `prisma/migrations/`.
- **Dependencies** — T-002, T-012, T-104. **Size** — M. **Risks** — K-02, K-04.
- **Trace** — R-05, R-17, R-18, R-47, AC-33, AC-35.
- **Local acceptance** — Two workers and restart produce one run per source slot. Failed ingest leaves healthy catalog content readable.
- **Live acceptance** — The approved source refreshes unattended on the staging schedule.
- **Tests** — Real DB multi-worker/restart and staging live automated refresh.

#### T-106 — Implement public list/search and version-aware cache

Query active city/category, local date, free/price and normalized query. Use bounded cursor and stable tie-breaks, mask stale statuses and cache only versioned public results keyed by city and normalized inputs. Exclude precise-location responses.

- **Files** — `src/app/api/cities/route.ts`, `src/app/api/items/route.ts`, `src/services/catalog/search.ts`, `src/services/catalog/cache.ts`.
- **Dependencies** — T-102, T-104. **Size** — M. **Risks** — K-07.
- **Trace** — R-07, R-13, R-14, R-15, R-16, R-20, R-48, AC-20, AC-32, DES-02.
- **Acceptance** — Identical queries page without gaps or duplicates. Unknown price is distinct from free. Disable or cancel invalidates a hit within the chosen TTL/version rules.
- **Tests** — API schema/cursor/TTL/cache-key integration incl. Persian variants and two cities.

#### T-107 — Implement public item details and eligible planner handoff

Expose dates, price units/basis, verified suitability, schedule, source and verification date. Attach safe source action and item prefill. Differentiate stale details from active listings and explain disabled add for past or cancelled occurrence. The save action is wired in T-302.

- **Files** — `src/app/api/items/[id]/route.ts`, `src/services/catalog/details.ts`, `src/app/(site)/items/[id]/page.tsx`, `src/components/catalog/ItemDetails.tsx`.
- **Dependencies** — T-102, T-104. **Size** — S. **Risks** — K-07.
- **Trace** — R-15, R-16, R-20, R-21, AC-31, AC-32, DES-03.
- **Acceptance** — Current sources with price and no stock fact show price alone. Disallowed add sends no prefill. Information is traceable.
- **Tests** — Playwright item details, optional status and handoff, integration for source status changes.

#### T-108 — Implement the Persian public shell and visual tokens

Use design token values for typography, radii, surfaces, focus and spacing. Source root language through profile. Add desktop five-destination header and mobile bottom bar with aria-current, skip link and safe-area clearance. Preserve local font and explicit reduced-motion behavior.

- **Files** — `src/app/globals.css`, `src/app/layout.tsx`, `src/app/(site)/layout.tsx`, `src/lib/locale.ts`, `src/lib/navigation.ts`, `src/components/layout/SiteNavigation.tsx`, `src/messages/fa.ts`, `docs/rtl-fa-checklist.md`.
- **Dependencies** — T-005, T-012. **Size** — M. **Risks** — K-08.
- **Trace** — R-03, R-07, R-08, R-21, R-40, R-41, R-42, AC-18, DES-01, DES-11.
- **Acceptance** — Root lang is fa-IR with RTL. no English fallback, unsafe overlap or horizontal overflow with representative text at 320px. Desktop header and mobile navigation share active route rules.
- **Tests** — Playwright mobile/desktop nav and computed typography, focus order and reduced motion.

#### T-109 — Implement three-mode theme without flash

Apply the browser's saved `light` or `dark` choice before first paint, even if the OS differs. Follow the OS for `system` or when no choice is stored. Persist only theme locally and expose a seam for session sync in T-303. Keep initialization compatible with release Content Security Policy.

- **Files** — `src/app/layout.tsx`, `src/lib/theme.ts`, `src/components/layout/ThemeToggle.tsx`, `src/messages/fa.ts`.
- **Dependencies** — T-108. **Size** — S. **Risks** — K-08.
- **Trace** — R-41, R-42, AC-17, DES-01, DES-09, DES-11.
- **Acceptance** — First and repeat loads have correct theme with no visible flash. Manual mode survives reload. System mode tracks media changes.
- **Tests** — Playwright first paint with saved dark on light OS and saved light on dark OS. Verify system mode reacts to OS changes and session sync preserves the first-paint choice.

#### T-110 — Build the public discovery home

Move root into the site group and SSR initial today/weekend/free/category lists with approved event gates. Add saved discovery city, explicit optional location, licensed-card placeholder with lazy images, link to explore and loading/error/empty states.

- **Files** — `src/app/page.tsx`, `src/app/(site)/page.tsx`, `src/components/catalog/Discovery.tsx`, `src/components/catalog/ItemCard.tsx`, `public/images/`, `src/messages/fa.ts`.
- **Dependencies** — T-106, T-107, T-108, T-109. **Size** — M. **Risks** — K-04, K-08.
- **Trace** — R-07, R-13, R-15, R-20, R-21, R-22, R-40, R-42, R-48, AC-01, AC-02, AC-19, AC-20, DES-01.
- **Acceptance** — Fresh guest can browse and open a city-populated planner link without location access. Denied location keeps manual selection usable. Empty production has no mock cards.
- **Tests** — Playwright no-account/denial, disabled city/events, empty/stale/placeholder and planner CTA.

#### T-111 — Build audited admin data controls

Show source refresh/run errors and city/category state. Support audited enable/disable operations on sources, cities, categories and items with validation, actor and target. Invalidate affected public versions atomically.

- **Files** — `src/app/(admin)/admin/page.tsx`, `src/app/api/admin/catalog/`, `src/services/admin/catalog.ts`, `src/messages/fa.ts`.
- **Dependencies** — T-013, T-104, T-105. **Size** — M. **Risks** — K-06, K-07.
- **Trace** — R-11, R-12, R-13, R-16, R-18, DES-10.
- **Acceptance** — A valid OIDC admin can disable a bad item and public queries stop treating it as active. Mutation and audit commit together. Non-admins cannot read or change controls.
- **Tests** — Real DB auth/audit/invalidations and Playwright admin smoke.

#### T-112 — Deliver searchable explore with bounded filters and sorting

SSR the first page from the service and hydrate browser filter islands. Support title/location/category q, city/category/local-date/price/free filters, relevant/timed/known price or optional distance sorts, stable cursor, and clear filter/empty/stale states.

- **Files** — `src/app/(site)/explore/page.tsx`, `src/components/catalog/ExploreFilters.tsx`, `src/components/catalog/CatalogList.tsx`, `src/messages/fa.ts`.
- **Dependencies** — T-106, T-107, T-108, T-109. **Size** — M. **Risks** — K-07, K-08.
- **Trace** — R-07, R-13, R-15, R-20, R-21, R-40, R-42, R-48, AC-32, DES-02.
- **Acceptance** — Filter, reset, navigate to detail and page through stable results with no duplicate cards. Unknown price and unavailable distance are distinguished and fresh flags respected.
- **Tests** — Playwright filters/cursor at mobile width and controlled catalog freshness/status variants.

### Phase 2 — Planner

#### T-201 — Normalize planner inputs and destination-local dates

Define all six intent IDs, companion/party and age inputs, free text and preference schema, destination and travel-mode checks, Jalali date/time conversion and day-window validation. Use explicit offset and destination calendar, fixed clock and half-open intervals.

- **Files** — `src/lib/validations/planner.ts`, `src/services/planner/constraints.ts`, `src/services/planner/local-time.ts`, `src/lib/format.ts`.
- **Dependencies** — T-101, T-108. **Size** — M. **Risks** — K-07.
- **Trace** — R-22, R-25, R-26, R-27, AC-23, AC-26, AC-36.
- **Acceptance** — Past or inactive requests fail with field errors; Tehran overnight works. Trips crossing three occupied local dates fail. Single-person and child constraints are enforced.
- **Tests** — Vitest boundary cases incl. Exact midnight, locale parsing and ISO offset.

#### T-202 — Compute exact group costs and API money values

Implement the IRR and `_toman` boundaries in TECH §4 and the budget rules in PRD §8.3. Apply the 0% Tehran pilot reserve and keep request-wide manual costs for partial trips. Round per-person bounds for display only.

- **Files** — `src/services/pricing/group-cost.ts`, `src/services/pricing/money.ts`, `src/lib/format.ts`.
- **Dependencies** — T-102, T-201. **Size** — M. **Risks** — K-07.
- **Trace** — R-15, R-27, R-28, R-29, AC-03, AC-04, AC-05, AC-24, AC-26, AC-28, AC-30.
- **Acceptance** — Budget zero does not admit unknown admission. Upper bound plus applicable reserve governs validity. One rial displays as 0.1 toman without unsafe conversion. Manual costs exceeding budget cause field error.
- **Tests** — Vitest coverage of exact conversion and display-only rounding under AC-24. For AC-05, use a 40 IRR group cap with eligible estimates of 11 and 12 IRR, 7 IRR fixed and 10 IRR manual. The 0% case fits exactly. The 10% fixture adds a single 3 IRR reserve and fails the cap. Cover unknown admission, original units, overflow, age pricing and partial costs.

#### T-203 — Retrieve and rank eligible documented candidates

Retrieve city/periphery, hours/exceptions and verified stops. Reject out-of-scope, expired, hidden or incompatible rows, classify unconfirmed critical needs as unknown, and separate unknown admission for optional display. Apply explicit item preference softly and bound candidates deterministically.

- **Files** — `src/services/planner/candidates.ts`, `src/services/catalog/geography.ts`.
- **Dependencies** — T-104, T-201, T-202. **Size** — M. **Risks** — K-04, K-07.
- **Trace** — R-15, R-16, R-22, R-29, R-30, R-31, AC-04, AC-06, AC-26, AC-31.
- **Acceptance** — Requested item is favored only when eligible. Stale time/price, invalid links, wrong city or critical unknown never enter the candidate set for valid plans.
- **Tests** — Vitest and DB tests with expired hours, cancelled sources, explicit preference and Tehran/periphery edges.

#### T-204 — Implement the route adapter and verified estimate policy

Add provider and fake adapter for mode, distance, duration and evidence. Record provider validity, timeout, circuit, cache rights and safe destination-only external links. Use the documented city center if an endpoint is missing on a trip. Live adapter and permitted estimates are gated by Q-03.

- **Files** — `src/services/routing/adapter.ts`, `src/services/routing/provider.ts`, `src/services/routing/estimates.ts`.
- **Dependencies** — T-003, T-201. **Size** — M. **Risks** — K-05, K-07.
- **Trace** — R-24, R-26, R-31, R-32, AC-07, AC-29.
- **Acceptance** — Both directions are available for a supported peripheral trip. Mode and provenance survive. Unsupported mode or ungrounded estimate cannot certify multi-stop routing.
- **Tests** — Vitest provider contract, partial coverage and link safety; Darkube authorized provider probe.

#### T-205 — Validate schedules using real occurrence, route and cost evidence

Build a deterministic scheduling validator for verified opening intervals, fixed occurrences, mode-specific routes/buffers and peripheral return. Enforce per-day windows, capacities and group upper cost after placement. Recompute proposals in the same validator regardless of their producer.

- **Files** — `src/services/planner/schedule.ts`, `src/__tests__/services/planner/schedule.test.ts`.
- **Dependencies** — T-202, T-203, T-204. **Size** — M. **Risks** — K-07, K-09.
- **Trace** — R-29, R-30, R-31, R-32, R-33, AC-05, AC-06, AC-07, AC-09, AC-23, AC-29, AC-30, AC-31.
- **Acceptance** — Overlap, route gap, unverified leg, and above-cap plans are rejected. A valid single or multi-day timeline yields evidenced stops and day coverage.
- **Tests** — Vitest table tests for overnight, overlap, cancellation, budget and route gaps.

#### T-206 — Add request and immutable plan persistence schema

Add plan requests/deadline/idempotency and plan/stop snapshots with composite owner FK, version lineage, unique day/order and indexes. Store short-lived optional accurate location separately from normalized inputs, fingerprint includes effective inputs without raw coordinate disclosure.

- **Files** — `prisma/schema.prisma`, `prisma/migrations/`, `src/services/planner/plan-record.ts`.
- **Dependencies** — T-002, T-006, T-102. **Size** — M. **Risks** — K-02, K-06.
- **Trace** — R-04, R-05, R-34, R-35, AC-22.
- **Acceptance** — Cross-owner children fail constraints. Cost/time/source snapshots and old versions are immutable. Queue payload carries ID/version only.
- **Tests** — Real DB constraints, FK and migration from baseline.

#### T-207 — Expose atomic create and owner-only status APIs

Create after validation and quota using shared atomic queue transaction. Persist normalized fingerprint and stable 202 target. Read owner-scoped status and plan summaries with covered dates, reasons and polling hints.

- **Files** — `src/app/api/plan-requests/route.ts`, `src/app/api/plan-requests/[id]/route.ts`, `src/services/planner/requests.ts`.
- **Dependencies** — T-007, T-201, T-202, T-206. **Size** — M. **Risks** — K-02, K-06.
- **Trace** — R-05, R-06, R-08, R-10, R-34, R-36, AC-16, AC-21.
- **Acceptance** — Concurrent duplicate returns same ID and one job. Changed payload with reused key gets 409. No 202 before commit. Non-owner 404.
- **Tests** — Two-connection DB race, quota and handler contract tests.

#### T-208 — Implement cancellation and fenced state transitions

Use queued/processing/terminal transitions, current attempt and session ownership guards. Mark in-flight cancel and signal at boundaries, atomically insert plans/stops + terminal state when allowed. Close transient precise-location storage when terminal.

- **Files** — `src/app/api/plan-requests/[id]/cancel/route.ts`, `src/services/planner/states.ts`, `src/services/planner/publish.ts`.
- **Dependencies** — T-206, T-207. **Size** — M. **Risks** — K-02, K-06.
- **Trace** — R-08, R-34, R-35, R-36.
- **Acceptance** — Queued cancel, pending cancel and already-committed result are distinguishable. Cancelled or revoked and old-attempt writes cannot publish results.
- **Tests** — Real DB cancel-vs-publish, attempt reassignment and session revocation races.

#### T-212 — Build planner form for time, location and companions

Use localized form schema, accessible stepper, destination-aware date, arrival/exit, day windows, optional start/location and companion inputs. Lazy bootstrap without sign-in and preserve back navigation. Single city option does not require geolocation.

- **Files** — `src/app/(site)/planner/page.tsx`, `src/components/planner/PlannerForm.tsx`, `src/components/planner/TimeStep.tsx`, `src/components/planner/PartyStep.tsx`, `src/components/ui/date-picker.tsx`, `src/components/ui/stepper.tsx`.
- **Dependencies** — T-109, T-110, T-112, T-201. **Size** — M. **Risks** — K-08.
- **Trace** — R-08, R-21, R-22, R-25, R-26, R-40, R-42, AC-02, AC-18, AC-19, AC-36, DES-04.
- **Acceptance** — All six types render correctly with trip gate. Datepicker and progress controls are operable at 320px by touch and keyboard. Denial leaves manual flow intact.
- **Tests** — Playwright mobile, browser-zone mismatch, nightly crossing and disabled destinations.

#### T-213 — Add budget, preferences and submission/retry UI

Show clean localized budget/party review, default food coverage, conditional manual food/lodging and travel exclusion. Handle stable key for retry of same attempt, fresh key for explicit new/revised effort, duplicate disable and short opt-in tab draft allowlist. Link to status URL and map field errors.

- **Files** — `src/components/planner/BudgetStep.tsx`, `src/components/planner/ReviewStep.tsx`, `src/components/planner/submit.ts`, `src/messages/fa.ts`.
- **Dependencies** — T-202, T-207, T-212. **Size** — M. **Risks** — K-06, K-08.
- **Trace** — R-22, R-27, R-28, R-36, R-40, R-42, AC-03, AC-10, AC-21, AC-28, DES-04.
- **Acceptance** — Review shows correct group ceiling and cost scope. Rapid clicks create one request, and recoverable failure allows retry without retyping the in-memory draft.
- **Tests** — Playwright budget review, duplicate, error/back and private-storage audit.

#### T-219 — Generate stable alternatives and partial/no-result classifications

Implement bounded, stable search over validated destination-local windows, eligible candidates and known route legs. Limit to three diverse options using stop/occurrence sequence, explain fewer/no-fit, and derive per-plan and request outcome from validated covered dates.

- **Files** — `src/services/planner/fallback.ts`, `src/services/planner/outcomes.ts`.
- **Dependencies** — T-203, T-205. **Size** — M. **Risks** — K-07, K-09.
- **Trace** — R-29, R-30, R-32, R-33, R-37, AC-09, AC-30.
- **Acceptance** — Derive API status only from the validated outcome table in TECH §7. One valid result stays one. All-partial and mixed two-day batches remain distinct. A conclusive no-fit is separate from failure to finish verification.
- **Tests** — Vitest fixture replay, stable diversity, all-partial, mixed, conclusive no-fit and operational failure. Verify that a model failure followed by a valid fallback records the model outcome separately.

#### T-209 — Wire worker generation, retry and reconciliation

Run the rules-first pipeline with bounded execution, catalog revalidation before publication and deadlines across retries. Reconcile stuck states, propagate AbortSignal and keep external calls outside long DB transactions. Initially use fake/model-unavailable route through fallback pending T-211.

- **Files** — `src/worker/generate.ts`, `src/worker/reconcile.ts`, `src/services/planner/generate.ts`, `src/worker/index.ts`.
- **Dependencies** — T-207, T-208, T-219. **Size** — M. **Risks** — K-02, K-07, K-09.
- **Trace** — R-05, R-19, R-33, R-34, R-35, R-37, R-46.
- **Acceptance** — Crash/restart and multiple workers converge on one current terminal result. Expired and revoked work cannot publish. Source outage and absence of compatible data produce distinct reasons.
- **Tests** — Real queue integration under restart, stale attempt, timeouts and source version change.

#### T-210 — Add DeepSeek schema, prompt and privacy boundary

Build the configuration-driven JSON-mode client, versioned prompt, bounded output and allowlisted candidate/request projection using the PRD §§10.3–4 schema. Serialize internal amounts as `*_irr`. Treat free text as untrusted, minimize sensitive input, and keep extracted preferences separate from structured constraints.

- **Files** — `src/services/ai/deepseek.ts`, `src/services/ai/prompt.ts`, `src/lib/validations/ai.ts`.
- **Dependencies** — T-003, T-203, T-219. **Size** — M. **Risks** — K-05, K-06, K-09.
- **Trace** — R-19, R-23, R-31, R-38, R-39, AC-08, AC-25.
- **Acceptance** — Unknown IDs, fabricated price, model `status`, invalid JSON and oversize output fail validation or are neutralized as appropriate. A schema-valid `plans: []` triggers fallback. Projection excludes raw identity, exact location and secrets.
- **Tests** — Vitest request projection, strict schema, malicious-data and model-response fixtures.

#### T-211 — Integrate model budgets, caching and safe failover

Reserve daily cost/tokens/slots atomically, distinguish actual vs reserved spend across attempts, cache private suggestions by owner + constraints/catalog/prompt/preferences without precise-location sharing. Bind 20s-or-remaining call, at most one transient retry, 45s request deadline and fallback reserve. Reprice and reschedule every model result.

- **Files** — `src/services/ai/budget.ts`, `src/services/ai/cache.ts`, `src/services/planner/generate.ts`, `prisma/schema.prisma`, `prisma/migrations/`.
- **Dependencies** — T-007, T-209, T-210. **Size** — M. **Risks** — K-05, K-09.
- **Trace** — R-10, R-23, R-37, R-38, R-39, R-47, R-48, AC-05, AC-08, AC-10.
- **Acceptance** — Timeout, 429, 5xx, invalid answer and spend cap still yield a valid fallback or a clear terminal result. Cache cannot cross owners or survive a material version change.
- **Tests** — DB quota/race and Vitest adapter fault cases. Live staged JSON and cost/latency check per Q-04.

#### T-214 — Build results states, polling and cancellation UX

Guard the initial read, show amount/time/stop count/explanation and partial coverage, allow changed budget/time and other suggestions, show unknown-price separately. Poll from about 2s with Retry-After/backoff, stop for hidden tab/terminal, resume and handle cancels and retained drafts.

- **Files** — `src/app/(site)/plans/results/[requestId]/page.tsx`, `src/components/planner/PlanResults.tsx`, `src/components/planner/usePlanStatus.ts`.
- **Dependencies** — T-208, T-209, T-213. **Size** — M. **Risks** — K-08, K-09.
- **Trace** — R-33, R-34, R-36, R-40, R-42, AC-04, AC-09, AC-10, AC-30, DES-05.
- **Acceptance** — Owner sees correct status or next action, cancel outcome is explicit, browser network failure preserves the form, and hidden tab stops polling.
- **Tests** — Playwright delayed/partial/no-result/failed/cancel race and background timer scenarios.

#### T-215 — Implement owner snapshots and live validity overlays

Load immutable snapshot by owner and compare to current source status, prices and freshness. Preserve stored timing/amounts, return warning reasons and safe source/route links.

- **Files** — `src/services/planner/details.ts`, `src/app/api/plans/[id]/route.ts`.
- **Dependencies** — T-104, T-208, T-209. **Size** — M. **Risks** — K-06, K-07.
- **Trace** — R-08, R-15, R-35, R-52, AC-15, AC-16.
- **Acceptance** — Changed price, stale evidence and cancelled occurrence show separate indications. Previous plan remains readable as saved and non-owners get 404.
- **Tests** — DB/API version, cancellation, price and ownership integration.

#### T-216 — Render timeline and category cost breakdown

Render each day, ordered stops, route timing and source check date. Show the exact group range and the per-person display estimate from TECH §4, plus covered categories, manual costs, reserve and remaining budget. Provide route action only for a valid destination and make warnings and focus order accessible.

- **Files** — `src/app/(site)/plans/[id]/page.tsx`, `src/components/planner/PlanTimeline.tsx`, `src/components/planner/PriceSummary.tsx`, `src/messages/fa.ts`.
- **Dependencies** — T-204, T-214, T-215. **Size** — M. **Risks** — K-07, K-08.
- **Trace** — R-21, R-28, R-33, R-40, R-42, R-52, AC-15, AC-28, AC-30, DES-06, DES-11.
- **Acceptance** — No horizontal overflow at 320px. Partial day dates, cost scope and stale facts are visually explicit and screen-reader-readable.
- **Tests** — Playwright timeline, map/source links, stale overlay and partial pricing.

#### T-217 — Implement versioned revise and constrained stop replacement

Accept validated changes to time/budget, refresh or one locked-position replacement. Carry references, use revise idempotency operation and enqueue through same lifecycle. Recompute full schedule, cost and route, keep old snapshot and save association.

- **Files** — `src/app/api/plans/[id]/revise/route.ts`, `src/services/planner/revise.ts`, `src/lib/validations/revise.ts`.
- **Dependencies** — T-205, T-207, T-215. **Size** — M. **Risks** — K-02, K-07.
- **Trace** — R-30, R-34, R-35, R-52, AC-15, AC-22.
- **Acceptance** — Safe replacement creates new child version. Impossible replacement cannot mutate or mark the original as updated. Duplicate revise resolves same job.
- **Tests** — Integration revision, stale input, unavailable replacement and old plan integrity.

#### T-218 — Wire change, refresh and replacement actions to planner surfaces

Connect revised request actions and clear Persian copy for permitted changes and missing options. Keep old saved plan details reachable while following result link for the new version.

- **Files** — `src/components/planner/PlanResults.tsx`, `src/components/planner/PlanActions.tsx`, `src/app/(site)/plans/[id]/page.tsx`, `src/messages/fa.ts`.
- **Dependencies** — T-214, T-216, T-217. **Size** — S. **Risks** — K-08.
- **Trace** — R-21, R-30, R-35, R-40, R-52, AC-15, AC-22, AC-31, DES-05, DES-06.
- **Acceptance** — Can alter budget/time, request more results, refresh details and replace when feasible with retained old snapshot. Rejected changes preserve context.
- **Tests** — Playwright edit and valid/invalid replacement incl. Previous snapshot.

### Phase 3 — Retention

#### T-301 — Persist reversible feedback and per-feature preferences

Add separate reaction and visibility channels, idempotent interaction state, fixed reason enum and atomic delta reversal/update. Verify product targets and owner for plans. Add compact accessible FeedbackControl and mount it on the owner plan detail independently of save and selection.

- **Files** — `prisma/schema.prisma`, `prisma/migrations/`, `src/services/personalization/feedback.ts`, `src/app/api/feedback/[type]/[id]/route.ts`, `src/components/feedback/FeedbackControl.tsx`, `src/app/(site)/plans/[id]/page.tsx`.
- **Dependencies** — T-006, T-206, T-218. **Size** — M. **Risks** — K-06, K-10.
- **Trace** — R-08, R-53, R-54, AC-11, AC-16, DES-06.
- **Acceptance** — Like→dislike→remove exactly reverses previous contributions. Hide/unhide is independent and only affects the item. a reason updates only its targeted feature.
- **Tests** — Real DB duplicate/concurrent toggles, proof of isolation and Playwright reversible feedback.

#### T-302 — Save places and plans independently and show the private lists

Upsert validated, owner-scoped saves and list newest first in plan/place sections. Wire item and plan save controls independently of feedback and selection.

- **Files** — `prisma/schema.prisma`, `prisma/migrations/`, `src/app/api/saved/`, `src/services/session/saved.ts`, `src/app/(site)/saved/page.tsx`, `src/components/catalog/ItemDetails.tsx`, `src/components/planner/PlanActions.tsx`.
- **Dependencies** — T-215, T-301. **Size** — M. **Risks** — K-06, K-10.
- **Trace** — R-08, R-21, R-52, R-53, R-54, R-55, AC-16, AC-22, AC-34, DES-03, DES-06, DES-08.
- **Acceptance** — A plan can be saved and reopened without selection. Repeat sends do not duplicate. Another session cannot see or delete private saves.
- **Tests** — DB integrity and ownership plus Playwright save-without-selection, duplicate and delete.

#### T-303 — Expose guest settings and coherent preference reset

Add optional interests, default transport, personalization switch and theme synchronization as defined in PRD §6.6 and TECH §8. Keep the saved local choice in control through hydration. Apply the reset atomically and invalidate derived results by version.

- **Files** — `src/app/api/session/settings/route.ts`, `src/app/api/session/reset-preferences/route.ts`, `src/services/session/settings.ts`, `src/app/(site)/settings/page.tsx`, `src/components/settings/`.
- **Dependencies** — T-109, T-301. **Size** — M. **Risks** — K-06, K-10.
- **Trace** — R-08, R-09, R-41, R-53, R-54, R-56, AC-12, AC-17, AC-27, DES-09.
- **Acceptance** — Reset clears historical learning, reactions and hides while keeping explicit settings, saves, plans and plan selection. Ranking ignores earlier adaptive signals even when the saved or selected item remains. Opt-out uses generic ranking and keeps hard request constraints.
- **Tests** — Integration verifies reset, preserved choices, stale cursor/derived-data invalidation and no regeneration of old weights. Playwright verifies theme synchronization, toggles and optional interests.

#### T-304 — Implement privacy deletion and cancellation fence

Transactionally revoke credential and flag jobs before cleanup. Persist minimum deletion marker through approved restore seam. Clear cookie plus tab draft, memory/query caches and stale pages. Make delete repeatable and clean orphaned temporary location. Final retention waits on Q-06.

- **Files** — `src/app/api/session/route.ts`, `src/services/session/delete.ts`, `src/components/settings/DeleteSession.tsx`, `prisma/schema.prisma`, `prisma/migrations/`.
- **Dependencies** — T-208, T-302, T-303. **Size** — M. **Risks** — K-06, K-11.
- **Trace** — R-04, R-08, R-19, R-56, R-57, AC-27, DES-09.
- **Acceptance** — Immediately denies replay, does not recreate a guest on old cached UI, and race cannot publish after revoke. Private browser state is cleared on deletion.
- **Tests** — Two-context E2E and real DB delete-vs-result and retry tests.

#### T-305 — Rank the Tehran feed and persist daily recommendations

Apply official home-city boundary before ranking and use the capped, decayed, deduplicated weights in PRD §9. Reweight missing features and expire versioned daily rows. Page the feed using TECH §5, with a default of 20 and maximum of 50. Exclude daily items across all feed pages. Integrate the same preference read into planner soft ranking.

- **Files** — `prisma/schema.prisma`, `prisma/migrations/`, `src/services/personalization/rank.ts`, `src/services/recommendations/daily.ts`, `src/services/recommendations/feed.ts`, `src/app/api/recommendations/`.
- **Dependencies** — T-101, T-104, T-301, T-303. **Size** — M. **Risks** — K-07, K-10.
- **Trace** — R-13, R-16, R-53, R-54, R-58, AC-12, AC-13, AC-14, DES-07.
- **Acceptance** — Discovering or planning elsewhere cannot change feed geography. Public ranking when off ignores learning, repeated daily reads remain valid and no response duplicates daily/feed items.
- **Tests** — Vitest clock/rank/weights. DB tests cover Tehran boundaries, local-day rollover, default and maximum page size, invalid or cross-session cursor, stale versions, and no duplicates across pages or against daily picks.

#### T-306 — Build the For You page and shared interaction controls

Render daily and feed, explain only actual signals, wire reversible feedback, hide, save, source and eligible form handoff. Revalidate on next request/refresh. Include generic, empty and stale states in place.

- **Files** — `src/app/(site)/for-you/page.tsx`, `src/components/recommendations/`, `src/messages/fa.ts`.
- **Dependencies** — T-110, T-302, T-305. **Size** — S. **Risks** — K-08, K-10.
- **Trace** — R-21, R-22, R-40, R-42, R-53, R-58, AC-13, AC-14, AC-31, DES-07.
- **Acceptance** — Feedback settles predictably and does not change location. Unsupported reasons are never manufactured. Empty data has Persian state and no placeholder recommendations.
- **Tests** — Playwright fresh guest, cross-city after browse, hidden items, empty and preference disabled.

#### T-307 — Implement data cleanup, expiry and restore-deletion evidence

Schedule and retry bounded cleanup for abandoned or revoked sessions, location, raw analytics and logs (proposed guest 30-day idle / 90-day max, 30 days technical logs and up to 180 days raw events). Specify separate recovery of minimal deletion markers, dedupe and replay them before reopening recovered DB, and remove markers when corresponding backups expire.

- **Files** — `src/worker/cleanup.ts`, `src/services/session/retention.ts`, `src/worker/scheduler.ts`, `docs/runbooks/privacy-restore.md`.
- **Dependencies** — T-105, T-304. **Size** — M. **Risks** — K-11.
- **Trace** — R-04, R-05, R-19, R-46, R-57, AC-27.
- **Acceptance** — Repeated cleanup is safe, rows expire per policy, and isolated restore rehearsal does not resurrect access or reprocess deleted/terminal jobs.
- **Tests** — Clocked integration and synthetic backup/replay drill.

#### T-310 — Implement optional plan selection as a separate signal

Persist owned desired selection state separately from save and snapshot validity. Apply exactly one preference event per transition and invert on deselect, without asserting booking or attendance.

- **Files** — `prisma/schema.prisma`, `prisma/migrations/`, `src/app/api/plans/[id]/select/route.ts`, `src/services/planner/selections.ts`, `src/components/planner/PlanActions.tsx`.
- **Dependencies** — T-215, T-301. **Size** — S. **Risks** — K-06, K-10.
- **Trace** — R-08, R-52, R-53, R-54, R-55, AC-34, DES-06.
- **Acceptance** — Repeated selected=true causes one signal. Deselect reverses it. Snapshot and saved state stay independent. Non-owner is denied.
- **Tests** — PostgreSQL desired-state and owner tests and Playwright save/selection interaction.

#### T-308 — Record privacy-minimal product analytics

Emit events from the authoritative UI/server transitions in PRD §16 and implement the guest-only browser event contract from TECH §5. Verify the in-memory buffer flush after a genuine guest operation and count durable mutation outcomes on the server.

- **Files** — `src/services/analytics/events.ts`, `src/services/analytics/metrics.ts`, `src/app/api/session/events/route.ts`, `src/app/(site)/`, `prisma/schema.prisma`, `prisma/migrations/`.
- **Dependencies** — T-211, T-302, T-306, T-310. **Size** — M. **Risks** — K-10, K-11.
- **Trace** — R-19, R-47, R-57, R-59.
- **Acceptance** — Weekly valid-plan views count distinct guest identifiers and selection remains separate; AI/fallback and full/partial are visible without revealing inputs.
- **Tests** — Validate event schemas, origin, guest ownership, idempotency and conflicting replay. Browser tests verify that anonymous viewing creates no session, expired buffer entries drop and valid buffered entries flush after a real guest action.

#### T-309 — Verify cross-domain privacy and UX flows

Automate guest zero-signup flow across active routes and new contexts. Assert owner GET and mutation boundaries, selection-independent save, Tehran invariance, session reset/delete and no private response sharing.

- **Files** — `e2e/guest-ownership.spec.ts`, `e2e/retention.spec.ts`, `tests/integration/retention.test.ts`.
- **Dependencies** — T-303, T-304, T-306, T-307, T-308, T-310. **Size** — M. **Risks** — K-06, K-11.
- **Trace** — R-08, R-22, R-42, R-51, R-55, R-56, R-57, R-58, R-59, AC-16, AC-27, AC-34, DES-08.
- **Acceptance** — Two browsers cannot cross-access. Deleted session loses plans and saved data even after refresh. Test coverage includes one retained save on the original browser before deletion.
- **Tests** — PostgreSQL and Playwright on real web + worker with isolated fake adapters.

### Phase 4 — Release

#### T-401 — Harden release headers, privacy and dependency controls

Review owner checks and mutation origins, strict CSP compatible with the boot theme, allowlisted image hosts, log redaction and role privileges. Check runtime lockfile dependencies and produce approved Persian privacy/terms copy. Gate public access on Q-06 decisions.

- **Files** — `next.config.ts`, `src/lib/http.ts`, `src/lib/logger.ts`, `.github/workflows/ci.yml`, `docs/policies/`.
- **Dependencies** — T-111, T-210, T-309. **Size** — M. **Risks** — K-06, K-11.
- **Trace** — R-06, R-08, R-10, R-11, R-19, R-38, R-56, R-57, R-60, AC-25.
- **Acceptance** — Two contexts and disallowed Origin get correct security responses. Policies disclose location/model use and lifecycles. Controlled input never leaks to rendering/logs. No unresolved blocking security issues.
- **Tests** — Local security integration/Playwright plus manual dependency review, key leakage and role assertions.

#### T-402 — Publish safe operational metrics, correlation and alerts

Add correlated web/worker records and structured counters/timings. Capture provider health, queue state, budget/fallback, source freshness and telemetry redaction. Configure existing Darkube dashboards and notify named recipients for readiness, heartbeat, job age, spend and TTL failure.

- **Files** — `src/lib/logger.ts`, `src/services/ops/metrics.ts`, `src/worker/heartbeat.ts`, `docs/runbooks/alerts.md`.
- **Dependencies** — T-105, T-211, T-308. **Size** — M. **Risks** — K-05, K-11.
- **Trace** — R-11, R-18, R-39, R-45, R-46, R-47, R-59.
- **Acceptance** — One request can be traced through result without raw session, coordinate, text or keys. Stage alarm drills reach the documented owner.
- **Tests** — Vitest log allowlist, staged correlation and failed dependency/threshold alarm drills.

#### T-403 — Measure performance and tune pilot capacity

Measure representative cold/warm clients, queue wait and execution, DB saturation and external fault isolation. Tune indices/TTL, pools and concurrency only against evidence. Use existing tooling and record sample sizes, device, model, fixture vs live and blockers.

- **Files** — `tests/performance/`, `src/services/catalog/cache.ts`, `src/services/planner/fallback.ts`, `docs/runbooks/performance.md`.
- **Dependencies** — T-112, T-211, T-309, T-402. **Size** — M. **Risks** — K-05, K-09.
- **Trace** — R-37, R-46, R-48, R-49, R-60.
- **Acceptance** — Report mobile p75 LCP/INP/CLS, cached catalog p95 and regular generation p95 vs targets, hard deadline behavior and stage CPU/RAM. Approve explicit deviations from targets before launch.
- **Tests** — Repeatable load script, browser performance samples and staging replica measurements.

#### T-404 — Audit mobile RTL, accessibility and resilient UX

Verify all P0 screens in two themes and both mobile/desktop with real Persian. Check tab/focus order, reduced motion, screen reader labels and announcements, visual contrast, target sizes, stale/empty/offline variants and responsive timings. Split any UI remediations by component.

- **Files** — `e2e/locale.spec.ts`, `e2e/product-a11y.spec.ts`, `docs/runbooks/accessibility.md`.
- **Dependencies** — T-109, T-218, T-306, T-309. **Size** — M. **Risks** — K-08.
- **Trace** — R-21, R-40, R-41, R-42, R-51, R-60, AC-17, AC-18, DES-11.
- **Acceptance** — 320px layouts and all CTAs pass. Focus remains visible and states use text in addition to color; WCAG 2.2 AA checks and exceptions are documented.
- **Tests** — Playwright resize/keyboard assertions plus manual keyboard, screen reader and contrast review.

#### T-405 — Prove immutable promotion, migration and rollback

Build and retain Linux SHA/digest artifacts. Serialize versioned app/queue migration, stage worker-first then web and replay compatible old jobs. Document gating and controlled production promotion, old assets and rollback/forward-fix procedure.

- **Files** — `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `docs/runbooks/release.md`.
- **Dependencies** — T-012, T-209, T-401, T-402. **Size** — M. **Risks** — K-01, K-02, K-03.
- **Trace** — R-43, R-44, R-45, R-46, R-49, R-50, R-51.
- **Acceptance** — Offline artifact build smoke passes. Staged HTTPS, private services, assets and enqueue/poll/ingest verified. Rollback by recorded digest succeeds without data loss in rehearsal.
- **Tests** — Linux image and staging mixed-release payload/rollback drill.

#### T-406 — Exercise backup/PITR, recovery and deletion replay

Restore into isolated PostgreSQL, apply independently recorded deletions before enabling access, audit job states and prove compatible worker/web recovery. Record timestamp boundaries and gaps vs approved RPO/RTO.

- **Files** — `docs/runbooks/privacy-restore.md`, `docs/runbooks/release.md`.
- **Dependencies** — T-307, T-402, T-405. **Size** — M. **Risks** — K-03, K-11.
- **Trace** — R-49, R-50, R-57, AC-27.
- **Acceptance** — Staging proves no deleted session is usable, no terminal work is republished and catalog plus owned results remain consistent. One-hour RPO/four-hour RTO achieved or explicitly revised under Q-01/Q-06.
- **Tests** — Manual isolated restore evidence with timing and privacy assertions.

#### T-407 — Validate the live Tehran launch gate

Confirm the live Foundation sign-off, the applicable Q-01–Q-08 decisions and approved automated Tehran refresh. Run representative real short and one-day outings across distinct times and budgets under the 0% pilot reserve. Verify source, hours, costs and routes, and record DeepSeek evidence or the explicitly approved rules-only exception under Q-04. Record acceptance evidence and remaining gated scope. Document setup, run, test and scheduler procedures.

- **Files** — `docs/runbooks/pilot.md`, `README.md`, `docs/PRD.md`.
- **Dependencies** — T-105, T-111, T-211, T-218, T-309, T-401, T-403, T-404, T-405, T-406. **Size** — M. **Risks** — K-03, K-04, K-05, K-07.
- **Trace** — R-13, R-16, R-24, R-39, R-47, R-50, R-51, R-60, R-61, AC-33.
- **Acceptance** — At least one valid documented itinerary per supported scenario. Zero known hard-constraint breaches and zero unsourced stops. Required P0 checks, privacy/ops gate and evidence are signed off; Tehran static can launch alone.
- **Tests** — Manual real-data pilot + consolidated AC evidence, staging smoke and next-step tests for no fit.

#### T-408 — Promote the approved Tehran release and verify production

Promote the exact web and worker stage digests with serialized migration, apply Tehran static flags, leave other gates closed and observe startup/queue/freshness metrics against the rollback decision window.

- **Files** — `docs/runbooks/release.md`, `docs/runbooks/pilot.md`.
- **Dependencies** — T-407. **Size** — S. **Risks** — K-03, K-04.
- **Trace** — R-13, R-44, R-45, R-46, R-47, R-49, R-51, R-61, AC-33.
- **Acceptance** — Production verifies HTTPS, app health, asset load, owned enqueue-to-result and ingest. Production counts and flags match approved scope. Evidence includes direct rollback references.
- **Tests** — Production smoke from clean browser and worker observation during change window.

### Phase 5 — Gated activation

#### T-501 — Validate and enable Rasht short trips

For Rasht independently obtain approvals and accurate boundary/periphery evidence, configure approved automatic provider coverage and evaluate one-day and complete two-day trips. Use audited destination flag only after pass.

- **Files** — `src/services/ingestion/rasht-source.ts`, `docs/runbooks/pilot.md`.
- **Dependencies** — T-408. **Size** — M. **Risks** — K-04, K-05, K-07.
- **Trace** — R-13, R-14, R-24, R-26, R-31, R-32, R-33, R-50, R-61, AC-13, AC-29, AC-30, AC-33.
- **Acceptance** — Real data produces at least one valid plan per representative scenario, including full two days, with trusted pricing and round-trip legs. Partial-case fixture remains valid.
- **Tests** — Planned trip fixtures and manual staging live-data activation evidence.

#### T-502 — Validate and enable Shiraz short trips

Repeat provider, licensing, city/periphery, source accuracy and complete trip proof specifically for Shiraz. Reuse shared adapters where actually compatible. Keep switches and evidence independent of Rasht.

- **Files** — `src/services/ingestion/shiraz-source.ts`, `docs/runbooks/pilot.md`.
- **Dependencies** — T-408. **Size** — M. **Risks** — K-04, K-05, K-07.
- **Trace** — R-13, R-14, R-24, R-26, R-31, R-32, R-33, R-50, R-61, AC-13, AC-29, AC-30, AC-33.
- **Acceptance** — Shiraz activates only after its own one-day and two-day cases pass tested constraints and price/route freshness.
- **Tests** — Planned trip fixtures and manual staging live-data activation evidence.

#### T-503 — Validate each dated-event source before category activation

For each city/category pair, validate licensed source, stable independent showtimes, attendance semantics, cancellation propagation and ≤6-hour sensitive refresh or stricter source need. Check city readiness before applying audited event flag. Use one focused PR per operationally distinct adapter.

- **Files** — `src/services/ingestion/events-source.ts`, `docs/runbooks/pilot.md`.
- **Dependencies** — T-408. **Size** — M. **Risks** — K-04, K-07.
- **Trace** — R-13, R-14, R-15, R-16, R-17, R-18, R-50, R-61, AC-32, AC-33, AC-35.
- **Acceptance** — Past or cancelled occurrences are excluded from planning, unknown/old sales status omitted, stale snapshots warn and unaffected cities/categories stay unchanged.
- **Tests** — Real feed in staging, duplicate/partial/price-change/cancel tests, gated event Playwright scenario.

## 3.8 Dependency graph

The critical path below totals 83 relative effort units through T-408 using XS=1, S=2, M=3 and L=5. External gates in §3.3 apply in addition to the task dependencies. Their waiting time is unestimated.

1. T-001 → T-004 → T-005 → T-006 → T-007 → T-008 → T-013 → T-012
2. T-101 → T-102 → T-104
3. T-203 → T-205 → T-219 → T-209 → T-214 → T-216 → T-218
4. T-301 → T-303 → T-305 → T-306 → T-308 → T-309
5. T-401 → T-405 → T-406 → T-407 → T-408

Each segment continues into the next. The authoritative complete graph is the explicit dependencies on the 65 tasks in §3.7. This view shows the major joins, parallel tracks and optional launch work.

```mermaid
flowchart TD
  Baseline["T-001 Linux baseline"] --> Data["T-002 queue proof → T-009–T-011 image and probes"]
  Baseline --> Prerequisites["T-003 prerequisite inventory and fixture inputs"]
  Baseline --> Identity["T-004–T-008, T-013 configuration, guest and OIDC"]
  Prerequisites --> Identity
  Prerequisites --> CI["T-012 CI foundation gate"]
  Data --> CI
  Identity --> CI
  CI --> Stage["T-012 live staging sign-off"]
  Access["Approved platform and admin IdP, Q-01 and Q-05"] --> Stage
  CI --> Catalog["T-101–T-105 catalog and ingestion"]
  CI --> Shell["T-108–T-109 RTL shell and theme"]
  Catalog --> Discover["T-106–T-107, T-110, T-112 public UX"]
  Shell --> Discover
  Catalog --> Admin["T-111 audited admin"]
  Catalog --> Rules["T-201–T-205, T-219 verified rules and fallback"]
  Catalog --> Request["T-206–T-208 owned queue APIs and fencing"]
  Prerequisites --> Rules
  Rules --> Generate["T-209–T-211 worker and bounded model"]
  Request --> Generate
  Discover --> PlannerUI["T-212–T-218 form, results, timeline and revisions"]
  Generate --> PlannerUI
  PlannerUI --> Retention["T-301–T-310 guest retention and tests"]
  Retention --> Hardening["T-401–T-404 security, alerts, load and a11y"]
  Admin --> Hardening
  Hardening --> Ops["T-405–T-406 promotion and recovery rehearsal"]
  Stage --> Ops
  Hardening --> Pilot["T-407 live Tehran gate"]
  Ops --> Pilot
  Live["Live source, route, model or approved fallback, and product policies"] --> Pilot
  Pilot --> Launch["T-408 production Tehran"]
  Launch --> Rasht["T-501 Rasht"]
  Launch --> Shiraz["T-502 Shiraz"]
  Launch --> Events["T-503 dated events per city and category"]
```

After T-001, run T-002/T-003/T-004 in parallel. Once local Foundation and T-012 CI checks pass, data and design/UI tracks can start in parallel with live staging verification. Planner contract/persistence and deterministic rules can advance in parallel where their prerequisites match. Build the view with fixture outcomes while model access is under test. During release, accessibility and performance can overlap operational dry runs. T-501, T-502 and T-503 are independent of one another following T-408.

## 3.9 Testing strategy

Existing Vitest and Playwright cover focused unit and browser tests. Keep `vitest.config.mts` existing coverage thresholds (60% statements/functions and 55% branches) and use named hard-constraint cases to assess thoroughness in new modules. The existing unit setup mocks Prisma. Use an independent Vitest config and clean PostgreSQL for anything testing constraints, concurrency, transaction leakage or rollback. Retain the single-worker Playwright setup initially to avoid shared-fixture races and use separate fresh guest contexts and dedicated admin/legacy projects. (TECH §12; `vitest.config.mts`, `src/__tests__/setup.ts`, `e2e/playwright.config.ts`.)

| Suite   | Layer                                                     | Location of evidence                                                                                    | Coverage                                                                                                                               |
| ------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| U-BASE  | Vitest                                                    | `src/__tests__/format.test.ts`, `src/__tests__/persian.test.ts`, `src/__tests__/lib/` and runtime tests | Locale and IPC boundaries, privacy-safe config, response codes, normalization and deterministic utility behavior.                      |
| U-FIN   | Vitest                                                    | `src/__tests__/services/pricing/`                                                                       | Exact rial/toman, per-person display bounds, 0% pilot and 10% fixture, price basis, manual amounts, partial calculations and overflow. |
| U-PLAN  | Vitest                                                    | `src/__tests__/services/planner/` and `src/__tests__/services/routing/`                                 | Schedules, Jalali and ISO boundaries, travel/return legs, eligibility, server outcome classification and deterministic fallback.       |
| U-AI    | Vitest                                                    | `src/__tests__/services/ai/`                                                                            | Malformed JSON/IDs/price/status, empty proposal sets, privacy projection, abort/retry/saturation and deterministic fallback.           |
| I-CAT   | Vitest with real PostgreSQL                               | tests/integration/catalog.test.ts, tests/integration/ingestion.test.ts                                  | Repeated/partial runs, duplicates, freshness, cancellation, public cursor/TTL and target city/category.                                |
| I-ADMIN | Vitest with real PostgreSQL and fake OIDC issuer          | tests/integration/admin.test.ts                                                                         | Role separation, state/nonce, revoke, audit and admin-controlled invalidation.                                                         |
| I-GUEST | Vitest with real PostgreSQL and browser privacy contracts | `tests/integration/retention.test.ts`, `tests/integration/guest.test.ts`                                | Expiry, distributed limits, two-session ownership, reset, feed cursor bounds, event ingestion and erase/replay behavior.               |
| I-QUEUE | Vitest with real PostgreSQL and actual queue library      | tests/integration/queue-transaction.test.ts, tests/integration/planner.test.ts                          | Atomic enqueue, stable idempotency, job states, quotas, restart, race, cancellation and ownership/snapshot preservation.               |
| E-DISC  | Playwright                                                | e2e/discovery.spec.ts                                                                                   | Public unauthenticated catalog, locale search/filter, no location, source/availability and empty dataset.                              |
| E-PLAN  | Playwright with worker                                    | e2e/planner.spec.ts                                                                                     | Tehran flow, mobile review, no result, partial fixture, retry/cancel/back, revision, valid route/source links.                         |
| E-RET   | Playwright with independent contexts                      | e2e/guest-ownership.spec.ts, e2e/retention.spec.ts                                                      | Other browser denied, save without select, opt-out/reset/delete, non-Tehran discovery vs Tehran feed.                                  |
| E-RTL   | Playwright and design checklist                           | `e2e/locale.spec.ts`, `e2e/product-a11y.spec.ts`                                                        | Locale roots, 320px, compact forms/nav, saved theme opposite to OS at first paint, keyboard and screen-reader access.                  |
| M-A11Y  | Manual accessibility review                               | docs/runbooks/accessibility.md                                                                          | Real assistive tech, focus and tab order, contrast in both themes, reduced motion and hit targets.                                     |
| M-LINUX | Linux CI/Compose smoke                                    | `.github/workflows/ci.yml`, `docs/runbooks/staging-evidence.md`                                         | Install, migrations, ports and roles, assets, probes, job restart, legacy source/route/action exclusion and 404 on the product image.  |
| M-OPS   | Darkube stage/release evidence                            | docs/runbooks/staging-evidence.md, docs/runbooks/release.md, docs/runbooks/privacy-restore.md           | Authorized provider and IdP checks, immutable promotion, TLS/network/health, monitoring, restore and rollback.                         |
| M-PERF  | Performance/load and fault drill                          | tests/performance/, docs/runbooks/performance.md                                                        | Mobile field or representative lab metrics, cache latency, regular generation p95, queue/DB saturation, outage/read isolation.         |
| M-PILOT | Live Tehran sign-off                                      | docs/runbooks/pilot.md                                                                                  | Licensed automated static refresh and budget-varied short/day outings, every fact source validated and screens checked.                |
| M-TRIP  | Gated live destination/category checks                    | docs/runbooks/pilot.md                                                                                  | One-/two-day full coverage per city, event availability/cancellation semantics and automatic refresh.                                  |

**Fixtures and coverage.** Use fixed clock/locale with a browser timezone different from the destination, stable city/item/occurrence IDs, exact bigint quote examples, source provenance and visit-window edge cases. Keep fixtures clearly labeled and behind explicit test/development profiles. Reuse Fishery and mocks for unit setup, and generate independent guest contexts with tested cookies for ownership. Integration uses versioned clean and upgraded PostgreSQL, actual pg-boss and controlled external adapter responses. Test all terminal states, idempotency, stale attempt, deletion vs publish, same input retry vs explicit new attempt, and unauthorized read and write across sessions.

**Non-functional checks.** Measure mobile p75 LCP ≤2.5 seconds, INP ≤200 ms and CLS ≤0.1. Measure cached catalog p95 <800 ms and normal generation p95 <15 seconds separately from the 45-second hard deadline. Record queue wait, route/model breakdown, load shape/device, number of samples and live versus fixture. Use production-like permissions/TLS, raw-data redaction and cross-origin cases. Pair Playwright motion/focus/label/overflow assertions with a WCAG 2.2 AA manual pass, both themes, and preferred 44px targets where practical. The real pilot is a distinct sign-off with zero known hard-constraint violations and zero unsourced stops. (PRD §§14–17, 20. TECH §§11–12.)

## 3.10 Quality, CI/CD, and developer workflow

- **Local checks** — Use `npm ci`, `npm run db:generate`, `npm run lint:all`, `npm run test`, `npm run build` and `npm run test:e2e`, with supported Node and disposable local DB. T-012 adds a PostgreSQL integration command and handles e2e config type-check separately where needed because root `tsconfig.json` excludes `e2e`. Use existing strict TS, ESLint layering, RTL smoke and Prettier. Generate and commit a migration with each schema change. Review migration SQL and use additive changes. (TECH §§2, 9, 12; `package.json`, `AGENTS.md`, `tsconfig.json`.)
- **Branch workflow** — Current CI triggers on pull requests and pushes to `main`. Use short-lived task branches and include the task ID, requirement IDs and test evidence in each PR. Use existing Renovate semantic convention for dependency changes. No commit hook or repository-wide branch enforcement was verified. Aim for roughly 400 changed lines per PR (generated lockfiles and migrations listed separately for review), and split oversized implementation/verification logically before starting. (`.github/workflows/ci.yml`, `renovate.json`.)
- **PR gate** — Linux lockfile install and generation → lint/RTL/type/format → unit coverage → zero-provider build → real PostgreSQL integration (new and upgraded) → product Playwright and two-target image smoke. Integration and image can fan out once baseline build passes. Run the legacy auth regression against its separate local project and require T-013's artifact and HTTP checks on the product image. Upload redacted test artifacts.
- **Release gate** — Merge builds web and worker images tagged by commit and records digests. Migrate staging under a serialized deployment lock, upgrade compatible worker then web, verify. Promote the exact artifacts. Use approved private runner or one-off Darkube command, production approval and audited rollback criteria. Use backward-compatible product/queue schema with expand/contract. Separate production roles and provider-specific tests. (TECH §§9–10.)
- **Task done** — Scoped code, test evidence matching the task and matrix, green existing gates, expected files and docs updated, privacy and RTL checked where relevant, and explicitly named blocked external subparts.
- **Phase done** — All roadmap exit evidence recorded, dependency gates reconciled and deployment/upgrade risks reviewed. Fixture smoke cannot satisfy a real-data or platform gate. Document any later capability kept disabled with its remaining question. (PRD §20; TECH §12.)

## 3.11 Configuration, environments, and secrets

Public config is limited to intentionally publishable build constants. Runtime secrets stay out of build args, client bundles, artifacts, source control, sample data and logs. Values here are illustrative placeholders. T-004 validates roles & required values by name, T-010 excludes local files from build context, and T-401/T-405 exercise injection and migration scope. (TECH §§6, 9–10.)

| Variables                                                                                               | Consumers and purpose                                                                                                                                      | Example placeholders                                                                                  |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `APP_ENV`, `APP_ORIGIN`, `PORT`, `HOSTNAME`                                                             | Runtime environment allowlist, complete origin and bind. Keep Node's `NODE_ENV` for tool mode.                                                             | `development` / `test` / `staging` / `production`, `https://stage.example.invalid`, `3000`, `0.0.0.0` |
| `DATABASE_URL`, `DB_POOL_MAX`, `DATABASE_CA_PEM`                                                        | Separate least-privilege web/worker URLs and per-process pool limits, CA when required, verified DB TLS. Count all pools and migration against zone limit. | `postgresql://ROLE:PASSWORD@db.example.invalid:5432/APP`, `<tuned-pool-size>`, `<injected-CA>`        |
| `MIGRATION_DATABASE_URL`                                                                                | One-shot app/queue schema DDL over private network.                                                                                                        | `postgresql://MIGRATION_ROLE:PASSWORD@db.example.invalid:5432/APP`                                    |
| `ADMIN_OIDC_ISSUER`, `ADMIN_OIDC_CLIENT_ID`, `ADMIN_OIDC_CLIENT_SECRET`, `ADMIN_SESSION_SECRET`         | Web admin issuer/callback/client and separate session crypto, distinct values in staging and production.                                                   | `https://id.example.invalid`, `<client-id>`, `<stored-client-secret>`, `<stored-session-secret>`      |
| `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL`, `DEEPSEEK_API_KEY`, `AI_DAILY_SPEND_LIMIT`                       | Worker model URL/config, gated key and bounded spend in explicitly configured currency/units.                                                              | `https://api.deepseek.com`, `<approved-json-model>`, `<stored-api-key>`, `<daily-cap>`                |
| `ROUTING_PROVIDER`, `ROUTING_API_KEY`                                                                   | Worker adapter type and scoped credential. Store source policy/schedule and secret reference in DB/config, resolve actual key at runtime.                  | `<approved-adapter>`, `<stored-routing-key>`                                                          |
| `RATE_LIMIT_SECRET`, `PLAN_DEADLINE_MS`, `PLAN_CONCURRENCY`, `INGEST_CONCURRENCY`, `LOG_LEVEL`          | Web HMAC key and logged severity. Worker deadline, separate worker capacities and severity.                                                                | `<stored-HMAC-key>`, `45000`, `2`, `1`, `info`                                                        |
| `SESSION_MAX_AGE_DAYS`, `SKIP_AUTH`, `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD`, `PRISMA_LOG_QUERIES` | Existing legacy config only where permitted. Do not mix with guest expiry. Keep secret/password fixtures and query logging out of deployments.             | `7`, `false`, `<local-fixture-user>`, `<local-fixture-password>`, `false`                             |

- **Local** — Compose with private network and explicit sample seed (`seed:dev`), loopback HTTP where supported and compatible PostgreSQL. Controlled adapters by default. Local-only Users reference can remain. Keep `.env.example` and setup/run/test docs. Development-only DB port can be loopback-bound for host tooling.
- **Test** — Disposable PostgreSQL with pinned parity, role evidence, independent seeded contexts and controlled provider/IdP fixtures. Use Linux image smoke and isolated credential values. Keep browser state/test reports out of images and VCS.
- **Staging** — Separate TLS origin, DB, app/worker identities, provider and admin/OIDC credentials, secret namespace, artifact tags and fixture mode where needed. Verify live integrations separately with least scope. Support locked migration and restore rehearsals.
- **Production** — Same validated images as staging with runtime-only managed secrets, source permissions and gated flags. Private DB and worker, TLS at ingress, approved provider/cost/retention. Use access-scoped Darkube and CI secret stores, audit rotations, and restrict release roles to approved pipelines. Q-01/Q-05/Q-06 govern provisioning.
- **Configuration additions** — Validate source and lifecycle TTLs, trusted proxy boundaries, AI limits and retries, and the reserve rate against the approved release policy. The Tehran pilot rate is 0%. Prefer existing typed runtime config and source policy in PostgreSQL before adding new public variables. Release identifier comes from CI metadata and is attached to process logs.

## 3.12 Security and privacy considerations

| Threat / requirement                                                     | Control and verification                                                                                                                                                                                                                       | Tasks                                           |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Session prediction, replay or horizontal access (R-04, R-08, R-55, R-57) | Secure hashed guest credential with owner-scoped lookups/FKs, no-store, expiry/revocation, two-browser test and job publish fence. Use distinct guest/admin cookies and validate at page, handler and service boundaries.                      | T-006, T-206, T-208, T-302, T-304, T-309        |
| Admin privilege or spoofed forwarding/CSRF (R-06, R-10–12)               | OIDC/MFA, issuer/subject allowlist, role recheck, secure callback, auth endpoint limits, validated Origin/CSRF and trusted ingress network hash. Audit admin updates only with verified actor.                                                 | T-005, T-007, T-008, T-013, T-111, T-401        |
| Bad or hostile provider data (R-15–19, R-38)                             | Validate source conventions, scheme and allowlisted redirect targets/IPs with bounded fetch. Parameterize queries, render text safely, isolate AI JSON and reject unsupported output. Deny network paths and source content privilege.         | T-103, T-104, T-210, T-211, T-401               |
| Location or data disclosure (R-19, R-56–59)                              | UI consent for location, short-lived payload deletion or expiry, safe origin, tab allowlist, no persistent private cache. Log/analytics allowlists with indirect identity and no raw text. Publish accurate approved Persian policy and terms. | T-005, T-206, T-304, T-307, T-308, T-401, T-406 |
| Repeated expensive jobs and quota evasion (R-10, R-34, R-39)             | Per-session and trusted-network quotas, idempotency, spend reservations and time/token/candidate caps plus fallback. Verify across replica races.                                                                                              | T-007, T-207–T-211, T-403                       |
| Dependency or deployment compromise (R-43–45, R-49, R-60)                | Review exact runtime versions and hygiene, maintain Renovate, pin images, separate DB roles, private network, restrict CI publishing, rehearse rollback and restore.                                                                           | T-001, T-009, T-010, T-012, T-401, T-405, T-406 |

The product requirements include input validation, XSS/SQL injection prevention, data retention and restore privacy. The verification above is defensive and should run against owned staging/test environments only. Retention and deletion release policy is Q-06, including minimum deletion markers distributed separately enough to replay after PITR. (PRD §15. TECH §§6, 10–12.)

## 3.13 Observability and operations

- **Structured logs and tracing** — Extend Pino with allowlisted fields `release_id`, `request_id`, `job_id` or `ingestion_run_id`, attempt, duration, outcome and safe `error_code`. Carry correlation from HTTP to queue and ingest through persisted identifiers. Record stack/category for operational errors with sanitized attributes. Use Darkube or approved existing collection and dashboards initially. Store safe technical errors for the approved period, default proposal 30 days. T-402/T-401. (TECH §11.)
- **Queue and health** — Separate process/live from DB+schema/ready, worker heartbeat and dependency signals, queued age vs deadline, lease-reclaim/failed/cancel summaries, replica resources and DB pool saturation. Configure thresholds and named owners after staging observations, and exercise an alarm-to-runbook test. T-011/T-209/T-402/T-403. (TECH §§7, 10–11.)
- **Catalog and providers** — Count last successful refresh, age and field TTL violations, valid/expired/discarded/duplicate counts by source, latency, DNS/TLS errors and failure modes. Report model latency, tokens, cost and validation/fallback separately from success and record when a free/paid limit is reached. T-105/T-211/T-402. (PRD §§15–16; TECH §11.)
- **Product** — Track `discover_viewed`, `item_viewed`, `source_link_clicked`, `guest_session_started`, `planner_started`, `planner_step_completed`, `plan_requested`, `plan_generated`, `plan_no_result`, `plan_failed`, `plan_viewed`, `plan_selected`, `plan_saved`, `plan_revised`, `feedback_set`, `feedback_removed` and `daily_recommendation_viewed`. Weekly distinct guest sessions that view a valid plan is the proposed north star. Supplement with time to result, conversion, complete trips, saves, interactions, repeat visits, cost and freshness. T-308/T-407. (PRD §16.)
- **Release and recovery** — Serialize release/migrations, allow older payload versions during worker-first rollout, compare queue age/readiness/job results to rollback thresholds and record exact artifact digests. Test PITR in an isolated environment, apply deletion markers before accepting traffic and reconcile terminal work. Pilot target RPO 1h and RTO 4h pending Q-01/Q-06. T-405/T-406/T-408. (TECH §10.)

## 3.14 Risk register

| ID   | Risk                                                                                                                      | Likelihood | Impact | Mitigation                                                                                                                                                                         | Owner                      | Related tasks                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------ |
| K-01 | Linux base image, Prisma binary or locked tooling mismatch. Compiler may touch production env during build.               | Medium     | High   | Exact ABI and digest, clean build without secrets/DB, separate runtime config and Node-safe bundling.                                                                              | Platform lead              | T-001, T-004, T-009, T-010, T-405                            |
| K-02 | Queue and request commit separately, migrations run with wrong privileges, or stale attempt publishes after cancellation. | High       | High   | Version-specific transaction proof, one checked connection, migration lock/roles, attempt fencing and restart/race tests.                                                          | Backend lead               | T-002, T-009, T-105, T-206–T-209, T-405                      |
| K-03 | Target Darkube zone lacks registry/digest, one-off access, private TLS, reliable drain or PITR.                           | Medium     | High   | Verify control plane and network early, use immutable SHA fallback, stage migration/restore/rollback and record actual windows.                                                    | Platform lead              | T-003, T-010–T-012, T-405–T-408                              |
| K-04 | Tehran lacks permitted reliable static data, or trip/event data cannot satisfy freshness and geography.                   | High       | High   | Prioritize a verified static source, prove rights and automated refreshing, preserve stale provenance, gate each added city/category.                                              | Data lead                  | T-003, T-101–T-105, T-407, T-501–T-503                       |
| K-05 | Route/DeepSeek access, coverage, cost or latency fall outside pilot assumptions.                                          | High       | High   | Run in-zone probes with approved credentials, verify provider data usage rights, cap calls and use deterministic fallback and route evidence. Escalate unsupported live scenarios. | Integrations lead          | T-003, T-204, T-210–T-211, T-402–T-403, T-407                |
| K-06 | Legacy bypass or authorization mixup exposes guest data or grants admin role.                                             | Medium     | High   | Separate issuers/roles/cookies and route groups, remove production bypasses, owner FK/checks, distributed quotas, no-store, multi-context integration.                             | Security lead              | T-005–T-008, T-013, T-206–T-208, T-304, T-309, T-401         |
| K-07 | Stale event, wrong timezone or financial rounding causes invalid output.                                                  | High       | High   | Version all source facts and validate again before commit, exact bigint IRR, boundary/overnight tests and checked route/context.                                                   | Domain lead                | T-102, T-104, T-106, T-201–T-205, T-209, T-215, T-219, T-407 |
| K-08 | Sidebar conventions, CSS selectors, or two-mode theme break 320px or accessibility.                                       | Medium     | Medium | Dedicated site nav, profile CSS and shared form primitives, both themes/keyboard/screen-reader review, real Persian text.                                                          | Frontend lead              | T-108–T-110, T-112, T-212–T-214, T-216, T-404                |
| K-09 | Generation queues or combinatorial search exceed deadline or spend limit.                                                 | High       | High   | Bounded candidate/search and retries, reserved fallback time, caps and tail metrics, tune concurrency/pool after stage evidence.                                                   | Backend lead               | T-205, T-209–T-211, T-219, T-403                             |
| K-10 | Cold start or double-applied signals lead to poor personalization.                                                        | Medium     | Medium | Generic curated ranking, reversible transaction events, dedup/caps and Tehran-before-ranking, baseline engagement without target claims.                                           | Product and backend leads  | T-301–T-303, T-305–T-306, T-308, T-310                       |
| K-11 | Restore resurrects deleted guests or logs overshare private fields.                                                       | Medium     | High   | Revoke synchronously, minimal independent deletion markers, replay before restore traffic, job fence, redaction/TTL audit and drill.                                               | Privacy and platform leads | T-304, T-307–T-309, T-401–T-402, T-406                       |

## 3.15 Traceability matrix

R IDs are the functional, non-functional, scope and infrastructure inventory grouped by independently verifiable behavior. DES IDs trace individual design surfaces and visual constraints. AC IDs carry the concrete acceptance cases in PRD §17. An external proof may block a task or release even where a fixture verifies software behavior. Test references resolve to the suite catalog in §3.9.

### Requirements inventory

| ID   | Source                                                                 | Requirement                                                                                                                                                                                                                                                                                     | Tasks                                                                                                          | Tests                          |
| ---- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| R-01 | TECH §§1–2, 9, 13; PRD §20                                             | Pin Node 24, Next 16 supported patch, React/TS/npm lock, parity on Linux and PostgreSQL 17 when available, ABI-compatible builds and clean install evidence.                                                                                                                                    | T-001, T-003, T-004, T-010, T-012                                                                              | M-LINUX                        |
| R-02 | TECH §§1–2, 7, 9                                                       | Use pg-boss and one DB. preserve Prisma if tested and fall back to a real transaction driver for atomic queue writes. Version app and queue schema.                                                                                                                                             | T-002, T-009                                                                                                   | I-QUEUE, M-LINUX               |
| R-03 | TECH §§1, 3, 5; PRD §§12–13, 20                                        | TypeScript modular monolith, thin App Router Node handlers, shared Zod schemas, framework-free domain, web reads core services, browser islands, independent worker.                                                                                                                            | T-004, T-005, T-013, T-108                                                                                     | U-BASE, M-LINUX                |
| R-04 | PRD §§3, 5.2, 11; TECH §§4, 6                                          | Lazy same-browser guest lifecycle, Tehran home on first visit, separate settings, stable owner IDs, and no end-user login, registration, OTP or sync.                                                                                                                                           | T-006, T-101, T-206, T-304, T-307                                                                              | I-GUEST, E-RET                 |
| R-05 | TECH §§4, 7, 9                                                         | Durable plan.generate, catalog.ingest, maintenance.cleanup with versioned ID payload, separate concurrency and quotas, scheduler UTC, atomic slot/due updates, bounded backoff and restart recovery.                                                                                            | T-002, T-009, T-105, T-206, T-207, T-209, T-307                                                                | I-QUEUE, M-LINUX               |
| R-06 | PRD §§12, 15; TECH §§5–6                                               | HTTP 401/403/404/409/422/429/503 semantics, safe Persian code/message/field_errors/request_id, server correlation X-Request-Id, ISO times, private/no-store and Retry-After.                                                                                                                    | T-005, T-006, T-207, T-401                                                                                     | U-BASE, I-GUEST                |
| R-07 | PRD §§4, 5.1, 6.1; DESIGN §§Screens, Navigation; TECH §§3, 5           | Public SSR discovery/explore/details, no session creation for ordinary browsing, active city search and opt-in location with manual input, accessible nav for five destinations.                                                                                                                | T-005, T-106, T-108, T-110, T-112                                                                              | E-DISC, E-RTL                  |
| R-08 | PRD §§6.6, 11–12, 15; TECH §§4–6                                       | Check identity/ownership on every private page/handler/service operation, block CSRF and cross-session data incl. Feedback, separate credential types, __Host-jibplan_guest production flags and 32-byte minimum.                                                                               | T-005, T-006, T-008, T-013, T-108, T-207, T-208, T-212, T-215, T-301, T-302, T-303, T-304, T-310, T-309, T-401 | I-GUEST, I-ADMIN, E-RET        |
| R-09 | PRD §§5.2, 12; TECH §5                                                 | POST session creates or restores, in-flight browser bootstrap shared per tab, cookie set only as needed and local HTTP mode isolated.                                                                                                                                                           | T-006, T-303                                                                                                   | I-GUEST, E-RET                 |
| R-10 | PRD §§10.2, 15; TECH §§6–7                                             | Distributed DB rate limits for signup-free bootstrap, admin and generation, trusted-proxy network keys, short TTL and validated own-session events. Independent spend controls.                                                                                                                 | T-007, T-207, T-211, T-401                                                                                     | I-GUEST, I-QUEUE               |
| R-11 | PRD §§4, 6.7, 15. TECH §§5–6, 9–10, 13                                 | Independent OIDC and MFA, issuer/subject authorization, per-call role checks and auditable changes. Verify that legacy routes, actions and seed are absent from deployed artifacts.                                                                                                             | T-008, T-013, T-012, T-111, T-401, T-402                                                                       | I-ADMIN, M-LINUX, M-OPS        |
| R-12 | PRD §6.7; DESIGN §Screens; TECH §5                                     | Admin sees sources, freshness, ingest errors and city/category states. Audit and apply source/city/category/item enables or disables. Normal refresh is automatic.                                                                                                                              | T-008, T-013, T-111                                                                                            | I-ADMIN, I-CAT                 |
| R-13 | PRD §§1–4, 7.1, 18; DESIGN §Navigation and launch; TECH §§1, 4, 8, 12  | Tehran static initial launch. Independent Rasht/Shiraz and city/category event gates. Trip entry appears only for active appropriate cities.                                                                                                                                                    | T-101, T-102, T-106, T-110, T-111, T-112, T-305, T-407, T-408, T-501, T-502, T-503                             | E-DISC, M-PILOT, M-TRIP        |
| R-14 | PRD §§7.2, 11; TECH §§4, 8                                             | Normalize item/source/occurrence/hours/holiday/price provenance, official boundary and approved periphery, stable IDs, audit and versioned catalog, indexes and storage constraints.                                                                                                            | T-101, T-102, T-104, T-106, T-501, T-502, T-503                                                                | I-CAT                          |
| R-15 | PRD §§6.1–2, 7.2–3, 8.2; DESIGN §Design behaviors; TECH §§4, 8         | Verified source URL/name/time, location, original price basis/unit and hours. Free only explicit. Unknown admission isn't valid for plans. Status only explicit and fresh. Keep distinct showtimes and sources.                                                                                 | T-102, T-104, T-106, T-107, T-110, T-112, T-202, T-203, T-215, T-503                                           | I-CAT, U-FIN, E-DISC           |
| R-16 | PRD §§7.2–3, 8.2, 18; TECH §§4, 7–8                                    | Field-specific freshness, configurable TTL, fixed-place seven-day baseline, sensitive active event refresh at most six hours or faster. Retire cancelled/past from active inputs. Distinguish stale and error.                                                                                  | T-102, T-103, T-104, T-106, T-107, T-111, T-203, T-305, T-407, T-503                                           | I-CAT, U-PLAN                  |
| R-17 | PRD §7.1–2; TECH §§7–8, 13                                             | Approved API/feed/authorized ingestion independent of AI, isolated adapter, limits/retries and schedule. Verify storage/display/caching rights, cost and coverage. No routine manual entry.                                                                                                     | T-103, T-105, T-503                                                                                            | I-CAT, M-PILOT, M-TRIP         |
| R-18 | PRD §7.2; TECH §§4, 7–8, 11                                            | Idempotent ingest with per-source slot, source ID and normalized cross-source fingerprint. Resolve with official fresh data where possible, flag conflicts, keep previous data on partial/failure, never falsely mark stale data fresh.                                                         | T-104, T-105, T-111, T-402, T-503                                                                              | I-CAT                          |
| R-19 | PRD §§10.2, 15, 20; TECH §§6–9, 11                                     | HTTPS, secrets per role, server validation, injected-data/XSS/SQL protection, restricted source URLs/fetch/redirect/IP, private coordinates with consent and TTL, no raw PII/text/secrets in model/log/analytics or persistent private browser cache.                                           | T-004, T-007, T-101, T-103, T-209, T-210, T-304, T-307, T-308, T-401                                           | I-GUEST, I-CAT, U-AI, M-OPS    |
| R-20 | PRD §§5.1, 6.1, 12; DESIGN §Screens; TECH §§4–5                        | Home sections today/weekend/free/categories/events when active. List images or placeholders, q Persian normalization, city/category/local-date/price/free filters, stable bounded pagination and relevance/time/known cost/distance sorts. Offer filter reset or city change on empty.          | T-106, T-107, T-110, T-112                                                                                     | I-CAT, E-DISC                  |
| R-21 | PRD §§4–6, 14; DESIGN §§Screens, Flows, Design behaviors               | Required routes/actions for discover, explore, item, planner/results/timeline, for-you, saved, settings and admin. Distinct navigation, traceable item/link/preferred action and revisiting saved versions.                                                                                     | T-107, T-108, T-110, T-112, T-212, T-216, T-218, T-302, T-306, T-404                                           | E-DISC, E-PLAN, E-RET, I-ADMIN |
| R-22 | PRD §§2, 5, 6.2; DESIGN §§Flows, Design behaviors                      | Support solo, friends, couple, family, travelers and free outing stories. Prefill active city/preferred item, offer accessible manual flow, retain edits and allow valid soft-priority alternatives.                                                                                            | T-110, T-201, T-203, T-212, T-213, T-306, T-309                                                                | E-DISC, E-PLAN, E-RET          |
| R-23 | PRD §§10.1–5, 19; TECH §§7, 9, 13                                      | Backend-only configurable DeepSeek. Extract only preferences, candidate order/variety and grounded Persian copy. Compact JSON with versioned prompt. Verify model/availability/cost from staging independently.                                                                                 | T-003, T-210, T-211                                                                                            | U-AI, M-OPS                    |
| R-24 | PRD §§7.1, 8.2, 19; TECH §§7, 9, 13                                    | Routing adapter returns provider mode/time/distance/provenance, access and lawful cache/coverage verified from Darkube. Transparent estimated route only with valid evidence.                                                                                                                   | T-003, T-204, T-407, T-501, T-502                                                                              | U-PLAN, M-OPS                  |
| R-25 | PRD §5.3 steps 1–3; DESIGN §Design behaviors                           | Six type presets, valid group sizes including solo/default pair, child counts/age optional and no inferred preference, active destination, optional location and starting area.                                                                                                                 | T-201, T-212                                                                                                   | U-PLAN, E-PLAN                 |
| R-26 | PRD §§5.3, 8.2, 11; TECH §§4, 7                                        | Destination-local Jalali UI/ISO offset API, explicit overnight end, trip arrival/departure/free day windows, optional approximate lodging/radius/mode, up to 2 local dates, and no intercity legs.                                                                                              | T-201, T-204, T-212, T-501, T-502                                                                              | U-PLAN, E-PLAN, M-TRIP         |
| R-27 | PRD §5.3 steps 4–5; TECH §§4–5, 7                                      | Parse nonnegative integer Persian/Latin toman, separator validation, party budget toggle and review total. Capture optional categories/mood/hard needs/text and reject manual over-cap with field messages.                                                                                     | T-201, T-202, T-213                                                                                            | U-FIN, U-PLAN, E-PLAN          |
| R-28 | PRD §§3, 5.3, 8.3–4. TECH §§4, 7                                       | Exact IRR and public `_toman` strings, display-only per-person rounding, age/group pricing, one food method, two-day lodging, transport exclusion and 0% Tehran pilot reserve.                                                                                                                  | T-202, T-213, T-216                                                                                            | U-FIN, E-PLAN                  |
| R-29 | PRD §§8.2–4, 16; TECH §§7, 11                                          | Verify upper group threshold and hard constraints in backend at publication, price/source required, no hidden relaxations or raw AI financial/timing authority. Launch requires zero known violations and unsourced stops.                                                                      | T-202, T-203, T-205, T-219                                                                                     | U-FIN, U-PLAN, M-PILOT         |
| R-30 | PRD §§5.3–4, 8–9; TECH §7                                              | Hard filter geography, windows/holidays and occurrence, status, capacity/age and confirmed needs. Treat lack of evidence as unknown. Prefer appended items, diversify and allow replacements only when valid.                                                                                   | T-203, T-205, T-219, T-217, T-218                                                                              | U-PLAN, E-PLAN                 |
| R-31 | PRD §§7.2, 8.1–2, 10; TECH §§7–8                                       | Recompute proposed times, ordering, source, route, provenance and costs, fresh-check material changes at publish. No overlapping activities or invented facts.                                                                                                                                  | T-203, T-204, T-205, T-210, T-501, T-502                                                                       | I-CAT, U-AI, U-PLAN            |
| R-32 | PRD §§3, 5.3–4, 8.2; TECH §7                                           | Honor selected transport, enough time/buffers and actual route legs. Peripheral outbound and return within daily window. Label defined city-center estimate. Degrade to single stop when appropriate.                                                                                           | T-204, T-205, T-219, T-501, T-502                                                                              | U-PLAN, M-TRIP                 |
| R-33 | PRD §§5.4, 8.4; DESIGN §Design behaviors; TECH §7                      | Up to 3 distinct verified results. Fewer with rationale. Travel partial states show covered/missing local date and costs. Explain no-fit vs infra/source failure and next step, with separate unknown-price cards.                                                                              | T-205, T-219, T-209, T-214, T-216, T-501, T-502                                                                | U-PLAN, E-PLAN                 |
| R-34 | PRD §§5.3–4, 12; TECH §§4–5, 7                                         | Durable 202/status_url, seven states and owner polling. Idempotency scoped to session/operation/key and fingerprint, cancellation outcomes, lease/attempt fence and atomic terminal commit.                                                                                                     | T-206, T-207, T-208, T-209, T-214, T-217                                                                       | I-QUEUE, E-PLAN                |
| R-35 | PRD §§5.4, 6.3, 11–12; TECH §§4–5, 7                                   | Store immutable version/parent, category cost, ordered stops and source snapshots tied to owner. Refresh/revise or simple stop replacement creates a new version while retaining saved prior versions.                                                                                          | T-206, T-208, T-209, T-215, T-217, T-218                                                                       | I-QUEUE, E-PLAN                |
| R-36 | PRD §5.3 step 5; DESIGN §Design behaviors; TECH §§5, 7                 | Lock duplicate submit, allow navigate back/cancel, preserve retry fields, stable key for retry and new key for explicit change. Poll about 2s then backoff, pause when hidden, resume from server and stop at terminal.                                                                         | T-207, T-208, T-213, T-214                                                                                     | I-QUEUE, E-PLAN                |
| R-37 | PRD §§10.2, 10.6, 15; TECH §§5, 7, 11                                  | External timeouts/retries/circuit and fallback within 45s deadline, ≤20s call, ≤1 transient retry, initial 2 plan/1 ingest concurrency, ordinary generation p95 <15s target, browsing/saves remain usable during outages.                                                                       | T-219, T-209, T-211, T-403                                                                                     | I-QUEUE, M-PERF                |
| R-38 | PRD §§10.2–6, 15; TECH §§6–7                                           | DeepSeek JSON response schema up to 3 plans and model statuses, only supplied IDs, no raw HTML or tool execution, bounded untrusted input/output, independent deterministic validator/fallback and no model price.                                                                              | T-210, T-211, T-401                                                                                            | U-AI, I-QUEUE                  |
| R-39 | PRD §§10.2, 10.6, 15; TECH §§7, 9, 11                                  | 10 daily AI generations per guest proposed, atomic caps on tokens/candidates/spend, versioned private cache, record attempts and fallback separately, model availability/cost/latency validated before paid enablement.                                                                         | T-003, T-210, T-211, T-402, T-407                                                                              | I-QUEUE, U-AI, M-OPS           |
| R-40 | PRD §§5, 14, 20; DESIGN §§Flows, Visual rules; TECH §8                 | Persian friendly compact copy and brand tab, locale profile RTL/Jalali and digit/bidi correctness. Mobile-first, tokenized design, local licensed Vazirmatn, price formatting and shared kit.                                                                                                   | T-108, T-110, T-112, T-212, T-213, T-214, T-216, T-218, T-306, T-404                                           | E-RTL, M-A11Y                  |
| R-41 | PRD §§6.6, 14. DESIGN visual rules. TECH §8                            | Saved light/dark overrides OS before paint. System mode tracks OS. Guest sync preserves the applied choice. Follow DESIGN tokens.                                                                                                                                                               | T-108, T-109, T-303, T-404                                                                                     | E-RTL, E-RET                   |
| R-42 | PRD §§14–15, 17; DESIGN §§Visual rules, Design behaviors; TECH §§8, 12 | 320px narrow viewport, safe mobile insets, keyboard/assistive labels and focus, non-color status, reduced motion, WCAG 2.2 AA and 44px preferred target, all loading/empty/error/success and applicable offline/stale states.                                                                   | T-108, T-109, T-110, T-112, T-212, T-213, T-214, T-216, T-306, T-309, T-404                                    | E-RTL, M-A11Y                  |
| R-43 | PRD §20; TECH §§2, 9, 12                                               | Non-root Linux web standalone with CSS/fonts/public assets. Compiled private worker and migrator, exec SIGTERM, runtime secrets, lockfile builds and exclusions; Compose PostgreSQL, one-shot migrate, web/worker, explicit dev-only sample.                                                    | T-004, T-009, T-010, T-012, T-405                                                                              | M-LINUX                        |
| R-44 | TECH §§9–10, 12                                                        | Separate DDL credentials, serialized versioned migration, expand/contract, only compatible payload release, worker-first, exact artifact promotion with immutable SHA/digest, reversible deploy and no normal startup DDL.                                                                      | T-009, T-010, T-012, T-405, T-408                                                                              | M-LINUX, M-OPS                 |
| R-45 | TECH §§5, 10–12                                                        | Public live `200` independent of DB, bounded readiness and equivalent temporary alias. Verify HTTPS, private worker/DB, TLS and assets.                                                                                                                                                         | T-011, T-012, T-402, T-405, T-408                                                                              | M-LINUX, M-OPS                 |
| R-46 | TECH §§7, 10–12                                                        | Worker heartbeat, graceful drain, limited recoverable retry, queue age and lease reconciliation, dependency vs process health, pool/CPU/RAM/right-size after load.                                                                                                                              | T-011, T-209, T-307, T-402, T-403, T-405, T-408                                                                | I-QUEUE, M-OPS, M-PERF         |
| R-47 | PRD §§15–16; TECH §§4, 11                                              | Structured correlated logs and perf/queue/source/provider/infra metrics, error codes, AI latency/tokens/cost and fallback, alert on readiness, TTL, queue age, spend and heartbeat. Avoid raw IDs/private data.                                                                                 | T-105, T-211, T-308, T-402, T-407, T-408                                                                       | M-OPS, M-PERF                  |
| R-48 | PRD §§10.2, 15; TECH §§5, 8, 11                                        | Mobile p75 LCP ≤2.5s, INP ≤200ms, CLS ≤0.1 and cached catalog p95 <800ms targets. Bounded public caching and version keys, image optimization, lazy below fold and stable skeleton, no private shared outputs.                                                                                  | T-106, T-110, T-112, T-211, T-403                                                                              | I-CAT, M-PERF                  |
| R-49 | TECH §§10, 12–13                                                       | Darkube zone/private network/TLS/postgres permission, registry or SHA fallback, initial 1 vCPU/1 GiB per workload, DR PITR and provisional RPO 1h/RTO 4h with restore proof.                                                                                                                    | T-003, T-403, T-405, T-406, T-408                                                                              | M-OPS, M-PERF                  |
| R-50 | PRD §§18–20; TECH §§2, 10, 12–13                                       | External prerequisites from actual zone, source rights and live automation, JSON from DeepSeek, routing, admin login, backup and staging deployment provenance. Fixture smoke remains separate.                                                                                                 | T-003, T-012, T-103, T-405, T-406, T-407, T-501, T-502, T-503                                                  | M-OPS, M-PILOT, M-TRIP         |
| R-51 | PRD §§17, 20; TECH §§10, 12                                            | Layered unit/PostgreSQL integration/Playwright/Linux/real pilot coverage and Foundation through Release exits including clean and upgrade DB and rollback, all P0 ACs and gating of conditional launch cases.                                                                                   | T-012, T-309, T-404, T-405, T-407, T-408                                                                       | M-LINUX, M-OPS, M-PILOT        |
| R-52 | PRD §§5.4, 6.3, 12; DESIGN §Screens and behaviors; TECH §§4–5          | Results cards and day timeline with costs, durations, links and verified source, fresh-versus-snapshot overlays, optional selection, update/edit/replace and independent save or feedback.                                                                                                      | T-215, T-216, T-217, T-218, T-302, T-310                                                                       | I-QUEUE, E-PLAN, E-RET         |
| R-53 | PRD §§6.3–6, 9, 11–12; TECH §§4–5, 8                                   | Idempotent set/remove reaction (mutually exclusive), hide/unhide independently, optional bounded dislike reason, exact previous signal reversal, selected signal distinct from attendance.                                                                                                      | T-301, T-302, T-303, T-305, T-306, T-310                                                                       | I-GUEST, E-RET                 |
| R-54 | PRD §9; TECH §8                                                        | Explainable preference ranking on refresh, opt-out generic constrained outputs, capped normalized evolving weights, missing-signal redistribution, source freshness and discovery mix, no hard-cap change from history.                                                                         | T-301, T-302, T-303, T-305, T-310                                                                              | I-GUEST, E-RET                 |
| R-55 | PRD §§5.4, 6.3, 12; DESIGN §Screens; TECH §§4–5                        | Prevent duplicate place/plan saves, list separately newest first, grant only owner get/add/remove with stable retries, allow choose/unchoose and feedback independently.                                                                                                                        | T-302, T-310, T-309                                                                                            | I-GUEST, E-RET                 |
| R-56 | PRD §§5.2, 6.6, 12, 15. TECH §§5–6, 8                                  | Reset learned signals and derived versions while preserving explicit settings, saves and plan choices. Session deletion immediately blocks former private access and resume.                                                                                                                    | T-303, T-304, T-309, T-401                                                                                     | I-GUEST, E-RET                 |
| R-57 | PRD §§6.6, 11, 15; TECH §§4, 6, 10, 13                                 | Revoke and flag jobs before cleanup, retain recoverable minimum deletion marker until backups expire, replay deletions before enabling restored access, document provisional 30d idle/90d max and 30d logs/180d events.                                                                         | T-304, T-307, T-308, T-309, T-401, T-406                                                                       | I-GUEST, E-RET, M-OPS          |
| R-58 | PRD §§5.5, 6.4–5, 9. DESIGN behaviors. TECH §§4–5, 8                   | Daily up to three and cursor feed in official Tehran only. Feed has default 20 and maximum 50, with versioning, freshness, cross-page deduplication and daily exclusion.                                                                                                                        | T-305, T-306, T-309                                                                                            | I-GUEST, E-RET                 |
| R-59 | PRD §§5.2, 12, 15–16. TECH §§5–6, 11                                   | Use the guest-only browser event API and server-side mutation reporting. Record indirect session identity and allowlisted context. Count distinct guest sessions that view a valid plan.                                                                                                        | T-308, T-309, T-402                                                                                            | I-GUEST, M-OPS                 |
| R-60 | PRD §§14–15, 20; TECH §§6, 11–12                                       | Public release requires privacy policy/terms, security controls/dependency checks, a11y/performance evidence and supported P0 screens/flows (conditional providers documented).                                                                                                                 | T-401, T-403, T-404, T-407                                                                                     | M-A11Y, M-PERF, M-PILOT        |
| R-61 | PRD §§1.2, 3, 18–20; DESIGN §Navigation and launch; TECH §12           | Pilot with real permitted data, different budgets/times and ≥1 valid per representative scenario, Tehran short/day; Rasht/Shiraz each day/full two-day. Dated event source gate. Scope excludes payments, bookings, accounts, social, notifications, intercity planning and later enhancements. | T-407, T-408, T-501, T-502, T-503                                                                              | M-PILOT, M-TRIP                |

### Design surfaces

| ID     | DESIGN section                               | Requirement                                                                                                                                                                                                                        | Tasks                             | Tests         |
| ------ | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------- |
| DES-01 | Screens / Discover and Navigation            | Active city, local sections, search/theme, optional geolocation and planner CTA on public home.                                                                                                                                    | T-108, T-109, T-110               | E-DISC        |
| DES-02 | Screens / Explore                            | Image/placeholder and verified catalog card, q/filters/sorts, open detail.                                                                                                                                                         | T-106, T-112                      | E-DISC        |
| DES-03 | Screens / Item detail, Design behaviors      | Verified address/timing/suitability, source date/link, save and eligible planner preference.                                                                                                                                       | T-107, T-302                      | E-DISC, E-RET |
| DES-04 | Screens / Planner, Flows                     | Mobile-step, trip day, group/price and review controls with visible errors.                                                                                                                                                        | T-212, T-213                      | E-PLAN, E-RTL |
| DES-05 | Screens / Results, Design behaviors          | Compare valid options, state/cancel/retry and modify. Explain partial/missing data.                                                                                                                                                | T-214, T-218                      | E-PLAN        |
| DES-06 | Screens / Itinerary detail, Design behaviors | Timeline, category price, evidence, optional select/save/feedback, maps, updates and simple replacement.                                                                                                                           | T-216, T-218, T-301, T-302, T-310 | E-PLAN, E-RET |
| DES-07 | Screens / For You, Design behaviors          | Tehran-only daily/feed and independently reversible interactions, save, source and planner handoff.                                                                                                                                | T-305, T-306                      | E-RET         |
| DES-08 | Screens / Saved, Flows                       | Separate place/plan lists, newest first, view and remove in same browser.                                                                                                                                                          | T-302, T-309                      | E-RET         |
| DES-09 | Screens / Settings                           | Three themes, optional interests/transport and personalization/history/session controls.                                                                                                                                           | T-109, T-303, T-304               | E-RET, E-RTL  |
| DES-10 | Screens / Data admin                         | Independent admin access and data freshness/error/source/city/category/item controls.                                                                                                                                              | T-013, T-111                      | I-ADMIN       |
| DES-11 | Visual rules / Navigation and launch         | Teal/slate dual palette, Vazirmatn 16px/1.6 body, 14px secondary, 24px/700 page and 18px/600 card, spacing 4/8/12/16/24/32px, 8/12px radii, responsive cards and single-column forms/timeline. Mobile safe-area and WCAG evidence. | T-108, T-109, T-216, T-404        | E-RTL, M-A11Y |

### Product acceptance

| ID    | Acceptance expected                                                                                                                   | Tasks                                           | Tests                  |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------- |
| AC-01 | Browse active catalog with no signup or location permission.                                                                          | T-005, T-110                                    | E-DISC                 |
| AC-02 | CTA opens planner prefilled with selected city, with no account form.                                                                 | T-110, T-212                                    | E-PLAN                 |
| AC-03 | Three-person per-head budget yields three times the amount in review.                                                                 | T-202, T-213                                    | U-FIN, E-PLAN          |
| AC-04 | Zero budget excludes unknown admission. Optional separate labeled item does not affect valid plan.                                    | T-202, T-203, T-214                             | U-FIN, E-PLAN          |
| AC-05 | Reject above-budget output from any source. Exercise the 0% pilot policy and the nonzero reserve fixture.                             | T-202, T-205, T-211                             | U-FIN, U-AI            |
| AC-06 | Reject visits outside verified hours or actual event occurrence.                                                                      | T-203, T-205                                    | U-PLAN, I-CAT          |
| AC-07 | Reject/repair overlapping stops or infeasible legs.                                                                                   | T-204, T-205                                    | U-PLAN                 |
| AC-08 | Invented IDs, prices or occurrences cannot publish. Try fallback/clear error.                                                         | T-210, T-211                                    | U-AI, I-QUEUE          |
| AC-09 | Show even one valid plan without artificial fill.                                                                                     | T-205, T-214, T-219                             | U-PLAN, E-PLAN         |
| AC-10 | Timeout/429 retains form, uses fallback when possible and leaves catalog available.                                                   | T-211, T-213, T-214                             | I-QUEUE, E-PLAN        |
| AC-11 | Like→dislike reverses old signal and applies the new one.                                                                             | T-301                                           | I-GUEST, E-RET         |
| AC-12 | Off uses generic suggestions with current constraints only.                                                                           | T-303, T-305                                    | I-GUEST, E-RET         |
| AC-13 | Rasht/Shiraz planning/browsing never changes feed from official Tehran geography.                                                     | T-305, T-306, T-501, T-502                      | E-RET, M-TRIP          |
| AC-14 | Same local day repeated visits keep recommendations valid and unique within response.                                                 | T-305, T-306                                    | I-GUEST, E-RET         |
| AC-15 | Old or invalid stop visible with warning. Successful refresh produces new version.                                                    | T-215, T-216, T-217, T-218                      | I-QUEUE, E-PLAN        |
| AC-16 | Other browsers cannot read saved, plan or feedback data.                                                                              | T-207, T-215, T-301, T-302, T-309               | I-GUEST, E-RET         |
| AC-17 | Apply a saved manual theme before first paint when the OS differs. Keep system mode and both themes usable.                           | T-109, T-303, T-404                             | E-RTL                  |
| AC-18 | Complete RTL form at 320px with no overflow or hidden CTA.                                                                            | T-108, T-212, T-404                             | E-RTL                  |
| AC-19 | Deny device location and still create a plan from manual selection.                                                                   | T-110, T-212                                    | E-DISC, E-PLAN         |
| AC-20 | Empty city shows next action. No mock items in production.                                                                            | T-101, T-106, T-110                             | E-DISC, M-PILOT        |
| AC-21 | Two submissions return one job/identity.                                                                                              | T-002, T-207, T-213                             | I-QUEUE, E-PLAN        |
| AC-22 | Revision adds immutable version and retains saved prior one.                                                                          | T-206, T-217, T-218, T-302                      | I-QUEUE, E-PLAN        |
| AC-23 | Overnight local dates and stops remain correct.                                                                                       | T-201, T-205                                    | U-PLAN, E-PLAN         |
| AC-24 | Verify exact rial/toman conversion and per-person display bounds. Keep group acceptance exact.                                        | T-102, T-202                                    | U-FIN, I-CAT           |
| AC-25 | Injected source instruction produces no execution or secret exposure.                                                                 | T-103, T-210, T-401                             | U-AI, I-CAT            |
| AC-26 | Child/adult price and age conditions reflect verified source rules.                                                                   | T-201, T-202, T-203                             | U-FIN, U-PLAN          |
| AC-27 | Reset learned data and preserve explicit settings and saved choices. Deletion revokes access and clears relevant user data by policy. | T-303, T-304, T-307, T-309, T-406               | I-GUEST, E-RET, M-OPS  |
| AC-28 | Manual food and lodging are each counted once, with travel excluded.                                                                  | T-202, T-213, T-216                             | U-FIN, E-PLAN          |
| AC-29 | Peripheral trip starts on arrival. Valid outbound and return fit day.                                                                 | T-204, T-205, T-501, T-502                      | U-PLAN, M-TRIP         |
| AC-30 | Show one covered day, missing date and cost summary for partial two-day trip.                                                         | T-202, T-205, T-214, T-216, T-219, T-501, T-502 | U-PLAN, E-PLAN, M-TRIP |
| AC-31 | Preferred item is prioritized but gets a safe alternative on constraint conflict.                                                     | T-107, T-203, T-205, T-218, T-306               | U-PLAN, E-PLAN         |
| AC-32 | Show verified price without inventing inventory/sales state.                                                                          | T-106, T-107, T-112, T-503                      | I-CAT, E-DISC, M-TRIP  |
| AC-33 | Ship Tehran with static places alone. Later flags separately require each live gate.                                                  | T-105, T-407, T-408, T-501, T-502, T-503        | M-PILOT, M-TRIP        |
| AC-34 | Save and retrieve without selection. Optional selection/feedback remain independent.                                                  | T-302, T-309, T-310                             | I-GUEST, E-RET         |
| AC-35 | Repeat/failed ingestion creates no duplicates and does not fake freshness.                                                            | T-104, T-105, T-503                             | I-CAT, M-TRIP          |
| AC-36 | Reject travel across three occupied local dates. Allow explicit Tehran midnight crossing.                                             | T-201, T-212                                    | U-PLAN, E-PLAN         |

**Coverage** — 61 requirements, 11 design entries and all 36 product ACs have tasks and test references. For Tehran release, travel-specific live evidence for AC-13/29/30/36 and event-specific live evidence for AC-32/35 remain gated under Phase 5. Their in-scope domain behavior and the Tehran-feed invariant are exercised with controlled fixtures before release.

## 3.16 Milestones

| Milestone                   | Includes                              | Demo or validation                                                                                                                                       |
| --------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0 — Foundation             | Phase 0 (13 tasks), ending with T-012 | Demonstrate reproducible Linux and Darkube staging, independent OIDC/guest identity, readiness and an atomic test job.                                   |
| M1 — Tehran catalog         | Phase 1 (12 tasks)                    | Show two documented scheduled fetch observations, one replay or failure recovery and populate real licensed Tehran discovery screens under proper flags. |
| M2 — Planning engine        | Phase 2 (19 tasks)                    | Demonstrate valid outputs, rule/model fallback, no-fit and partial fixture states, cancel/restart/race and old snapshot after revise.                    |
| M3 — Return visit           | Phase 3 (10 tasks), ending with T-309 | Guest revisits saved itinerary and Tehran recommendations. Reset and deletion are verified, including second-browser denial.                             |
| M4 — Tehran production      | Phase 4 (8 tasks), ending with T-408  | Confirm representative P0 real outings and ops/a11y/security evidence, then promote the exact staging artifacts and pass clean-guest production smoke.   |
| M5 — Independent activation | Phase 5 (3 independent tasks)         | For each enabled destination or city/category, attach required real coverage, or keep its flag disabled.                                                 |

Begin with T-001. Once the Linux baseline is recorded, T-002, T-003 and T-004 can proceed independently.
