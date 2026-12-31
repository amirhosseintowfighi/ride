#!/usr/bin/env bash
# The test app for phones as it will be published, on an emulator, against a running
# `pnpm preview:serve` (.github/workflows/preview-release.yml). A released build: no Metro.
#   emulator-preview.sh <rekab-….apk> <report dir>
set -uo pipefail
apk="$(realpath "$1")"
mkdir -p "$2" && out="$(realpath "$2")"
pkg=app.rekab.ride region=gilan-bbox
cd "$(dirname "$0")/.."
. scripts/emulator-lib.sh
: >"$out/am.txt" >"$out/metro.txt"
launch() { adb shell am start -W -n "$pkg/.MainActivity" >>"$out/am.txt" 2>&1; }
marks() { grep -o '"preview-mark"' <<<"$(dump)" | wc -l; }

adb shell settings put global hide_error_dialogs 1
night no
adb install "$apk" >"$out/install.txt" 2>&1 || fail "install: $(tail -1 "$out/install.txt")"
log "$(adb shell dumpsys package $pkg | grep -E 'versionName|versionCode' | tr -s ' \n' ' ')"
adb logcat -c
launch
wait_for 120 'sign-in screen' on_screen server-input || fail "no sign-in screen with «آدرس سرور»"
shot 1-sign-in
[[ $(marks) -ge 1 ]] || fail "the test build does not say what it is"
tap server-save # the default address: this host, over plain HTTP
wait_for 20 'connection test' on_screen 'وصل شد' || fail "the app does not reach the server"
result server ok "http://10.0.2.2:4000 answers over plain HTTP"

type_into phone-input 09000000000
tap phone-submit
# the countdown on that screen can hide it from uiautomator for up to 60 s
wait_for 100 'sample code' on_screen preview-code || fail "the code is not on the screen"
code="$(dump | python3 -c '
import re, sys
m = re.search("کد نمایشی: ([۰-۹]{6})", sys.stdin.read())
print("".join(str("۰۱۲۳۴۵۶۷۸۹".index(c)) for c in m[1]) if m else "")')"
shot 2-code
[[ ${#code} == 6 ]] || fail "no code in the note"
type_into code-input "$code"
tap code-submit
wait_for 60 'safety notice' on_screen accept-notice || fail "no safety notice"
tap accept-notice
wait_for 60 'the profile' on_screen contact-name-0 || scroll_down 900
type_into contact-name-0 Ali
type_into contact-phone-0 09000000001
tap profile-save
tap garage-done
wait_for 60 'home screen' on_screen open-sos || fail "no home screen"
shot 3-home
result sign-in ok "demo account, code from the screen"

tap open-packs
tap "download-$region"
wait_for 240 'pack installed' on_screen "show-$region" || fail "the pack was not installed"
result download ok "the maps of Gilan, checked and installed"

adb shell input keyevent 4 && sleep 2
tap open-trips
tap 'trip-[0-9a-f-]{36}'
wait_for 30 'sample trip' on_screen trip-difficulty || scroll_down 900
seen=0
for _ in {1..12}; do
  n="$(marks)" && ((n > seen)) && seen=$n
  on_screen weather-score && on_screen preview-mark && weather=yes && break
  scroll_down 900 && sleep 1
done
shot 4-trip
result trip-marks "$([[ $seen -ge 1 && ${weather:-} ]] && echo ok || echo FAIL)" "the sample trip is marked as made up, down to the weather"

log "no network from here on"
adb shell cmd connectivity airplane-mode enable
open_url 'rekab://map?q=%D9%85%D8%A7%D8%B3%D9%88%D9%84%D9%87' # ماسوله
wait_for 60 'search results' on_screen 'hit-node/' || fail "«ماسوله» not found without a network"
hide_keyboard
shot 5-search
tap 'hit-[0-9a-f]{8}-[0-9a-f-]+'
wait_for 30 'place card' on_screen place-card || fail "no place card"
sleep 6
shot 6-place
ink="$(label_ink 6-place 540x300+0+300)"
result map-labels "$([[ $ink -ge 100 ]] && echo ok || echo FAIL)" "$ink label pixels in a released build, offline"
open_url 'rekab://map?q=%D8%B1%DA%A9%D8%A7%D8%A8' # رکاب
wait_for 60 'sponsored sample' on_screen sponsored-mark || fail "the sample place has no «سپانسری»"
shot 7-sponsored
result sponsored ok "the sample place says «سپانسری»"

errors="$(adb logcat -d | grep -E ' E Mbgl|MapLibre Native \[ERROR|FATAL EXCEPTION|E ReactNativeJS' | cut -c1-300 | sort -u -k6)"
result errors "$([[ -z $errors ]] && echo ok || echo FAIL)" "${errors:-none logged}"
adb logcat -d >"$out/logcat.txt"
log "all checks passed"
