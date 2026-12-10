# 019 · Admin OIDC and the local reference entry

Status accepted for development and CI. Live verification is pending Q-05.

The product uses `openid-client` 6.9.1 for Authorization Code with PKCE S256, state, nonce and signed ID token verification. The configured issuer, callback and required MFA assurance claim are explicit. Discovery, token and verification key requests remain on the configured issuer origin. Staging and production require the full OIDC configuration and HTTPS. Development and tests may use an HTTP issuer and callback on loopback. [Protocol library and example](https://github.com/panva/openid-client/tree/v6.9.1)

The HTTP flow cookie is encrypted and expires after five minutes. The issuer consumes the authorization code once. A verified identity still needs an exact allowlist match, and each guarded read checks the current role through the product admin session. Login starts use the existing PostgreSQL network limiter with eight starts per ten minutes. Trusted ingress and the provider's MFA claim and revocation behavior require staging evidence under Q-01 and Q-05.

The password login, Users tool, server actions and seed live in the separate `dev/legacy` Next project. CI uses isolated PostgreSQL databases for the product browser tests and the local reference tests. The product web and worker images exclude the legacy project and fixture issuer. The image smoke requests the old paths with and without a password-session cookie and checks for HTTP 404 without a redirect.

Trace T-013, R-03, R-08, R-11, R-12, DES-10, Q-01 and Q-05.
