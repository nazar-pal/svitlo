#!/bin/bash
# Freezes the database connection while a change is being uploaded, then signs
# out. The upload has to be cancelled: waiting for it would end in the app
# deleting its database file and restarting.
set -euo pipefail
cd "$(dirname "$0")/../.."
. e2e/lib.sh

trap 'compose unpause neon-proxy 2>/dev/null || true' EXIT

prepare_user stalled-sign-out
compose pause neon-proxy
step stalled-sign-out/sign-out
echo 'Passed: signing out did not wait for the stalled upload.'
