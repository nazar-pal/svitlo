#!/bin/bash
# Opens a link to a sheet while the app is not running. The sheet has to open
# over the home screen, so that saving it has somewhere to return to.
set -euo pipefail
cd "$(dirname "$0")/../.."
. e2e/lib.sh

prepare_user cold-start-link
generator=$(sql -c "SELECT g.id FROM generators g
  JOIN organizations o ON o.id = g.organization_id
  JOIN \"user\" u ON u.id = o.admin_user_id WHERE u.email = '$email'")
step cold-start-link/open-the-link -e GENERATOR_ID="$generator"
echo 'Passed: the linked sheet opened over the home screen.'
