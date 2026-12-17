import { Pool } from 'pg';
import { migrate } from './dist/migrate.js';

try {
  const url = URL.parse(process.env.MIGRATION_DATABASE_URL ?? '');
  if (
    process.env.APP_ENV !== 'development' ||
    url?.hostname !== 'db' ||
    url.pathname !== '/app' ||
    [...url.searchParams.keys()].some((key) => key !== 'schema')
  ) {
    throw new Error('The local Compose migrator requires its fixture database.');
  }

  const versions = await migrate();
  const pool = new Pool({
    connectionString: url.toString(),
    max: 1,
    connectionTimeoutMillis: 5000,
  });
  try {
    await pool.query(`
    DO $local$
    BEGIN
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'jeeb_local_web') THEN
        CREATE ROLE jeeb_local_web LOGIN PASSWORD 'jeeb_local_web';
      END IF;
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'jeeb_local_worker') THEN
        CREATE ROLE jeeb_local_worker LOGIN PASSWORD 'jeeb_local_worker';
      END IF;
    END;
    $local$;

    REVOKE CREATE, TEMPORARY ON DATABASE app FROM PUBLIC;
    REVOKE CREATE ON SCHEMA public, pgboss FROM PUBLIC;
    GRANT USAGE ON SCHEMA public, pgboss TO jeeb_local_web, jeeb_local_worker;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO jeeb_local_web;
    REVOKE INSERT, UPDATE, DELETE ON public._prisma_migrations FROM jeeb_local_web;
    REVOKE INSERT, UPDATE, DELETE ON public.admin_users FROM jeeb_local_web;
    REVOKE UPDATE, DELETE ON public.admin_audit_log FROM jeeb_local_web;
    REVOKE UPDATE ON public.saved_pilot_plans FROM jeeb_local_web;
    GRANT UPDATE (owner_session_id, owner_account_id) ON public.saved_pilot_plans TO jeeb_local_web;
    REVOKE UPDATE, DELETE ON public.pilot_accounts FROM jeeb_local_web;
    REVOKE UPDATE, DELETE ON public.pilot_member_sessions FROM jeeb_local_web;
    GRANT UPDATE (last_seen_at, revoked_at) ON public.pilot_member_sessions TO jeeb_local_web;
    GRANT SELECT ON pgboss.version TO jeeb_local_web;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA pgboss TO jeeb_local_worker;

    DO $heartbeat$
    BEGIN
      IF to_regclass('public.worker_heartbeat') IS NOT NULL THEN
        REVOKE ALL ON public.worker_heartbeat FROM jeeb_local_web;
        GRANT SELECT, INSERT, UPDATE ON public.worker_heartbeat TO jeeb_local_worker;
      END IF;
    END;
    $heartbeat$;
    `);
  } finally {
    await pool.end();
  }
  console.log(JSON.stringify({ event: 'migration_completed', ...versions }));
} catch {
  console.error(JSON.stringify({ error_code: 'COMPOSE_MIGRATION_FAILED' }));
  process.exitCode = 1;
}
