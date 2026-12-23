#!/bin/bash
# Takes the database away while the app is in use and checks that nothing the
# user did is lost.
set -euo pipefail
cd "$(dirname "$0")/../.."
. e2e/lib.sh

stored_runs() {
  sql_is "$1" "SELECT count(*) FROM generator_sessions s
    JOIN \"user\" u ON u.id = s.started_by_user_id
    WHERE u.email = '$email' AND s.stopped_at IS NOT NULL"
}
trap 'compose start neon-proxy' EXIT

prepare_user outage
compose stop neon-proxy
step outage/work-during-outage
stored_runs 0 || die 'The outage did not take effect.'
compose start neon-proxy
wait_until 60 stored_runs 1 || die 'The run made during the outage was lost.'
step outage/after-recovery
echo 'Passed: the run made during the outage was saved.'
