#!/bin/bash
# Puts a development app on the simulator that matches the native code of this
# checkout, and builds one only when no earlier build matches. The JavaScript is
# not part of the app: it comes from the app server.
#
#   e2e/dev-client.sh           build if needed, then install
#   e2e/dev-client.sh --check   only tell whether the installed app matches
#
# A build regenerates the ios folder from app.config.ts.
set -euo pipefail
cd "$(dirname "$0")/.."
. e2e/lib.sh

export EXPO_PUBLIC_APP_VARIANT=development
bundle_id=com.devnazar.svitlo.dev
device=$(simulator)

# The fingerprint covers what the native build is made from: the app config, the
# native packages and the patches. Left out, because they change without
# changing the build: the ios folder, and on top of the tool's default skips
# (57859) the package.json scripts (1024) and .gitignore (2048).
fingerprint=$(node_modules/.bin/fingerprint fingerprint:generate --platform ios \
  --ignore-path 'ios/**' --source-skips $((57859 | 1024 | 2048)) |
  node -pe 'JSON.parse(fs.readFileSync(0)).hash')
builds=.expo/e2e/dev-client
app=$builds/$fingerprint/SvitloDev.app

is_installed() {
  local installed
  installed=$(xcrun simctl get_app_container "$device" "$bundle_id" app 2>/dev/null) &&
    cmp -s "$installed/SvitloDev.debug.dylib" "$app/SvitloDev.debug.dylib"
}

if [ "${1:-}" = --check ]; then
  is_installed ||
    die 'The app on the simulator was not built from the native code of this checkout. Run: bun run e2e:app'
  exit
fi

if [ ! -d "$app" ]; then
  EXPO_NO_GIT_STATUS=1 bunx expo prebuild --clean --platform ios
  bunx expo run:ios --no-bundler --device generic --output "$builds/$fingerprint"
  # Keep this build and the one before it.
  ls -t "$builds" | tail -n +3 | while read -r old; do rm -rf "${builds:?}/$old"; done
fi
is_installed || xcrun simctl install "$device" "$app"
echo "The development app on $device matches this checkout."
