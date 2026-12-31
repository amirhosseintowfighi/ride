#!/usr/bin/env bash
# Runs the device checks on a booted Android emulator (CI: .github/workflows/android-emulator.yml).
#   emulator-check.sh <app-debug.apk> <basemap.pmtiles> <report dir> <screens|nav|ride|ride+nav>
# screens: the engine checks (M0) with a tiny fixture, then the real screens with the real pack
# (emulator-screens.sh). nav: a simulated ride (emulator-nav.sh).
# ride: recording, saving, export and SOS (emulator-ride.sh). Needs a database and storage from emulator-data.sh and the API's .env.
# Dev build + Metro on the host. The map and search checks run in airplane mode (Metro stays
# reachable through `adb reverse`, which does not use the emulator's network).
set -uo pipefail
apk="$(realpath "$1")" pack="$(realpath "$2")"
mkdir -p "$3" && out="$(realpath "$3")"
part="$4"
pkg=app.rekab.ride
cd "$(dirname "$0")/.."
. scripts/emulator-lib.sh

log "host: $(nproc) cores, $(df -h --output=avail . | tail -1 | tr -d ' ') disk free"
log "android $(adb shell getprop ro.build.version.release), $(adb shell getprop ro.product.cpu.abi)"
# a slow runner makes Android's own System UI "not respond"; that dialog would cover the app.
# Crashes of our app still fail the run: the screen or the check result never appears.
adb shell settings put global hide_error_dialogs 1
night no
adb install -r "$apk" >"$out/install.txt" 2>&1 || fail "install: $(tail -1 "$out/install.txt")"
adb push "$pack" /data/local/tmp/spike.pmtiles >/dev/null
adb shell "chmod 644 /data/local/tmp/spike.pmtiles; run-as $pkg mkdir -p files; run-as $pkg cp /data/local/tmp/spike.pmtiles files/spike.pmtiles" ||
  fail "copy pack"

(cd ../api && TILE_PROVIDER=pmtiles exec npx tsx --env-file=../../.env src/server.ts) >"$out/api.txt" 2>&1 &
server=$!
export EXPO_PUBLIC_API_URL=http://localhost:4000
CI=1 npx expo start --dev-client --port 8081 >"$out/metro.txt" 2>&1 &
metro=$!
trap 'kill $metro $server 2>/dev/null' EXIT
wait_for 60 api curl -sf localhost:4000/packs || fail "API did not start"
curl -s localhost:4000/packs | grep -q gilan-bbox || fail "the API lists no Gilan pack"
wait_for 90 metro curl -sf localhost:8081/status || fail "metro did not start"
bundle="$(curl -sf -H 'expo-platform: android' -H 'accept: application/expo+json,application/json' localhost:8081/ | grep -oE '"url":"[^"]+\.bundle[^"]*"' | head -1 | cut -d'"' -f4)"
log "bundle: $(curl -s -m 300 -o /dev/null -w '%{http_code} %{size_download} bytes in %{time_total}s' "$bundle")"
adb reverse tcp:8081 tcp:8081
adb reverse tcp:4000 tcp:4000

# for the eye only: the icon among the other apps, and the first moment of the app
adb shell input keyevent HOME && sleep 2
adb shell input swipe 540 1900 540 500 300 && sleep 3
shot 0-launcher
adb shell input keyevent HOME && sleep 1
(sleep 0.8 && adb exec-out screencap -p >"$out/0-splash.png") &
at="$!"
adb shell am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER "$pkg" >/dev/null 2>&1
wait "$at"
[[ -s $out/0-splash.png ]] && shown 0-splash
adb shell am force-stop "$pkg"

adb logcat -c
launch
wait_for 300 'sign-in screen' on_screen 'open-spike' || fail "sign-in screen did not appear"
sleep 3
shot 1-sign-in
adb logcat -d | grep -a NAVBAR | cut -c1-200
adb shell dumpsys window windows | sed -n '/Window #.*MainActivity}/,/Frames/p' | cut -c1-300
adb shell dumpsys window | grep -iE 'lightnav|appearance|navBarColor' | cut -c1-300
night yes
sleep 3
shot 1-sign-in-dark
adb logcat -d | grep -a NAVBAR | cut -c1-200
adb shell dumpsys window windows | sed -n '/Window #.*MainActivity}/,/Frames/p' | cut -c1-300
adb shell dumpsys window | grep -iE 'lightnav|appearance|navBarColor' | cut -c1-300
open_url 'rekab://gallery?theme=dark' && sleep 8
shot 1-gallery
fail "diagnosis only"

if [[ $part != screens ]]; then
  . scripts/emulator-signin.sh
  first=1
  for p in ${part//+/ }; do # "ride+nav" does both on one emulator
    ((first)) || back_online
    first=0
    . "scripts/emulator-$p.sh"
  done
  no_faults
  adb logcat -d >"$out/logcat.txt"
  log "all checks passed"
  exit 0
fi

adb shell cmd connectivity airplane-mode enable
sleep 3
adb shell ping -c1 -W2 8.8.8.8 >/dev/null 2>&1 && fail "still online in airplane mode"
log "airplane mode on"

run_checks() { # <auto> <screenshot> <expected check names...>
  local auto="$1" name="$2" missing=""
  shift 2
  open_url "rekab://spike?auto=$auto"
  for c in "$@"; do wait_for 150 "$c" logged "RIDE_CHECK $c " || missing+=" $c"; done
  sleep 2
  shot "$name"
  adb logcat -d | grep -o 'RIDE_CHECK.*' | sort -u | tee -a "$out/summary.txt"
  [[ -z $missing ]] || fail "no result for:$missing"
  local ink
  ink="$(label_ink "$name" 540x200+0+60)" # below the status bar, above the logo
  result label-pixels "$([[ $ink -ge 300 ]] && echo ok || echo FAIL)" "$ink"
  logged 'RIDE_CHECK [a-z0-9]* FAIL' && fail "a check failed"
  return 0
}
run_checks 1 2-checks rtl font fts map

log "killing the app, then starting it again (still in airplane mode)"
adb shell am force-stop "$pkg"
adb logcat -c
launch
wait_for 240 'sign-in screen after restart' on_screen 'open-spike' || fail "no sign-in screen after restart"
run_checks 2 3-after-restart rtl font fts map persist

adb shell cmd connectivity airplane-mode disable
. scripts/emulator-signin.sh
. scripts/emulator-routes.sh
. scripts/emulator-hazards.sh
. scripts/emulator-ads.sh
. scripts/emulator-screens.sh
. scripts/emulator-design.sh
. scripts/emulator-delete.sh
no_faults
adb logcat -d >"$out/logcat.txt"
log "all checks passed"
