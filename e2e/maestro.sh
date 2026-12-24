#!/bin/bash
# Runs the Maestro version the flows were written for and downloads it on first
# use, so nothing has to be installed by hand. Needs Java 17 or later.
set -euo pipefail

version=2.14.0
sha256=8ec4d45b57d8fe1cabac5063fba93fe8badd1b0768a01918be2c192b28b96500
home="${XDG_CACHE_HOME:-$HOME/.cache}/svitlo/maestro-$version"

if [ ! -x "$home/maestro/bin/maestro" ]; then
  # macOS has a java command even when no Java is installed, so run it.
  java -version >/dev/null 2>&1 || { echo 'Maestro needs Java 17 or later.' >&2; exit 1; }
  echo "Downloading Maestro $version to $home" >&2
  mkdir -p "$home"
  curl -fL --progress-bar -o "$home/maestro.zip" \
    "https://github.com/mobile-dev-inc/Maestro/releases/download/cli-$version/maestro.zip"
  echo "$sha256  $home/maestro.zip" | shasum -a 256 -c - >/dev/null ||
    { echo 'The Maestro download does not match the expected checksum.' >&2; exit 1; }
  unzip -q -o "$home/maestro.zip" -d "$home"
  rm "$home/maestro.zip"
fi

# Maestro reports usage to its makers unless told not to.
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true
exec "$home/maestro/bin/maestro" "$@"
