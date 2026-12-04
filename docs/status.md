# Jeeb Plan implementation status

## Phase 0 · T-001 Linux baseline

**CI verification passed.** R-01 evidence is recorded for T-001. Verified plan tasks **1 of 65**. The PR is open for owner review. The baseline `0001_init` covers the legacy `User` and `Session` tables. [Plan](implementation-plan.md#t-001--record-and-reproduce-the-linux-baseline) · [Kickoff decision](decisions/009-phase-0-kickoff.md)

### T-001 plan

1. Prepare the CI and Docker build changes against the checked-in lockfile, `.nvmrc`, and baseline migration.
2. Verify Node 24.23.0 and npm 11.21.3, and log the exact resolved packages and Linux Node ABI.
3. Generate Prisma and verify the production build against an unreachable placeholder database with provider configuration absent.
4. Record the Debian slim base digest and PostgreSQL 17 service version. Exercise the baseline migration and browser smoke in CI.
5. Run format, lint, typecheck, unit, and build checks. Attach Linux build and PostgreSQL results to R-01 and the T-001 PR.
6. Resolve bootstrap access and review K-01 for platform, binary, and lockfile mismatches before accepting T-001.

### Evidence and blockers

- The existing app and PostgreSQL are listening on `127.0.0.1`. On port 3000, `/` and `/login` returned `200`, `/admin/users` redirected to `/login`, and `/api/health` returned `200` with `checks.database: ok`. The home HTML has the product title and Persian RTL attributes.
- Windows `npm run lint:all` passed. `npm run test:coverage` passed 142 tests across 13 files.
- On `ubuntu-latest`, `npm ci`, Prisma generation, lint, RTL, type and format checks, 142 unit tests, and the production build with an unreachable database passed. The log records Node 24.23.0, ABI 137 on Linux x64, npm 11.21.3, and the exact installed dependencies. [Linux quality job](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536/job/145155070053)
- PostgreSQL 17.12 applied the baseline migration on a fresh service container. All 19 Playwright tests passed. [End-to-end job](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536/job/145155935243)
- The Debian slim image built with networking disabled for `npm run build`. The image smoke test returned healthy with a database connection. The resolved Linux/amd64 base reference was `node@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f`. [Docker job](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536/job/145155935295)
- The initial baseline was imported from the workspace into `main` as `bbeed9a`. The T-001 code commit `13f672f` passed all three jobs. [T-001 PR #1](https://github.com/Zinbaazad/jeeb-plan-travel/pull/1) · [CI run](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536)
- Live gates and their owners are tracked in the [staging evidence register](runbooks/staging-evidence.md).
- The existing [AC matrix](implementation-plan.md#product-acceptance) maps all 36 criteria. T-001 traces R-01 and has no product AC result.

### Next three tasks

1. T-002 · Prove atomic queue transactions on PostgreSQL 17 after T-001 acceptance.
2. T-003 · Record hosting and provider prerequisites and controlled fixture inputs after T-001 acceptance.
3. T-004 · Enforce role-specific runtime configuration and server boundaries after T-001 acceptance.
