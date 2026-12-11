# Foundation phase review

The T-012 Linux phase gate is pending. Twelve Foundation tasks are merged. The remaining task records the exit evidence for clean and upgraded PostgreSQL, the product and local browser projects, and the two image targets.

The T-012 Windows phase regression passed lint, RTL, type and format checks, 267 unit tests, 28 integration cases in 42.08 seconds after the serial retry, and 36 browser cases in 1.3 minutes. Both clean product targets, the migrator, the local reference build and the artifact boundary check passed. The POSIX process test and actual image restart run on Linux.

| Area                             | Evidence                                                                                                                                                                                                                                                                          |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Atomic queue transaction         | The request and job were committed or rolled back together on PostgreSQL 17 with pg-boss schema 48. [T-002 CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/47373741205)                                                                                            |
| Runtime and migration separation | The worker and web run without DDL rights. The release migrator applies application and queue schema through a separate role. Clean, upgraded and failed releases are checked in Compose. [T-010 main CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48571572045) |
| Guest and admin isolation        | Separate credentials, current role checks, fake OIDC callback and local password tool isolation passed Linux CI. Real MFA remains pending Q-05. [T-013 CI](https://github.com/Zinbaazad/jeeb-plan-travel/actions/runs/48764053699)                                                |
| Restart persistence              | The fixture-only queue handler passed locally with the worker bundle and isolated PostgreSQL. The full Compose check of the web and worker restart, retained guest, heartbeat and completed job is pending Linux CI.                                                              |
| Product acceptance               | All 36 criteria are mapped. Foundation evidence covers prerequisites for anonymous access, ownership and atomic queuing. Full product acceptance depends on the later phases. [Acceptance matrix](../acceptance-matrix.md)                                                        |

The structure review checked the runtime entrypoints, route and client import rules, schema readiness, migration privileges and build artifacts against the implementation plan. The readiness fix tests the app's complete migration set while preserving compatibility with later additive migrations. [Foundation review decision](../decisions/020-foundation-compatibility-review.md)

Q-01 remains with the platform lead for the approved Darkube zone, registry, exact artifact deployment, HTTPS, private database and restart proof. Q-05 remains with the security lead for the approved issuer, exact callback, MFA and revocation. These gaps block live M0 signoff and T-405. [Live evidence](../runbooks/staging-evidence.md)

The next three local tasks are T-101 city, availability and source registry data, T-102 provenance, occurrences and versioned price and hours, and T-103 the permitted-source adapter with a fixture gate before live source approval.
