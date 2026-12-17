# Staging evidence

The product owner confirmed the development configuration on 2026-12-04. GitHub Actions is the Linux verification environment. Routine task acceptance and phase-exit verification follow the delegated workflow. The live gates below have their own owners and evidence. [Kickoff decision](../decisions/009-phase-0-kickoff.md) · [Delegated acceptance](../decisions/013-delegated-task-acceptance.md)

## Live gates

| Gate | Owner                               | Confirmed development approach                                                            | Remaining evidence                                                                                                                |
| ---- | ----------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Q-01 | Platform lead                       | GitHub Actions and controlled adapters.                                                   | Darkube zone, registry, DNS/TLS, private PostgreSQL, migration access, shutdown, PITR, and T-003/T-012 staging smoke.             |
| Q-02 | Data lead and product owner         | Clearly labeled development/test catalog fixtures.                                        | Source selection in T-103, acquisition/storage/display rights, quality and quotas, unattended refresh.                            |
| Q-03 | Integrations lead and product owner | Fake route adapter.                                                                       | Authorized provider, mode and return-leg coverage, cache rights, reachable routing and valid estimates.                           |
| Q-04 | Integrations lead and product owner | Deterministic fallback at zero provider spend.                                            | Approved JSON model, quota and spend cap, staged Persian output and latency, or explicit rules-only pilot approval.               |
| Q-05 | Security lead                       | Fake OIDC issuer for development and tests, with separate legacy build.                   | Approved issuer/subject enrollment, exact staging callbacks, MFA and revocation.                                                  |
| Q-06 | Product owner and platform lead     | 30-day idle and 90-day maximum guest lifetime, 30-day technical logs, 180-day raw events. | Location TTL, deletion-marker and backup policies, approved Persian policies and restore-deletion evidence.                       |
| Q-07 | Product owner                       | 0% Tehran reserve and a separately documented/tested 10% option.                          | Representative live cost and time cases and approved route-time safety margin.                                                    |
| Q-08 | Product owner and data lead         | Controlled geography and scenario fixtures.                                               | Authoritative Tehran boundary/center and representative scenario sign-off, separate trip geography and event freshness approvals. |

The product owner is the requester. The remaining roles come from the implementation plan and their individual contacts are pending. Record each approved live probe with its date, environment, release or image digest, outcome, and accountable owner.

## T-003 prerequisite review

The product owner, `Zinbaazad`, approved CI and controlled development and test inputs for this review. The live roles above own their respective checks. The review traces R-01, R-23, R-24, R-39, R-49 and R-50 and tracks K-03, K-04 and K-05.

Darkube's public image guide describes deployments by image address and tag and directs private registry setup through support. Confirm the selected zone's image architecture, private registry pull and digest support in its console. The approved fallback is an immutable SHA tag with its resolved digest recorded. [Darkube image guide](https://docs.hamravesh.com/products/darkube/create/docker-image/intro/) · [Technical specification](../specs/tech-spec.md)

| Gate and accountable role                  | Current outcome and live blocker                                                                                                                                                         | Controlled inputs for follow-on tests                                                                                                                                                                                                                       |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q-01 · Platform lead                       | CI builds Linux/amd64 and the app passes a health check backed by disposable PostgreSQL 17.12. The Darkube zone, console access, registry, staging domain and database plan are pending. | Use the CI web image and disposable PostgreSQL service as the baseline. T-011 covers healthy and unavailable database cases for probes. T-012 records static assets, restart persistence and separate web and worker smoke.                                 |
| Q-02 · Data lead and product owner         | Tehran catalog source selection and evidence of acquisition, storage and display rights are pending T-103.                                                                               | Use a labeled synthetic Tehran attraction with a source URL under `catalog.example.invalid`, verified hours, a timestamp and an explicit price. Include duplicate, missing price, stale and partial responses to exercise publication and refresh behavior. |
| Q-03 · Integrations lead and product owner | Routing provider approval, permitted modes, return-leg coverage and cache rights are pending.                                                                                            | Use two synthetic points with fixed walking durations of 12 minutes outbound and 16 minutes returning. Include an unsupported mode, a missing return leg and a timeout to exercise the route coverage checks in T-204.                                      |
| Q-04 · Integrations lead and product owner | The approved development path uses deterministic fallback at zero provider spend. Live model, credentials, quotas and spend cap require owner approval.                                  | Use a supplied synthetic catalog candidate in a valid JSON proposal. Include an empty proposal set, an unfamiliar candidate ID, malformed JSON, HTTP `429` and a timeout to exercise T-210 and T-211.                                                       |
| Q-05 · Security lead                       | The staging issuer, MFA evidence, admin enrollment and exact callback are pending.                                                                                                       | Use an isolated fake issuer with a synthetic enrolled subject. T-013 exercises a valid callback, invalid state or nonce, an absent role, and role revocation.                                                                                               |

Keep fixture seeds in development and tests. Q-01 local evidence comes from the approved CI images and database service. Q-02 through Q-05 inputs define the fixtures for their implementation tasks. [T-001 CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536) · [T-002 CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47373741205)

### Evidence to capture from the approved staging zone

- For Q-01, use the candidate zone's console and a temporary Linux workload to verify ingress, probe and shutdown behavior, registry pull, the private runner or one-off command path, and PostgreSQL TLS, version and role access. Record PITR availability for the selected plan. Follow D-10 for the controlled migrator and use T-406 for the restore rehearsal. [Darkube quickstart](https://docs.hamravesh.com/products/darkube/getting-started) · [Implementation plan](../implementation-plan.md)
- For Q-02 and Q-03, capture documented rights, quotas, coverage and a minimal authorized response from the zone. Verify catalog facts and route mode and return-leg coverage against the approved checks.
- For Q-04 and Q-05, capture the authorized model's JSON result, latency, limits and failure behavior, and the admin issuer discovery, exact callback, MFA and revocation evidence. Use synthetic inputs and redacted results. Provision live credentials through the approved secret mechanism. [Kickoff decision](../decisions/009-phase-0-kickoff.md)

## Pilot public accounts

Before promoting the web image that requires `0007_pilot_accounts`, apply the migration with the one-shot migrator. On the staging web role, grant `SELECT, INSERT` on `pilot_accounts` and `pilot_member_sessions`, `UPDATE (last_seen_at, revoked_at)` on `pilot_member_sessions`, and `UPDATE (owner_session_id, owner_account_id)` on `saved_pilot_plans`. Verify that the worker role has no access to the two account tables. Check scoped account reads, registration, login and logout over staging HTTPS with synthetic credentials. Record the secure member cookie attributes, cross-browser save access and private response headers under Q-01. Confirm member data retention and restore/deletion handling before launch under Q-06. [Public account decision](../decisions/023-pilot-planning-and-accounts.md)

## Evidence log

| Date       | Gate or task    | Environment | Evidence                                                                                               |
| ---------- | --------------- | ----------- | ------------------------------------------------------------------------------------------------------ |
| 2026-12-04 | Phase 0 kickoff | Workspace   | Toolchain inventory verified portable Windows Node 24.23.0, npm 11.21.3, and PostgreSQL 17.12.         |
| 2026-12-04 | T-001           | GitHub CI   | The reviewed baseline was imported into `main`. The T-001 PR build, PostgreSQL and Docker jobs passed. |

On 2026-12-04, the localhost preview returned `200` for `/` and `/login` and reported a healthy PostgreSQL connection at `/api/health`. This is Windows smoke evidence for the existing application.

T-001 GitHub Actions run `47365785536` passed for commit `13f672f`. The Ubuntu job recorded Node 24.23.0, npm 11.21.3, Linux x64 ABI 137, and a production build with an unreachable database. PostgreSQL 17.12 applied the initial migration and all 19 Playwright tests passed. The Docker smoke returned a healthy database check. The Linux/amd64 base reference was `node@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f`. [T-001 PR](https://github.com/Zinbaazad/jeeb-plan-travel/pull/1) · [CI evidence](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536)

This verifies the Linux baseline for R-01 and K-01 in CI. Fixture results and Darkube staging evidence remain pending under the live gates above.

The owner accepted T-001. The merge commit `eb86cb4` passed the quality, end-to-end and Docker jobs on `main`. [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47369100271)

T-002 passed all three atomic queue transaction cases in CI on PostgreSQL 17.12 with pg-boss schema 48. This verifies R-02, the enqueue prerequisite in R-05, and the database portion of AC-21. [T-002 CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47373741205)

The owner accepted T-002. The merge commit `46a9af0` passed the quality, end-to-end and Docker jobs on `main`. The local baseline readiness probe returned `200` with `checks.database: ok`. [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47375828259)

On 2026-12-07, the local T-003 review verified five prerequisite entries and their references. Lint, RTL, type and format checks, 142 unit tests and a provider-free production build passed. Live evidence for Q-01 through Q-05 remains pending.

On 2026-12-10, T-008 Linux CI verified the admin allowlist, revocation, session expiry, audit transaction rollback and image smoke. A separate local PostgreSQL 17.12 run applied only migration `0005_admin_identity` to the immediate T-011 baseline. The upgrade preserved both synthetic guest settings and the legacy user and retained pg-boss schema 48. [T-008 main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48636687224)

On 2026-12-11, T-013 local verification used an isolated fake issuer and separate product and legacy PostgreSQL databases. The signed callback required the fixture MFA assurance claim and a current allowlist role. Browser tests verified bad state, replay, revoked roles, logout and denied guest and legacy credentials. The clean product artifact check and 36 browser cases passed. Live issuer enrollment, the exact staging callback, real MFA and revocation remain pending Q-05 and depend on access to the Q-01 staging environment. [OIDC and local reference decision](../decisions/019-admin-oidc-and-local-reference.md)

The T-013 merge at `6e49ae9` passed the Linux jobs for app and worker images, PostgreSQL and all browser projects. The actual web image served the old password and Users URLs as 404 without a redirect, with and without a legacy cookie. T-012 adds the persisted guest, heartbeat and fixture job checks after restarting both containers. [T-013 main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48765820229)

T-003 GitHub Actions passed quality, end-to-end and Docker checks for commit `76674ba`, including the PostgreSQL 17 queue proof and Playwright suite. [T-003 CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47889454100)
