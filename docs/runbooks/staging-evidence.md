# Staging evidence

The product owner confirmed the development configuration on 2026-12-04. The owner approves phase exits and live-gate evidence. GitHub Actions is the Linux verification environment for T-001. [Kickoff decision](../decisions/009-phase-0-kickoff.md)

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

## Evidence log

| Date       | Gate or task    | Environment | Evidence                                                                                               |
| ---------- | --------------- | ----------- | ------------------------------------------------------------------------------------------------------ |
| 2026-12-04 | Phase 0 kickoff | Workspace   | Toolchain inventory verified portable Windows Node 24.23.0, npm 11.21.3, and PostgreSQL 17.12.         |
| 2026-12-04 | T-001           | GitHub CI   | The reviewed baseline was imported into `main`. The T-001 PR build, PostgreSQL and Docker jobs passed. |

On 2026-12-04, the localhost preview returned `200` for `/` and `/login` and reported a healthy PostgreSQL connection at `/api/health`. This is Windows smoke evidence for the existing application.

T-001 GitHub Actions run `47365785536` passed for commit `13f672f`. The Ubuntu job recorded Node 24.23.0, npm 11.21.3, Linux x64 ABI 137, and a production build with an unreachable database. PostgreSQL 17.12 applied the initial migration and all 19 Playwright tests passed. The Docker smoke returned a healthy database check. The Linux/amd64 base reference was `node@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f`. [T-001 PR](https://github.com/Zinbaazad/jeeb-plan-travel/pull/1) · [CI evidence](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47365785536)

This verifies the Linux baseline for R-01 and K-01 in CI. Fixture results and Darkube staging evidence remain pending under the live gates above.

The owner accepted T-001. The merge commit `eb86cb4` passed the quality, end-to-end and Docker jobs on `main`. [Main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47369100271)
