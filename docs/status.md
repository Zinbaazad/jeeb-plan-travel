# Jeeb Plan implementation status

The first Tehran pilot is on `main` at `cb5a21a`. The broader implementation plan has **13 of 65** accepted Foundation tasks.

## Active delivery

The current delivery adds a Jalali date picker, optional time of day, a separate result screen, and public accounts to the first Tehran pilot. The branch is `task/pilot-planner-ux`. Registration preserves the active browser's saved visits. Repeat sign-in restores account-owned visits from PostgreSQL. [Pilot decision](decisions/022-tehran-first-pilot.md) · [Planning and accounts](decisions/023-pilot-planning-and-accounts.md)

Local lint, RTL lint, typecheck, formatting, web and worker builds, and release artifact inspection passed for the update. All 346 unit tests and the focused PostgreSQL 17.12 suite of 12 ownership, migration, and account cases passed. The full local database rerun passed 35 cases, skipped one POSIX-only case, and timed out in the existing failed-migration rehearsal. The Linux gate covers both release cases. The full local Playwright run passed all 48 cases, including 320px and desktop in light and dark, no-match editing, registration, and cross-browser access. The Linux regression and Compose gate runs on [PR 15](https://github.com/Zinbaazad/jeeb-plan-travel/pull/15). Q-01 (staging), Q-02 (reviewed catalog), Q-05 (live admin OIDC), and Q-06 (account retention and deletion) remain open. [Previous pilot CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/49881699804) · [Live evidence](runbooks/staging-evidence.md)

The local preview at `http://127.0.0.1:3245/` uses a separate PostgreSQL database and one clearly labeled synthetic place. [Pilot acceptance evidence](acceptance-matrix.md#tehran-pilot)

## Discovery backlog

T-101 and T-108 share the accepted Foundation base and run independently. T-101 preserves the Tehran home key while introducing city availability, geographic metadata and source registration. T-108 establishes the public Persian RTL shell and design tokens. T-102 and T-103 follow T-101. T-109 follows T-108.

### T-101 city and source registry

1. Define the city, category availability, approved geometry, trip periphery, source and catalog version fields.
2. Verify a clean migration and upgrade from Foundation with the existing Tehran guest foreign key intact.
3. Keep discovery, trip and category decisions independent and expose the records through framework-free services.
4. Put synthetic city and source data in explicit development fixtures and verify the deployed seed path remains empty.
5. Check missing or unapproved geography, disabled destinations and dated categories, and source reference validation. Q-02 source and live evidence stay pending.

### T-108 Persian public shell

1. Apply the design scope's typography, colors, radii, spacing and focus values through CSS tokens.
2. Keep the shared document shell and use the locale profile's fa-IR language tag and RTL direction.
3. Drive the five desktop and mobile destinations from one active-route rule and the Persian dictionary.
4. Verify skip-link focus, visible navigation, safe-area clearance and reduced motion.
5. Run representative Persian layouts at 320px and desktop widths in light and dark. T-109 adds three-mode theme behavior.

## Active Foundation tasks

The Foundation Linux gate passed and all 13 Foundation tasks are merged. Live M0 signoff remains pending with the platform lead under Q-01 and the security lead under Q-05. [Foundation phase review](phase-reports/foundation.md)

The owner delegated routine task acceptance and merges. Verified task gates and post-merge CI are the basis for advancing work. [Delegated acceptance decision](decisions/013-delegated-task-acceptance.md)

### T-006 guest identity

1. Define the city, guest and settings schema and the stable Tehran home row.
2. Verify expiry, revocation and ownership on disposable PostgreSQL 17.
3. Use the shared HTTP boundary for session creation and recovery with a hashed credential and the specified cookie.
4. Share a single pending bootstrap request in the browser and verify reuse across reloads.
5. Review the HTTP, service and ownership boundaries at the T-005/T-006 checkpoint.

**Merged.** `npm run lint:all` passed. Coverage ran 231 unit tests and the web build passed without runtime credentials. The fresh PostgreSQL 17.12 migration matched the Prisma schema. Full local integration passed 12 tests, with the POSIX `SIGTERM` fixture verified on Linux. All 28 local Playwright tests passed, including anonymous browsing, new and recovered sessions, origin rejection and shared bootstrap. All three PR CI jobs passed. [HTTP and ownership checkpoint](decisions/014-http-and-guest-ownership-review.md) · [PR](https://github.com/Zinbaazad/jeeb-plan-travel/pull/7) · [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48566506216)

### T-010 images and Compose

1. Set up separate non-root web and worker targets with the pinned Linux base and locked packages.
2. Serve the standalone web assets and ship the private worker and migrator entries.
3. Run Compose migration after PostgreSQL readiness and verify startup ordering and failed-migration behavior.
4. Verify empty and upgraded PostgreSQL, the developer DB-only workflow and public port exposure on Linux CI.
5. Check role separation and image boundaries at the T-009/T-010 checkpoint.

**Merged.** The Linux two-target and Compose gate passed on the PR and on `main`, including clean, baseline upgrade and failed-migration cases, assets, port bindings and runtime role restrictions. Local lint, build and 221 unit tests passed. [Image checkpoint](decisions/015-worker-and-image-boundary-review.md) · [PR](https://github.com/Zinbaazad/jeeb-plan-travel/pull/8) · [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48571572045)

### T-011 application probes and worker heartbeat

1. Define the liveness and readiness HTTP contracts and preserve the readiness alias.
2. Verify bounded database checks and application and queue schema compatibility against fixtures.
3. Record heartbeat and replica identity from the worker process with controlled start and shutdown behavior.
4. Test healthy and unavailable database responses at the three probe paths.
5. Verify worker restart and keep Docker probe wiring compatible with the parallel T-010 work.

T-011 local verification uses the T-009 migrator on disposable PostgreSQL. Its combined image gate follows T-010 so the web readiness check sees both application and queue schemas provisioned by the one-shot migrator.

**Merged.** The previous T-007 database upgraded to the heartbeat schema with queue version 48. Both builds, local lint, 252 unit tests, 15 PostgreSQL tests and 30 Playwright cases passed. PR CI passed the Linux integration, browser, image and Compose gates. [Readiness decision](decisions/017-readiness-and-worker-heartbeat.md) · [PR](https://github.com/Zinbaazad/jeeb-plan-travel/pull/10) · [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48599158875)

### T-007 distributed request limits

**Merged.** Lint, typecheck, format, both builds, migration parity, 243 unit tests, 14 PostgreSQL tests and 29 Playwright cases passed. The browser test verified the creation limit, private `429` and `Retry-After`, and restoration of an existing guest while creation is limited. Linux PR and main CI passed. Trusted ingress is Q-01 live evidence. [Request limit policy](decisions/016-guest-request-limit-policy.md) · [PR](https://github.com/Zinbaazad/jeeb-plan-travel/pull/9) · [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48576866532)

### T-008 admin identity and audit storage

**Merged.** The combined branch passed lint, 260 unit tests, PostgreSQL 17 integration and the worker build locally. All three Linux jobs passed on the PR and on `main`, including Playwright and both image targets with clean and upgrade Compose smoke. The database cases cover credential isolation, expiry, revocation, exact issuer and subject, current role checks and audit rollback. The approved provider and live MFA remain pending Q-05. [Admin session decision](decisions/018-admin-session-and-allowlist.md) · [PR](https://github.com/Zinbaazad/jeeb-plan-travel/pull/11) · [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48636687224)

The immediate T-011 baseline also upgraded on PostgreSQL 17.12. The migrator applied only `0005_admin_identity`, preserved the synthetic guest settings and legacy user, created the three admin tables without a seeded admin, and retained pg-boss schema 48.

### T-013 OIDC browser flow and local reference isolation

1. Define browser acceptance for callback, logout, state, replay, current role and independent credentials.
2. Wire a maintained OIDC client with PKCE and nonce to the verified admin session service.
3. Keep the fixture issuer and legacy build entry outside the deployed application.
4. Verify that clean product routes, action registrations and artifacts exclude password login and Users.
5. Run the separate legacy regression and product Playwright tests on PostgreSQL 17 and Linux.

**Verified locally.** The product web and worker built without runtime credentials. The separate local reference built with both password routes. The artifact scanner and its three regression cases passed. Vitest passed 266 unit tests. Integration passed 28 cases with one POSIX-only shutdown case for Linux. All 36 Playwright cases passed in 42.5 seconds on fresh, separate PostgreSQL 17 databases, including 320px and desktop sizes and both themes. The admin tests cover fake MFA, bad state, replay, logout, removed roles and guest and legacy credential isolation. Q-05 production IdP and MFA are still live-pending. [OIDC and legacy build decision](decisions/019-admin-oidc-and-local-reference.md)

**Merged.** Linux CI passed on `48aa285` and on `main`, including the product image's legacy 404 checks, the built local reference and fake issuer Playwright projects. The published branch fixes the Playwright launch directory and excludes test-only sources from the Docker context. [T-013 PR](https://github.com/Zinbaazad/jeeb-plan-travel/pull/12) · [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48765820229)

### T-012 Foundation CI and staging evidence

1. Reuse the two product image targets, PostgreSQL 17 integration and the isolated guest, admin and local browser projects.
2. Queue a versioned test job through a disposable migrator fixture and keep the handler outside the product images.
3. Use the clean Compose stack to verify persisted guest, queue and worker state across web and worker restart.
4. Verify the same job completes once in the worker image using the worker database role and PostgreSQL state.
5. Record the full regression and map the 36 acceptance criteria to verified or pending evidence. Keep Q-01 and Q-05 live staging proof open.

The separate fixture exercised the bundled worker and durable job on PostgreSQL 17.12. The phase review found that readiness had checked only two migrations, so its current release list now requires all five and still accepts later additive migrations. Ten focused readiness tests passed.

Local lint, RTL, type and format checks passed. Coverage passed 267 unit tests. PostgreSQL integration passed 28 cases in 42.08 seconds on the serial retry, with one POSIX-only case for Linux. The retry kept the test timeouts and cases unchanged after concurrent fixture provisioning timed out on Windows.

**Merged.** The clean product web, worker, migrator and separate local reference builds passed. The product artifact check passed and all 36 Playwright cases passed in 1.3 minutes against the built apps and fresh PostgreSQL 17 databases. The Linux Docker job verified clean, upgrade and failed migration stacks, restarted both processes and preserved the guest session, worker heartbeat and same fixture job. The job completed with one claim. All three checks also passed on `main`. [T-012 PR](https://github.com/Zinbaazad/jeeb-plan-travel/pull/13) · [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48772729039)

Phase 1 starts with T-101 and T-108 in parallel, then T-102 and T-103 after T-101 passes. Q-01 and Q-05 remain live launch blockers. [Acceptance matrix](acceptance-matrix.md)

## Phase 0 · T-005 shared HTTP boundary

**Merged.** The owner accepted T-005 and merge commit `0793f21` is on `main`. Local checks passed, and all three Linux jobs passed on the PR and on `main`. T-005 traces R-03, R-06, R-07, R-08 and the cookie-free entry portion of AC-01. Catalog browsing evidence follows in T-110. [T-005 PR](https://github.com/Zinbaazad/jeeb-plan-travel/pull/5) · [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48280047521)

- `npm run lint:all` and the production build without database credentials passed. `npm run test:coverage` passed 215 tests, including 18 HTTP boundary cases for Origin, status codes, error redaction, request IDs and private cache controls.
- PostgreSQL 17.12 applied the initial migration in an isolated database. All 25 Playwright tests passed, including anonymous home access at 320px and 1280px in light and dark themes, no automatic geolocation request, and the health and legacy redirect contracts.
- T-006 uses the shared boundary for guest ownership. T-013 owns product admin OIDC and moves the legacy Users entry out of the product build. T-009 is the parallel worker and migrator task.

## Phase 0 · T-009 worker and migrator packaging

**Merged.** The owner accepted T-009 and merge commit `ecadb83` is on `main`. Local checks and all three Linux jobs passed on the PR and on the combined `main`, including PostgreSQL 17 integration, the POSIX `SIGTERM` fixture, Playwright and Docker health. T-009 traces R-02, R-05, R-43 and R-44. [T-009 PR](https://github.com/Zinbaazad/jeeb-plan-travel/pull/6) · [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48280695418)

- `npm run lint:all` passed. `npm run test:coverage` passed 203 tests. The no-secrets web build and both Node bundles built, and `node --check` passed for both entries.
- PostgreSQL 17.12 integration passed eight cases, including clean and baseline migration, concurrent release locking, role restrictions, redacted failure and retry, and real job drain. The Windows run leaves the POSIX `SIGTERM` case for Linux CI.
- Fixture provisioning timed out during a concurrent web build. The complete integration suite passed in 25.73 seconds after the build finished.
- T-010 owns the image targets and one-shot Compose migration workflow. Q-01 owns live migration-role and platform proof. [Worker and migration decision](decisions/012-worker-and-release-migration.md)

## Phase 0 · T-004 runtime configuration and server boundaries

**Merged.** T-004 is on `main` at `f3c2992`. The refreshed PR passed all three CI jobs. T-004 traces R-01, R-03, R-19 and R-43. [T-004 PR](https://github.com/Zinbaazad/jeeb-plan-travel/pull/4) · [T-004 CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48265409384)

The three `main` jobs started together and finished successfully after 2 minutes 13 seconds. [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48265960826)

1. Define and test separate web, worker and migration configuration in `src/runtime/`.
2. Verify PostgreSQL URL, pool and TLS settings through the native Prisma constructor.
3. Validate server boot in the Node instrumentation entry and keep database construction lazy in web services.
4. Route the existing health probe through a service and enforce import boundaries with negative lint tests.
5. Run Linux and Docker builds without runtime credentials, then test startup with missing credentials and health with PostgreSQL 17.
6. Verify legacy browser behavior and record any runtime or staging work that remains dependent on later tasks.

### T-004 verification

- `npm run lint:all` passed. `npm run test:coverage` passed 197 tests, including 26 runtime configuration, 5 Prisma and 24 architecture cases.
- `npm run build` passed in a checkout without `.env` or database credentials. The standalone process exited with status 1 when `DATABASE_URL` was missing or malformed, and reported the variable name without its value.
- PostgreSQL 17.12 applied the initial migration in an isolated database. `npm run test:integration` passed all three queue cases. The standalone `/api/health` returned `200` with the fixture database and `503` during database unavailability. The 19 baseline Playwright cases passed.
- The three independent CI jobs started within one second and finished successfully after 4 minutes 20 seconds. Each job must pass before merge.
- The native Prisma constructor is callable from plain Node. Worker and migrator packaging and database privileges are tracked in T-009. Darkube CA and TLS verification remains pending under Q-01. [Runtime configuration decision](decisions/011-runtime-database-configuration.md)

### Next three tasks

1. T-007 · Add distributed request limits and verify trusted proxy identity after T-006.
2. T-008 · Add admin identity, allowlist and audit storage after T-007.
3. T-013 · Wire the OIDC browser flow and isolate the legacy entry after T-008.

## Phase 0 · T-003 hosting and provider prerequisites

**Merged.** The owner accepted T-003 and merge commit `4b20293` is on `main`. The local and Linux PR checks passed, and all three CI jobs passed on `main`. [T-003 PR](https://github.com/Zinbaazad/jeeb-plan-travel/pull/3) · [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47899418380)

### T-003 plan

1. Verify main after the T-002 merge and record the localhost health result.
2. Read the approved hosting requirements and the public platform reference for image and registry setup.
3. Record an accountable role and a specific blocker for each Q-01 through Q-05 live prerequisite.
4. Specify controlled development and test inputs for each prerequisite and connect them to their implementation tasks.
5. Record the evidence to collect from the approved staging zone under K-03, K-04 and K-05.
6. Validate formatting and links, then run the ordinary quality gates for the evidence PR.

### Completed evidence and blockers

- T-002 `npm run test:integration` passed all three I-QUEUE cases on an isolated PostgreSQL 17.12 instance using the clean dependency lock. The test checks pg-boss schema 48 and verifies that the competing requests use different PostgreSQL connections. This proves the database prerequisite for AC-21. The product API and browser cases are tracked in T-207 and T-213. [Queue transaction decision](decisions/010-queue-transaction-boundary.md)
- T-002 Windows `npm run lint:all` and all 142 unit tests passed. Prisma generation and the production build passed in the isolated checkout with an unreachable database.
- T-002 Linux CI passed the quality, end-to-end and Docker jobs. A fresh PostgreSQL 17.12 service passed all three I-QUEUE cases. The legacy baseline migration and 19 Playwright tests passed. [T-002 PR CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47373741205)
- The T-002 merge commit passed the quality, end-to-end and Docker jobs on `main`, including the PostgreSQL queue proof. The localhost baseline readiness endpoint returned `200` with a healthy database check. [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47375828259)
- T-003 records the accountable roles, specific live blockers and controlled fixture inputs for Q-01 through Q-05. The approved staging zone and live provider evidence remain pending. [Prerequisite review](https://github.com/Zinbaazad/jeeb-plan-travel/blob/76674ba07e89a0d6bda2134ebf93e1208e6407c9/docs/runbooks/staging-evidence.md#t-003-prerequisite-review)
- T-003 local Markdown links and all five prerequisite entries were checked. `npm run lint:all`, 142 unit tests and the production build with an unreachable database passed.
- T-003 Linux CI passed the quality, end-to-end and Docker jobs, including the PostgreSQL 17 queue proof and browser suite. The live checks for Q-01 through Q-05 are pending. [T-003 CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47889454100)
- The runtime dependency audit reports the same nine advisories on verified `main` and T-002, including one critical Next.js advisory. Track the baseline remediation under R-60 and T-401 before public release.
- The existing app and PostgreSQL are listening on `127.0.0.1`. On port 3000, `/` and `/login` returned `200`, `/admin/users` redirected to `/login`, and `/api/health` returned `200` with `checks.database: ok`. The home HTML has the product title and Persian RTL attributes.
- Windows `npm run lint:all` passed. `npm run test:coverage` passed 142 tests across 13 files.
- On `ubuntu-latest`, `npm ci`, Prisma generation, lint, RTL, type and format checks, 142 unit tests, and the production build with an unreachable database passed. The log records Node 24.23.0, ABI 137 on Linux x64, npm 11.21.3, and the exact installed dependencies. [Linux quality job](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536/job/145155070053)
- PostgreSQL 17.12 applied the baseline migration on a fresh service container. All 19 Playwright tests passed. [End-to-end job](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536/job/145155935243)
- The Debian slim image built with networking disabled for `npm run build`. The image smoke test returned healthy with a database connection. The resolved Linux/amd64 base reference was `node@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f`. [Docker job](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536/job/145155935295)
- The initial baseline was imported from the workspace into `main` as `bbeed9a`. The T-001 code commit `13f672f` passed all three jobs. [T-001 PR #1](https://github.com/Zinbaazad/jeeb-plan-travel/pull/1) · [CI run](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536)
- Live gates and their owners are tracked in the [staging evidence register](runbooks/staging-evidence.md).
- The existing [AC matrix](implementation-plan.md#product-acceptance) maps all 36 criteria. T-001 traces R-01 and has no product AC result.
