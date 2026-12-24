#!/bin/bash
# Runs the scenarios in e2e/scenarios: checks that need a fault in the backend,
# which a Maestro flow cannot cause on its own.
#
#   e2e/scenarios.sh                  all of them
#   e2e/scenarios.sh refused-write    the ones named
#
# They need what the flows need, see .maestro/README.md. They pause and change
# parts of the local backend, so run nothing else against it at the same time.
set -euo pipefail
cd "$(dirname "$0")/.."
. e2e/lib.sh

all=$(ls e2e/scenarios | sed 's/\.sh$//')
names=("$@")
[ ${#names[@]} -gt 0 ] || read -r -d '' -a names <<<"$all" || true
for name in "${names[@]}"; do
  [ -f "e2e/scenarios/$name.sh" ] ||
    die "No scenario is called $name. There are: $(tr '\n' ' ' <<<"$all")"
done

e2e/dev-client.sh --check
require_local_server
failed=()
# Maestro exits normally on Ctrl-C, so without this the next scenario would start.
trap 'exit 130' INT
for name in "${names[@]}"; do
  echo "== $name"
  bash "e2e/scenarios/$name.sh" || failed+=("$name")
done
[ ${#failed[@]} = 0 ] || die "Failed: ${failed[*]}"
echo 'All scenarios passed.'
