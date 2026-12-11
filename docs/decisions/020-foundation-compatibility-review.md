# 020 · Foundation compatibility review

The app and the worker ship as separate non-root targets from the same commit. The migration command owns DDL. Route handlers use the HTTP boundary and services for data access. The product and legacy builds have separate entries that share the locale document shell. Source import rules, artifact inspection and image HTTP smoke enforce those boundaries. [HTTP checkpoint](014-http-and-guest-ownership-review.md) · [Image checkpoint](015-worker-and-image-boundary-review.md) · [Admin OIDC decision](019-admin-oidc-and-local-reference.md)

The readiness probe requires every migration used by the current web artifact. In Foundation these are `0001_init` through `0005_admin_identity`. The probe accepts later additive migrations and still requires the installed pg-boss version. Extend the compatibility check in the task that adds a web dependency on a new migration. [Readiness and worker heartbeat](017-readiness-and-worker-heartbeat.md)

The Compose smoke submits a synthetic job to PostgreSQL, restarts web and worker, then verifies one claim of the same job from the worker image using the worker role. The test handler runs from the CI checkout through stdin. The handler and its fixtures are excluded from both images. The smoke also verifies that the guest session keeps its identity and the worker renews its heartbeat.

The phase review leaves Darkube smoke, private database/TLS and ingress evidence pending Q-01 and real provider/MFA and revocation evidence pending Q-05. Both gates apply to M0 live signoff and T-405. The plan permits local Discovery after the Linux gate. [Staging evidence](../runbooks/staging-evidence.md)
