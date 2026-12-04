import type { PoolClient } from 'pg';
import type { PgBoss } from 'pg-boss';

/** Use the checked-out client that already holds the application transaction. */
export async function sendInTransaction(
  boss: Pick<PgBoss, 'send'>,
  client: PoolClient,
  queue: string,
  payload: object,
): Promise<string> {
  const jobId = await boss.send(queue, payload, {
    db: { executeSql: (text, values) => client.query(text, values) },
  });
  if (!jobId) throw new Error('Queue did not insert the job.');
  return jobId;
}
