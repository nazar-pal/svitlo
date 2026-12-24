#!/bin/bash
# Runs Maestro flows on one simulator, one after another, and runs each failed
# flow a second time: a busy machine is slow to deliver the first bundle and
# loses typed characters. The arguments go to `maestro test`, for example:
#   e2e/run-flows.sh .maestro/flows/auth
set -euo pipefail
cd "$(dirname "$0")/.."
. e2e/lib.sh

e2e/dev-client.sh --check
require_local_server
warn_if_busy

report=$(mktemp -d)/report.xml
maestro_test --format junit --output "$report" "$@" && exit
[ -f "$report" ] || die 'Maestro stopped before it ran a flow.'

failed=()
while read -r name; do
  failed+=("$(find .maestro/flows -name "$name.yaml")")
done < <(node -e '
  const report = fs.readFileSync(process.argv[1], "utf8")
  for (const [testcase, name] of report.matchAll(/<testcase[^>]*\bname="([^"]*)"[^>]*?(?:\/>|>[^]*?<\/testcase>)/g))
    if (testcase.includes("<failure")) console.log(name)
' "$report")
[ ${#failed[@]} -gt 0 ] || die 'Maestro failed, but its report names no failed flow.'

echo "Running the failed flows again: ${failed[*]}"
maestro_test "${failed[@]}"
echo "Passed on the second run only: ${failed[*]}"
