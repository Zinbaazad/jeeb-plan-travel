# 009 · Phase 0 kickoff and verification

The product owner confirmed these decisions on 2026-12-04. The [implementation plan](../implementation-plan.md) references product v1.2 and technical v1.1, the revisions in the workspace.

| Area                              | Decision                                                                                                                                                                                             |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repository                        | Use [Zinbaazad/jeeb-plan-travel](https://github.com/Zinbaazad/jeeb-plan-travel) with short-lived branches off `main` and one PR per task ID.                                                         |
| T-001 Linux baseline              | Use GitHub Actions on `ubuntu-latest`, Node 24.23.0, npm 11.21.3, a Debian slim image build, and PostgreSQL 17 in a service container.                                                               |
| Darkube (Q-01)                    | Stage access is pending. Exercise controlled adapters in CI.                                                                                                                                         |
| Tehran catalog (Q-02)             | Implement the adapter and label fixtures. Limit fixture seed paths to development and tests. Evaluate the live source in T-103.                                                                      |
| Routing and DeepSeek (Q-03/Q-04)  | Use fake routing and deterministic fallback at zero provider spend. Live keys require owner approval and provisioning through a GitHub secret or runtime environment.                                |
| Admin identity (Q-05)             | Use a fake OIDC issuer for development and tests. Verify the real IdP and MFA once provisioned.                                                                                                      |
| Users and password login          | Retain the separate dev/test build. T-013 verifies production artifact exclusion automatically.                                                                                                      |
| Retention and reserve (Q-06/Q-07) | Apply 30 days idle and 90 days maximum guest lifetime, 30 days for technical logs, 180 days for raw events, and 0% Tehran reserve. Document and test a separate 10% option before any policy change. |
| Design                            | Use the design scope tokens and the text wordmark «جیب پلن».                                                                                                                                         |
| Sign-off                          | The product owner approves phase exits and live-gate evidence.                                                                                                                                       |

The owner approved publishing the reviewed baseline to the empty `main` branch, then asked to prioritize the localhost preview. The Linux CI proof remains the T-001 acceptance gate.

The [staging evidence register](../runbooks/staging-evidence.md) tracks remaining live approvals and proofs.

The owner later delegated routine task acceptance, merges and phase-exit verification. [Delegated acceptance decision](013-delegated-task-acceptance.md)
