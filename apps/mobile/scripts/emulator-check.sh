#!/usr/bin/env bash
# Runs the device checks on a booted Android emulator (CI: .github/workflows/android-emulator.yml).
#   emulator-check.sh <app-debug.apk> <basemap.pmtiles> <report dir>
# Dev build + Metro on the host. The map and search checks run in airplane mode (Metro stays
# reachable through `adb reverse`, which does not use the emulator's network).
set -uo pipefail
apk="$(realpath "$1")" pack="$(realpath "$2")"
mkdir -p "$3" && out="$(realpath "$3")"
pkg=app.rekab.ride
cd "$(dirname "$0")/.."
log() { echo "[$(date +%T)] $*" | tee -a "$out/summary.txt"; }
# Evidence also goes to the job log: artifacts aren't always reachable, and a log line always is.
shot() {
  adb exec-out screencap -p >"$out/$1.png"
  if command -v convert >/dev/null; then
    convert "$out/$1.png" -resize 540x -quality 60 "$out/$1.jpg"
    echo "IMG-BEGIN $1"
    base64 -w 200 "$out/$1.jpg"
    echo "IMG-END $1"
  fi
}
fail() {
  log "FAIL: $*"
  shot failure
  adb logcat -d >"$out/logcat.txt"
  echo "--- on screen"
  adb exec-out uiautomator dump /dev/tty 2>/dev/null | grep -oE '(text|resource-id)="[^"]+"' | sort -u | head -40
  echo "--- activity"
  adb shell dumpsys activity activities | grep -m3 -E 'ResumedActivity|topResumed'
  echo "--- app log"
  grep -E "ReactNative|DevLauncher| E AndroidRuntime|RIDE_CHECK|$pkg|Mbgl|ANR in" "$out/logcat.txt" | grep -v AppsFilter | tail -60 | cut -c1-300
  echo "--- am / metro"
  cat "$out/am.txt"
  tail -15 "$out/metro.txt"
  exit 1
}
# wait_for <seconds> <what> <command...>
wait_for() {
  local end=$((SECONDS + $1)) what="$2"
  shift 2
  until "$@" >/dev/null 2>&1; do
    ((SECONDS < end)) || return 1
    sleep 2
  done
  log "ready: $what"
}
# testIDs show up as resource-id; matching them avoids any encoding trouble with Persian text
on_screen() { adb exec-out uiautomator dump /dev/tty 2>/dev/null | grep -q "$1"; }
# MapLibre reports labels as rendered even when the GPU draws nothing, so count near-black pixels in
# the map area (below the status bar, above the logo). Roads, land and water are all lighter.
label_ink() {
  convert "$out/$1.png" -resize 540x -crop 540x200+0+60 +repage -colorspace Gray \
    -threshold 25% -negate -format '%[fx:int(mean*w*h)]' info:
}
logged() { adb logcat -d | grep -q "$1"; }
open_url() { adb shell "am start -W -a android.intent.action.VIEW -d '$1' $pkg" >>"$out/am.txt" 2>&1; }
# disableOnboarding only skips the dev menu's intro; the menu itself opens over the app unless told not to
launch() { open_url 'exp+ride://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081&disableOnboarding=1&__expo_disable_auto_launch=1&__expo_disable_fab=1'; }

log "host: $(nproc) cores, $(df -h --output=avail . | tail -1 | tr -d ' ') disk free"
log "android $(adb shell getprop ro.build.version.release), $(adb shell getprop ro.product.cpu.abi)"
# a slow runner makes Android's own System UI "not respond"; that dialog would cover the app.
# Crashes of our app still fail the run: the screen or the check result never appears.
adb shell settings put global hide_error_dialogs 1
adb install -r "$apk" >"$out/install.txt" 2>&1 || fail "install: $(tail -1 "$out/install.txt")"
adb push "$pack" /data/local/tmp/spike.pmtiles >/dev/null
adb shell "chmod 644 /data/local/tmp/spike.pmtiles; run-as $pkg mkdir -p files; run-as $pkg cp /data/local/tmp/spike.pmtiles files/spike.pmtiles" ||
  fail "copy pack"

(cd ../api && exec npx tsx scripts/serve-test-pack.ts 4000) >"$out/pack-server.txt" 2>&1 &
server=$!
export EXPO_PUBLIC_API_URL=http://localhost:4000
CI=1 npx expo start --dev-client --port 8081 >"$out/metro.txt" 2>&1 &
metro=$!
trap 'kill $metro $server 2>/dev/null' EXIT
wait_for 60 'pack server' curl -sf localhost:4000/packs || fail "pack server did not start"
wait_for 90 metro curl -sf localhost:8081/status || fail "metro did not start"
bundle="$(curl -sf -H 'expo-platform: android' -H 'accept: application/expo+json,application/json' localhost:8081/ | grep -oE '"url":"[^"]+\.bundle[^"]*"' | head -1 | cut -d'"' -f4)"
log "bundle: $(curl -s -m 300 -o /dev/null -w '%{http_code} %{size_download} bytes in %{time_total}s' "$bundle")"
adb reverse tcp:8081 tcp:8081
adb reverse tcp:4000 tcp:4000

adb logcat -c
launch
wait_for 300 'sign-in screen' on_screen 'open-spike' || fail "sign-in screen did not appear"
sleep 3
shot 1-sign-in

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
  ink="$(label_ink "$name")"
  echo "RIDE_CHECK label-pixels $([[ $ink -ge 300 ]] && echo ok || echo FAIL) $ink" | tee -a "$out/summary.txt"
  if [[ $ink -lt 300 ]]; then
    adb shell input swipe 500 500 700 600 500
    sleep 6
    shot "$name-after-pan"
    log "label pixels after a pan: $(label_ink "$name-after-pan")"
    adb logcat -d | grep -iE 'mbgl|maplibre|emugl|GLES|OpenGL' | grep -v AppsFilter | cut -c1-220 | sort -u -k6 | head -40
    fail "the map draws no labels"
  fi
  logged 'RIDE_CHECK [a-z0-9]* FAIL' && fail "a check failed"
  return 0
}
run_checks 1 2-checks rtl font fts pack sha256 map

log "killing the app, then starting it again (still in airplane mode)"
adb shell am force-stop "$pkg"
adb logcat -c
launch
wait_for 240 'sign-in screen after restart' on_screen 'open-spike' || fail "no sign-in screen after restart"
run_checks 2 3-after-restart rtl font fts pack sha256 map persist
adb logcat -d >"$out/logcat.txt"
log "all checks passed"
