#!/bin/bash
# Takes the local database away while the app is in use and checks that nothing
# the user did is lost. Needs the e2e backend, `bun run e2e:dev` and a simulator.
# Extra arguments go to maestro, for example: --device <simulator id>
set -euo pipefail
cd "$(dirname "$0")/.."

compose() { docker compose -f e2e/backend/compose.yaml "$@"; }
email="e2e-outage-$(date +%s)@test.svitlo.app"
flow() {
  local file=$1
  shift
  maestro "$@" test -e METRO_PORT="${METRO_PORT:-8081}" \
    -e E2E_TEST_PASSWORD='TestPass123!' -e OUTAGE_EMAIL="$email" \
    ".maestro/outage/$file"
}
stored_runs() {
  compose exec -T postgres psql -U postgres -d main -Atc \
    "SELECT count(*) FROM generator_sessions s JOIN \"user\" u ON u.id = s.started_by_user_id
     WHERE u.email = '$email' AND s.stopped_at IS NOT NULL"
}
trap 'compose start neon-proxy' EXIT

flow 1-prepare.yaml "$@"
compose stop neon-proxy
flow 2-work-during-outage.yaml "$@"
[ "$(stored_runs)" = 0 ] || { echo 'The outage did not take effect.'; exit 1; }
compose start neon-proxy

for _ in $(seq 1 60); do
  [ "$(stored_runs)" = 1 ] && break
  sleep 1
done
[ "$(stored_runs)" = 1 ] || { echo 'The run made during the outage was lost.'; exit 1; }
flow 3-after-recovery.yaml "$@"
echo 'Passed: the run made during the outage was saved.'
