# Jeeb Plan implementation status

## Phase 0 · T-002 atomic queue transactions

**In progress.** The owner accepted T-001 and the merge commit `eb86cb4` passed CI on `main`. Accepted plan tasks **1 of 65**. [T-001 PR](https://github.com/Zinbaazad/jeeb-plan-travel/pull/1) · [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47369100271)

### T-002 plan

1. Review the fixed pg-boss release, its schema and supported PostgreSQL, Node and transaction adapter versions.
2. Pin pg-boss and the direct PostgreSQL driver. The documented Prisma adapter requires Prisma 7, so use the D-03 fallback with the existing Prisma 6 baseline.
3. Add a real PostgreSQL 17 integration suite under `tests/integration` for commit, rollback and a duplicate-key race on two connections.
4. Implement the queue send boundary under `src/services/queue` and pass the caller's checked-out transaction client.
5. Run the integration suite in an isolated database and in CI alongside the existing Linux quality, browser and image jobs.
6. Record the queue schema, connection budget and evidence for R-02, R-05, AC-21 and K-02 before advancing.

### Completed evidence and blockers

- T-002 `npm run test:integration` passed all three I-QUEUE cases on an isolated PostgreSQL 17.12 instance using the clean dependency lock. The test checks pg-boss schema 48 and verifies that the competing requests use different PostgreSQL connections. This proves the database prerequisite for AC-21. The product API and browser cases are tracked in T-207 and T-213. [Queue transaction decision](decisions/010-queue-transaction-boundary.md)
- T-002 Windows `npm run lint:all` and all 142 unit tests passed. Prisma generation and the production build passed in the isolated checkout with an unreachable database. Linux CI is the next verification gate.
- The existing app and PostgreSQL are listening on `127.0.0.1`. On port 3000, `/` and `/login` returned `200`, `/admin/users` redirected to `/login`, and `/api/health` returned `200` with `checks.database: ok`. The home HTML has the product title and Persian RTL attributes.
- Windows `npm run lint:all` passed. `npm run test:coverage` passed 142 tests across 13 files.
- On `ubuntu-latest`, `npm ci`, Prisma generation, lint, RTL, type and format checks, 142 unit tests, and the production build with an unreachable database passed. The log records Node 24.23.0, ABI 137 on Linux x64, npm 11.21.3, and the exact installed dependencies. [Linux quality job](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536/job/145155070053)
- PostgreSQL 17.12 applied the baseline migration on a fresh service container. All 19 Playwright tests passed. [End-to-end job](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536/job/145155935243)
- The Debian slim image built with networking disabled for `npm run build`. The image smoke test returned healthy with a database connection. The resolved Linux/amd64 base reference was `node@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f`. [Docker job](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536/job/145155935295)
- The initial baseline was imported from the workspace into `main` as `bbeed9a`. The T-001 code commit `13f672f` passed all three jobs. [T-001 PR #1](https://github.com/Zinbaazad/jeeb-plan-travel/pull/1) · [CI run](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536)
- Live gates and their owners are tracked in the [staging evidence register](runbooks/staging-evidence.md).
- The existing [AC matrix](implementation-plan.md#product-acceptance) maps all 36 criteria. T-001 traces R-01 and has no product AC result.

### Next three tasks

1. T-003 · Record hosting and provider prerequisites and controlled fixture inputs.
2. T-004 · Enforce role-specific runtime configuration and server boundaries.
3. T-005 · Wire the shared HTTP boundary once T-004 is accepted.
