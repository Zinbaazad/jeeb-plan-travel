# Jeeb Plan implementation status

## Phase 0 · T-001 Linux baseline

**Local preview available.** T-001 is in progress. Kickoff confirmed on 2026-12-04. Accepted plan tasks **0 of 65**. The baseline `0001_init` covers the legacy `User` and `Session` tables. [Plan](implementation-plan.md#t-001--record-and-reproduce-the-linux-baseline) · [Kickoff decision](decisions/009-phase-0-kickoff.md)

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
- The CI YAML preflight passed. The Linux production build, base image digest, and PostgreSQL service results are pending.
- The GitHub repository is public and has no refs. The owner approved the initial reviewed `main` baseline. Publishing and the T-001 PR are pending while the localhost preview is the priority.
- Live gates and their owners are tracked in the [staging evidence register](runbooks/staging-evidence.md).
- The existing [AC matrix](implementation-plan.md#product-acceptance) maps all 36 criteria. T-001 traces R-01 and has no product AC result.

### Next three tasks

1. T-002 · Prove atomic queue transactions on PostgreSQL 17 after T-001 acceptance.
2. T-003 · Record hosting and provider prerequisites and controlled fixture inputs after T-001 acceptance.
3. T-004 · Enforce role-specific runtime configuration and server boundaries after T-001 acceptance.
