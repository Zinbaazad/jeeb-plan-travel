# 016 · Guest creation request limit

T-007 allows twelve new guest sessions per ten-minute window as a provisional bootstrap cap. The PostgreSQL clock and atomic counter determine admission across replicas. The stored key changes each window and derives from a purpose-separated HMAC. Expired counters are removed in bounded batches. Existing sessions can be restored while creation is limited.

When ingress identity is unconfigured, new sessions share an unverified bucket. When configured, the application requires authenticated ingress identity and a canonical IP. Q-01 owns verification that the protected ingress overwrites both identity headers before live use. Runtime environments supply separate secrets for rate limit keys and ingress authentication. [Live-gate register](../runbooks/staging-evidence.md)
