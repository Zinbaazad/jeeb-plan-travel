import { once } from 'node:events';
import { hostname } from 'node:os';
import { PgBoss, type Db } from 'pg-boss';
import { loadWorkerEnv, RuntimeEnvError } from '@/runtime/env';
import { createPostgresPool } from '@/runtime/pg';
import { startHeartbeat } from '@/worker/heartbeat';

const GRACEFUL_STOP_MS = 10_000;
const SHUTDOWN_LIMIT_MS = GRACEFUL_STOP_MS + 5_000;

export function createWorker(db: Db): PgBoss {
  return new PgBoss({
    db,
    migrate: false,
    createSchema: false,
    schedule: false,
    supervise: false,
    registerInstance: false,
    useListenNotify: false,
  });
}

export async function runWorker(
  boss: Pick<PgBoss, 'start' | 'stop'>,
  signal: AbortSignal,
  onStarted: () => void | Promise<void>,
): Promise<void> {
  if (signal.aborted) return;

  try {
    await boss.start();
    if (!signal.aborted) await onStarted();
    if (!signal.aborted) await once(signal, 'abort');
  } finally {
    await boss.stop({ graceful: true, timeout: GRACEFUL_STOP_MS });
  }
}

async function main(): Promise<void> {
  const config = loadWorkerEnv();
  const pool = createPostgresPool(config);
  pool.on('error', () => console.error(JSON.stringify({ error_code: 'WORKER_DB_ERROR' })));
  const shutdown = new AbortController();
  let stopHeartbeat: (() => Promise<void>) | undefined;
  let deadline: NodeJS.Timeout | undefined;
  const requestShutdown = () => {
    if (shutdown.signal.aborted) return;
    deadline = setTimeout(() => {
      console.error(JSON.stringify({ error_code: 'WORKER_STOP_TIMEOUT' }));
      process.exit(1);
    }, SHUTDOWN_LIMIT_MS).unref();
    shutdown.abort();
  };

  process.on('SIGTERM', requestShutdown);
  process.on('SIGINT', requestShutdown);
  try {
    const boss = createWorker({ executeSql: (text, values) => pool.query(text, values) });
    boss.on('error', () => console.error(JSON.stringify({ error_code: 'WORKER_QUEUE_ERROR' })));
    await runWorker(boss, shutdown.signal, async () => {
      stopHeartbeat = await startHeartbeat(
        pool,
        config.databaseUrl,
        config.replicaId ?? hostname(),
        () => console.error(JSON.stringify({ error_code: 'WORKER_HEARTBEAT_ERROR' })),
      );
      if (!shutdown.signal.aborted) console.log(JSON.stringify({ event: 'worker_started' }));
    });
  } finally {
    try {
      await stopHeartbeat?.();
    } finally {
      try {
        await pool.end();
      } finally {
        clearTimeout(deadline);
        process.off('SIGTERM', requestShutdown);
        process.off('SIGINT', requestShutdown);
      }
    }
  }
  console.log(JSON.stringify({ event: 'worker_stopped' }));
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    const message = error instanceof RuntimeEnvError ? error.message : undefined;
    console.error(JSON.stringify({ error_code: 'WORKER_FAILED', message }));
    process.exitCode = 1;
  }
}
