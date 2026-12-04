# 010 · Atomic queue writes through node-postgres

T-002 applies D-03. pg-boss documents its Prisma adapter for Prisma 7 and `@prisma/adapter-pg`. The project keeps Prisma 6 and uses the approved node-postgres boundary for atomic writes. Pin pg-boss 12.40.1 and pg 8.23.1. The pg-boss release ships queue schema 48 and includes the `createQueue` security fix. [Adapter documentation](https://raw.githubusercontent.com/timgit/pg-boss/12.40.1/docs/api/adapters.md) · [pg-boss release](https://github.com/timgit/pg-boss/releases/tag/12.40.1)

The caller checks out one `PoolClient` and owns `BEGIN`, `COMMIT`, and `ROLLBACK`. `sendInTransaction` passes that client to the queue's per-operation database adapter. The caller inserts the application row with parameterized SQL on the same connection. A send that produces no job ID fails the operation so the caller can roll back. [Queue boundary](../../src/services/queue/transaction.ts) · [Node-postgres transaction documentation](https://node-postgres.com/features/transactions)

The proof uses an application pool capped at two connections and a queue pool capped at one for setup and inspection. The atomic path holds one application connection per transaction. T-004 sets runtime pool budgets and T-009 owns queue migration and role setup.

I-QUEUE uses PostgreSQL 17 and a generated pair of fixture schemas. It covers commit, deliberate rollback after enqueue, and two independent connections racing the same key. This is the database prerequisite for AC-21. T-207 and T-213 cover the product endpoint and browser behavior. [Integration spec](../../tests/integration/queue-transaction.test.ts)
