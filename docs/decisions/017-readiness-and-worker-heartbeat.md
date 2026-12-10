# 017 · Readiness and worker heartbeat

T-011 adds `/api/health/live` and `/api/health/ready`. Readiness and the temporary `/api/health` alias use the same response and cache policy. The database probe shares one pending check and uses a dedicated connection with 750 ms connection and query limits. Compatibility requires the successful application migrations used by the probe and queue schema 48. Additional application migrations can coexist with that contract.

The worker records a heartbeat at startup and every 15 seconds. The replica identity comes from `WORKER_REPLICA_ID` when configured and otherwise follows the process hostname. The deployment connection budget accounts for the readiness pool and the worker pool. Q-01 owns live probe, capacity and shutdown evidence. [Live-gate register](../runbooks/staging-evidence.md)
