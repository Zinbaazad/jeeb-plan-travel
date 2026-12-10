# 018 · Admin session lifetime and role revision

T-008 issues admin sessions only for an allowlisted issuer and subject supplied by a verified identity callback. A distinct credential namespace and cookie keep admin authentication independent from guest and legacy sessions. Store the credential hash and enforce an eight-hour absolute lifetime as the provisional operations default.

The session records the authorization revision at issuance. A role change advances the revision and invalidates earlier sessions, including after a later restoration of the role. Each protected call checks the current allowlist and revision. Catalog changes and their audit records share the caller's transaction. T-013 owns protocol verification, OIDC callbacks and MFA evidence. [Technical specification](../specs/tech-spec.md)
