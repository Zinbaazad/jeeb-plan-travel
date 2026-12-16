# Decision records

Short notes on the choices that shape this codebase, so adopters and agents do not re-litigate
them. One file per decision, a paragraph or two each. Add a new one when you change a rule.

| #                                              | Decision                                                         |
| ---------------------------------------------- | ---------------------------------------------------------------- |
| [001](001-services-layer.md)                   | Business logic lives in a framework-free services layer          |
| [002](002-cookie-sessions.md)                  | Custom cookie sessions with hashed tokens instead of an auth lib |
| [003](003-locale-profile.md)                   | One locale profile per deployment, strings through `t()`         |
| [004](004-local-ui-kit.md)                     | Locally owned shadcn components behind one barrel                |
| [005](005-lint-enforced-layering.md)           | Architecture rules are ESLint rules, not prose                   |
| [008](008-project-bootstrap.md)                | Jeeb Plan bootstrap, adoption and remaining Foundation work      |
| [009](009-phase-0-kickoff.md)                  | Confirmed kickoff decisions and verification environment         |
| [010](010-queue-transaction-boundary.md)       | Atomic request and job writes through one PostgreSQL connection  |
| [011](011-runtime-database-configuration.md)   | Role-specific database configuration and mounted CA trust        |
| [012](012-worker-and-release-migration.md)     | Worker shutdown and a lock for application and queue migrations  |
| [013](013-delegated-task-acceptance.md)        | Delegated acceptance, verified merges and parallel task branches |
| [014](014-http-and-guest-ownership-review.md)  | HTTP and guest session architecture checkpoint                   |
| [015](015-worker-and-image-boundary-review.md) | Worker, migrator and image architecture checkpoint               |
| [016](016-guest-request-limit-policy.md)       | Guest creation quota and trusted ingress evidence                |
| [017](017-readiness-and-worker-heartbeat.md)   | Bounded readiness and worker heartbeat                           |
| [018](018-admin-session-and-allowlist.md)      | Admin session lifetime and role revision                         |
| [019](019-admin-oidc-and-local-reference.md)   | OIDC browser flow and the local reference entry                  |
| [020](020-foundation-compatibility-review.md)  | Foundation compatibility and restart checkpoint                  |
| [022](022-tehran-first-pilot.md)               | Owner-approved Tehran first pilot                                |
