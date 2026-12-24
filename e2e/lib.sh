# shellcheck shell=bash
# Shared by the e2e scripts, which source it from the project root.

die() {
  echo "$*" >&2
  exit 1
}

# The simulator to drive: E2E_DEVICE, or the booted one when there is only one.
simulator() {
  if [ -n "${E2E_DEVICE:-}" ]; then
    echo "$E2E_DEVICE"
    return
  fi
  local booted
  booted=$(xcrun simctl list devices booted | grep -Eo '[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}' || true)
  [ "$(grep -c . <<<"$booted")" = 1 ] ||
    die 'Boot one simulator, or set E2E_DEVICE to the id of the one to use (xcrun simctl list devices booted).'
  echo "$booted"
}

# Stops the script unless the app server the flows open was started by
# `bun run e2e:dev`, because the flows create users and delete accounts. Only
# that command gives the server the local DATABASE_URL when it starts. The
# environment of the server may hold secrets, so it must never be printed.
require_local_server() {
  local port=${METRO_PORT:-8081} database pids pid server
  database=$(grep '^DATABASE_URL=' e2e/backend/local.env)
  pids=$(lsof -ti "tcp:$port" -sTCP:LISTEN || true)
  [ -n "$pids" ] || die "No app server runs on port $port. Start it with: bun run e2e:dev"
  for pid in $pids; do
    server=$(ps eww -o command= -p "$pid" || true)
    [[ " $server " == *" $database "* ]] ||
      die "The server on port $port does not use the local backend. Stop it, or choose another port with METRO_PORT, then run: bun run e2e:dev"
  done
}

compose() { docker compose -f e2e/backend/compose.yaml "$@"; }

# Runs SQL from the arguments (-c '...') or from standard input on the local database.
sql() { compose exec -T postgres psql -U postgres -d main -v ON_ERROR_STOP=1 -Atq "$@"; }

# maestro_test <maestro test arguments>
maestro_test() {
  local device
  device=$(simulator)
  e2e/maestro.sh --device "$device" test -e METRO_PORT="${METRO_PORT:-8081}" "$@"
}

# wait_until <seconds> <command>: tries the command once a second until it succeeds.
wait_until() {
  local seconds=$1
  shift
  for _ in $(seq 1 "$seconds"); do
    "$@" && return
    sleep 1
  done
  return 1
}

# sql_is <value> <query>: whether the query returns the value.
sql_is() { [ "$(sql -c "$2")" = "$1" ]; }

# step <scenario>/<part> [maestro test arguments]: runs one part of a scenario.
step() {
  local part=$1
  shift
  maestro_test -e E2E_EMAIL="$email" "$@" ".maestro/scenarios/$part.yaml"
}

# prepare_user <scenario>: signs up a new user on the simulator, creates a
# generator and waits until the server has it. Sets $email.
prepare_user() {
  email="e2e-$1-$(date +%s)@test.svitlo.app"
  step prepare
  wait_until 60 sql_is 1 "SELECT count(*) FROM generators g
    JOIN organizations o ON o.id = g.organization_id
    JOIN \"user\" u ON u.id = o.admin_user_id WHERE u.email = '$email'" ||
    die 'The new generator did not reach the server.'
}

# A machine this busy makes flows time out and lose typed characters.
warn_if_busy() {
  local load cores
  load=$(sysctl -n vm.loadavg | awk '{ print int($2) }')
  cores=$(sysctl -n hw.ncpu)
  [ "$load" -le $((cores * 4)) ] ||
    echo "Warning: the load average is $load on $cores processors, so flows may fail for no fault of the app." >&2
}
