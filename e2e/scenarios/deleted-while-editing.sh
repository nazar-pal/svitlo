#!/bin/bash
# Deletes a maintenance record on the server while its edit sheet is open. The
# sheet has to keep what the user typed, and saving has to say the record is gone.
set -euo pipefail
cd "$(dirname "$0")/../.."
. e2e/lib.sh

records() {
  sql_is "$1" "SELECT count(*) FROM maintenance_records r
    JOIN \"user\" u ON u.id = r.performed_by_user_id WHERE u.email = '$email'"
}

prepare_user deleted-while-editing
step deleted-while-editing/open-the-edit-sheet
wait_until 60 records 1 || die 'The maintenance record did not reach the server.'
sql -c "DELETE FROM maintenance_records r USING \"user\" u
  WHERE u.id = r.performed_by_user_id AND u.email = '$email'"
# The open sheet shows no sign of the delete arriving, so give sync time.
sleep 10
step deleted-while-editing/save
echo 'Passed: the sheet kept the typed text and reported the missing record.'
