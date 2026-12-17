#!/usr/bin/env bash
set -euo pipefail

: "${JEEB_WEB_IMAGE:?Set JEEB_WEB_IMAGE to the built web target}"
: "${JEEB_WORKER_IMAGE:?Set JEEB_WORKER_IMAGE to the built worker target}"
export JEEB_WEB_PORT=33010
readonly project_prefix="jeeb-t012-$$-$RANDOM"
readonly origin="http://127.0.0.1:$JEEB_WEB_PORT"

compose() {
  docker compose --env-file /dev/null --project-name "$project" "$@"
}

sql() {
  compose exec -T db psql -X -U postgres -d app -v ON_ERROR_STOP=1 "$@"
}

verify_targets() {
  local version
  version="v$(tr -d '[:space:]' < .nvmrc)"
  for image in "$JEEB_WEB_IMAGE" "$JEEB_WORKER_IMAGE"; do
    test "$(docker run --rm "$image" node --version)" = "$version"
    docker run --rm "$image" sh -ec '
      test "$(id -u)" -ne 0
      test ! -e .env
      test ! -e .git
      test ! -e dev/legacy
      test ! -e tests/fixtures
      test ! -e node_modules/bcryptjs
    '
  done
  docker run --rm "$JEEB_WEB_IMAGE" sh -ec 'test -r server.js; test ! -e prisma/schema.prisma; test -w .next/cache'
  docker run --rm "$JEEB_WORKER_IMAGE" sh -ec '
    node --check dist/worker.js
    node --check dist/migrate.js
    test -x node_modules/.bin/prisma
    test -r prisma/schema.prisma
    test ! -e prisma/seed.ts
    test ! -e server.js
  '
}

verify_legacy_absence() {
  local route credential response_headers
  for route in /login /login/example /admin/users /admin/users/example; do
    for credential in '' 'session=ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff'; do
      response_headers="$(curl --silent --show-error --max-time 5 --output /dev/null \
        --dump-header - --header "Cookie: $credential" "$origin$route")"
      printf '%s\n' "$response_headers" | grep -Eq '^HTTP/[0-9.]+ 404([[:space:]]|$)'
      if printf '%s\n' "$response_headers" | grep -iq '^location:'; then
        printf 'Unexpected Location header on %s\n' "$route" >&2
        return 1
      fi
    done
  done
}

verify_ready() {
  local attempt html css_path css font_path id role service worker_log
  curl --fail --silent --show-error --retry 20 --retry-all-errors --retry-delay 1 --max-time 3 \
    "$origin/api/health/ready" | grep -F '"status":"healthy"'
  verify_legacy_absence
  curl -fsS "$origin/api/pilot/places" | grep -Fx '{"places":[]}'
  html="$(curl -fsS "$origin/")"
  css_path="$(printf '%s' "$html" | grep -oE '/_next/static/[^" <]+[.]css' | sed -n '1p')"
  css="$(curl -fsS "$origin$css_path")"
  test -n "$css"
  font_path="$(printf '%s\n%s' "$html" "$css" | grep -oE '/_next/static/[^" <)]+[.]woff2' | sed -n '1p')"
  test -n "$font_path"
  curl -fsS --output /dev/null "$origin$font_path"
  curl -fsS "$origin/robots.txt" | grep -F 'User-agent:'

  id="$(compose ps --all -q migrate)"
  test "$(docker inspect -f '{{.State.ExitCode}}' "$id")" = 0
  for attempt in {1..15}; do
    worker_log="$(compose logs --no-color worker)"
    [[ "$worker_log" == *'"event":"worker_started"'* ]] && break
    sleep 1
  done
  [[ "$worker_log" == *'"event":"worker_started"'* ]]
  for service in db worker migrate; do
    id="$(compose ps --all -q "$service")"
    test "$(docker inspect -f '{{len .HostConfig.PortBindings}}' "$id")" = 0
  done
  test "$(compose port web 3000)" = "127.0.0.1:$JEEB_WEB_PORT"

  test "$(sql -Atc 'SELECT version FROM pgboss.version')" = 48
  test "$(sql -Atc "SELECT NOT (has_table_privilege('jeeb_local_web', 'public.saved_pilot_plans', 'UPDATE') OR has_table_privilege('jeeb_local_worker', 'public.saved_pilot_plans', 'SELECT,INSERT,UPDATE,DELETE'))")" = t
  test "$(sql -Atc "SELECT has_column_privilege('jeeb_local_web', 'public.saved_pilot_plans', 'owner_session_id', 'UPDATE') AND has_column_privilege('jeeb_local_web', 'public.saved_pilot_plans', 'owner_account_id', 'UPDATE') AND NOT has_column_privilege('jeeb_local_web', 'public.saved_pilot_plans', 'title', 'UPDATE')")" = t
  test "$(sql -Atc "SELECT NOT (has_table_privilege('jeeb_local_web', 'public.pilot_accounts', 'UPDATE,DELETE') OR has_table_privilege('jeeb_local_worker', 'public.pilot_accounts', 'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('jeeb_local_worker', 'public.pilot_member_sessions', 'SELECT,INSERT,UPDATE,DELETE'))")" = t
  test "$(sql -Atc "SELECT has_column_privilege('jeeb_local_web', 'public.pilot_member_sessions', 'revoked_at', 'UPDATE') AND has_column_privilege('jeeb_local_web', 'public.pilot_member_sessions', 'last_seen_at', 'UPDATE') AND NOT has_column_privilege('jeeb_local_web', 'public.pilot_member_sessions', 'token_hash', 'UPDATE')")" = t
  test "$(sql -Atc "SELECT count(*) FROM public._prisma_migrations WHERE migration_name = '0001_init' AND finished_at IS NOT NULL")" = 1
  for role in jeeb_local_web jeeb_local_worker; do
    test "$(sql -Atc "SELECT NOT (has_schema_privilege('$role','public','CREATE') OR has_schema_privilege('$role','pgboss','CREATE') OR has_database_privilege('$role','app','CREATE,TEMPORARY'))")" = t
  done
}

restore_baseline() {
  sql < prisma/migrations/0001_init/migration.sql
  compose run --rm --no-deps -T \
    -e DATABASE_URL=postgresql://postgres:postgres@db:5432/app?schema=public \
    migrate node node_modules/prisma/build/index.js migrate resolve --schema prisma/schema.prisma --applied 0001_init
  sql <<'SQL'
INSERT INTO public.users (id, username, "passwordHash", "fullName", "updatedAt")
VALUES ('compose-baseline', 'compose-baseline', 'fixture-hash', 'Fixture', now());
SQL
}

verify_restart() (
  local jar guest_id replica_id enqueue_result job_id work_id attempt heartbeat
  local web_before worker_before web_after worker_after
  jar="$(mktemp)"
  trap 'rm -f -- "$jar"' EXIT

  test "$(curl --fail --silent --show-error --max-time 5 --output /dev/null --write-out '%{http_code}' \
    --request POST --header "Origin: http://localhost:$JEEB_WEB_PORT" --cookie-jar "$jar" \
    "$origin/api/session")" = 204
  grep -Fq 'jibplan_guest_dev' "$jar"
  guest_id="$(sql -Atc 'SELECT id FROM public.guest_sessions')"
  test -n "$guest_id"
  test "$(sql -Atc 'SELECT count(*) FROM public.guest_sessions')" = 1
  replica_id="$(sql -Atc 'SELECT replica_id FROM public.worker_heartbeat')"
  test -n "$replica_id"

  enqueue_result="$(compose run --rm --no-deps -T -e JEEB_SMOKE_MODE=enqueue migrate \
    node --input-type=module < tests/fixtures/foundation-queue.mjs)"
  read -r job_id work_id <<< "$enqueue_result"
  [[ "$job_id" =~ ^[0-9a-f-]{36}$ && "$work_id" =~ ^[0-9a-f-]{36}$ ]]

  web_before="$(docker inspect -f '{{.State.StartedAt}}' "$(compose ps -q web)")"
  worker_before="$(docker inspect -f '{{.State.StartedAt}}' "$(compose ps -q worker)")"
  compose restart web worker
  web_after="$(docker inspect -f '{{.State.StartedAt}}' "$(compose ps -q web)")"
  worker_after="$(docker inspect -f '{{.State.StartedAt}}' "$(compose ps -q worker)")"
  test "$web_before" != "$web_after"
  test "$worker_before" != "$worker_after"

  curl --fail --silent --show-error --retry 20 --retry-all-errors --retry-delay 1 --max-time 3 \
    --output /dev/null "$origin/api/health/ready"
  test "$(curl --fail --silent --show-error --max-time 5 --output /dev/null --write-out '%{http_code}' \
    --request POST --header "Origin: http://localhost:$JEEB_WEB_PORT" --cookie "$jar" \
    "$origin/api/session")" = 204
  test "$(sql -Atc 'SELECT id FROM public.guest_sessions')" = "$guest_id"
  curl -fsS --cookie "$jar" "$origin/api/pilot/saved" | grep -Fx '{"plans":[]}'

  for attempt in {1..15}; do
    heartbeat="$(sql -Atc "SELECT count(*) = 1 AND min(last_seen_at) >= '$worker_after'::timestamptz FROM public.worker_heartbeat")"
    [[ "$heartbeat" == t ]] && break
    sleep 1
  done
  test "$heartbeat" = t
  test "$(sql -Atc 'SELECT replica_id FROM public.worker_heartbeat')" = "$replica_id"

  compose run --rm --no-deps -T -e JEEB_SMOKE_MODE=consume \
    -e "JEEB_SMOKE_JOB_ID=$job_id" -e "JEEB_SMOKE_WORK_ID=$work_id" worker \
    node --input-type=module < tests/fixtures/foundation-queue.mjs
  printf '%s\n' 'Foundation restart preserved the guest session, worker heartbeat and fixture job.'
)

run_case() (
  local case_name="$1" project="$project_prefix-$1" id
  trap 'status=$?; if ((status)); then compose ps --all || true; compose logs --no-color || true; fi; compose down --volumes --remove-orphans; exit "$status"' EXIT
  compose config -q
  compose up -d --wait --wait-timeout 45 db

  case "$case_name" in
    clean)
      compose up -d --no-build
      verify_ready
      test "$(sql -Atc 'SELECT count(*) FROM public.users')" = 0
      verify_restart
      ;;
    upgrade)
      restore_baseline
      compose up -d --no-build
      verify_ready
      test "$(sql -Atc "SELECT id FROM public.users WHERE username = 'compose-baseline'")" = compose-baseline
      ;;
    failure)
      sql -c 'CREATE TABLE public.unrecorded_schema (id integer)'
      if compose up -d --no-build; then
        printf '%s\n' 'Expected migration failure to block the application services.' >&2
        exit 1
      fi
      id="$(compose ps --all -q migrate)"
      test "$(docker inspect -f '{{.State.ExitCode}}' "$id")" = 1
      test -z "$(compose ps --status running -q web worker)"
      test "$(sql -Atc "SELECT to_regclass('pgboss.version') IS NULL")" = t
      ;;
  esac
  printf 'Compose smoke passed for %s\n' "$case_name"
)

docker compose --env-file /dev/null -f docker-compose.yml -f docker-compose.db.yml config --format json |
  node -e '
    const { services } = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    const [port] = services.db.ports ?? [];
    if (port?.host_ip !== "127.0.0.1" || String(port?.published) !== "5432" || port?.target !== 5432) {
      throw new Error("The DB-only Compose override must bind PostgreSQL to loopback.");
    }
  '
verify_targets
run_case clean
run_case upgrade
run_case failure
