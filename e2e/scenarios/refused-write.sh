#!/bin/bash
# Makes the database refuse new runs and checks that the app tells the user
# which run was not saved, and when it took place.
set -euo pipefail
cd "$(dirname "$0")/../.."
. e2e/lib.sh

accept_runs() {
  sql -c 'DROP TRIGGER IF EXISTS e2e_refuse_runs ON generator_sessions;
    DROP FUNCTION IF EXISTS e2e_refuse_runs()'
}
trap accept_runs EXIT

prepare_user refused-write
accept_runs
sql <<'SQL'
CREATE FUNCTION e2e_refuse_runs() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'refused by the e2e scenario' USING ERRCODE = 'P0001'; END
$$ LANGUAGE plpgsql;
CREATE TRIGGER e2e_refuse_runs BEFORE INSERT ON generator_sessions
  FOR EACH ROW EXECUTE FUNCTION e2e_refuse_runs();
SQL
step refused-write/log-a-run
echo 'Passed: the refused run is listed with its generator and time.'
