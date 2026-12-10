import type { Pool } from 'pg';
import { quotedApplicationSchema } from '@/runtime/pg';

const HEARTBEAT_INTERVAL_MS = 15_000;
const HEARTBEAT_QUERY_TIMEOUT_MS = 1_000;

export async function startHeartbeat(
  pool: Pick<Pool, 'query'>,
  databaseUrl: string,
  replicaId: string,
  onError: () => void,
): Promise<() => Promise<void>> {
  const schema = quotedApplicationSchema(databaseUrl);
  const query = {
    text: `INSERT INTO ${schema}.worker_heartbeat (replica_id, last_seen_at)
      VALUES ($1, clock_timestamp())
      ON CONFLICT (replica_id) DO UPDATE SET last_seen_at = EXCLUDED.last_seen_at`,
    values: [replicaId],
    query_timeout: HEARTBEAT_QUERY_TIMEOUT_MS,
  };
  await pool.query(query);

  let pending: Promise<unknown> | undefined;
  const timer = setInterval(() => {
    pending ??= pool
      .query(query)
      .catch(onError)
      .finally(() => {
        pending = undefined;
      });
  }, HEARTBEAT_INTERVAL_MS).unref();

  return async () => {
    clearInterval(timer);
    await pending;
  };
}
