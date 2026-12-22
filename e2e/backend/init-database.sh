#!/bin/bash
# Runs once, when the empty container database is first created.
set -euo pipefail

for migration in /migrations/*.sql; do
  psql -v ON_ERROR_STOP=1 -U postgres -d main -q -f "$migration"
done

psql -v ON_ERROR_STOP=1 -U postgres -d main -c 'CREATE PUBLICATION powersync FOR ALL TABLES'
psql -v ON_ERROR_STOP=1 -U postgres -c 'CREATE DATABASE powersync_storage'
