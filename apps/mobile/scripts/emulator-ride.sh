# Recording on the emulator: the foreground service with a simulated ride (app in the background, then
# killed), the saved ride, GPX and picture, a fill-up, and SOS without a network.
# Sourced by emulator-check.sh after emulator-signin.sh.
adb shell pm grant "$pkg" android.permission.ACCESS_COARSE_LOCATION
adb shell pm grant "$pkg" android.permission.ACCESS_FINE_LOCATION
adb shell pm grant "$pkg" android.permission.POST_NOTIFICATIONS
in_app() { adb shell "run-as $pkg sh -c '$1'" </dev/null; } # not exec-out: there this gave nothing
fixes() { in_app 'cat files/rides/*.log' | grep -c '^F '; }
to_end() { for _ in 1 2 3 4; do scroll_down 1300; done; sleep 1; }
gps() { # <stand|leg> <n>
  kill "${feed:-}" 2>/dev/null
  python3 scripts/emulator-ride.py "$1" "$2" &
  feed=$!
}

# Without GPS the screen stands still, so uiautomator answers; with GPS the clock ticks and it doesn't.
# The buttons are always at the same place once the screen is scrolled to its end.
adb shell cmd location set-location-enabled false
open_url 'rekab://battery'
wait_for 60 'battery guide' on_screen battery-mine || fail "no battery guide"
layout "battery guide"
shot ride-0a-battery
open_url 'rekab://crash' # only the screen: a crash itself can't be tried here
sleep 3
shot ride-0b-crash
wait_for 60 'SOS after the countdown' on_screen sos-screen || fail "the crash countdown did not end on the SOS screen"
result crash-countdown ok "unanswered, it opens SOS"
open_url 'rekab://ride'
wait_for 60 'ride start' on_screen ride-start || fail "no screen to start a ride"
layout "ride start"
shot_both ride-1-start
tap ride-start
wait_for 30 'recording, no GPS yet' on_screen ride-waiting || fail "the recording did not start"
layout "recording"
shot ride-2-waiting
to_end
pause_at="$(centre ride-pause)" && finish_at="$(centre ride-finish)" || fail "no pause or finish button"
layout "recording, lower half"

adb shell cmd location set-location-enabled true
gps stand 0
sleep 6
gps leg 1
sleep 8
shot ride-3-riding
adb shell input keyevent HOME
sleep 2
before="$(fixes)"
adb shell dumpsys activity services "$pkg" | tr -d '\r' >"$out/services.txt"
grep -q 'RideService' "$out/services.txt" && grep -q 'isForeground=true' "$out/services.txt" ||
  soft service FAIL "no foreground service: $(grep -E 'ServiceRecord|isForeground' "$out/services.txt" | head -3)"
adb shell dumpsys notification --noredact | grep "pkg=$pkg" | grep -q 'id=4201' || soft notification FAIL "not shown"
adb shell cmd statusbar expand-notifications
sleep 2
shot ride-4-notification
adb shell cmd statusbar collapse
wait "$feed" || fail "the replay stopped"
gps stand 1
sleep 2
after="$(fixes)"
soft service "$( ((after - before >= 20)) && echo ok || echo FAIL)" "foreground service, $((after - before)) fixes written with the app in the background"
if ((after - before < 20)); then # what is it: no file, a file that can't be read, or no fixes?
  echo "before $before, after $after"
  adb shell "run-as $pkg ls -lR files/rides" 2>&1 | head -20
  adb shell "run-as $pkg sh -c 'tail -n 3 files/rides/*.log'" 2>&1 | cut -c1-300
  grep -E 'ServiceRecord|isForeground|foregroundId|types=|startForeground' "$out/services.txt"
  adb shell dumpsys location | grep -A3 "$pkg" | head -40
  adb logcat -d | grep -E 'RideService|run-as|avc:.*rekab' | tail -20
fi

log "killing the app in the middle of the ride"
adb shell "run-as $pkg kill -9 \$(pidof $pkg)"
sleep 2
launch
wait_for 240 'app after the kill' home_shown || fail "the app did not come back"
open_url 'rekab://ride'
sleep 8
shot ride-5-after-kill
to_end
gps leg 2
wait "$feed" || fail "the replay stopped"
gps stand 2
sleep 3
adb shell input tap $pause_at
wait_for 60 'paused' on_screen ride-resume || fail "the pause button does nothing after the restart"
adb shell input swipe 25 600 25 1900 200
adb shell input swipe 25 600 25 1900 200
sleep 1
on_screen ride-paused || soft ride-paused FAIL "no paused note"
layout "paused"
shot ride-6-paused
to_end
adb shell input tap $pause_at
sleep 3
adb shell input tap $finish_at
sleep 1
adb shell input tap $finish_at
wait_for 60 'saved ride' on_screen saved-ride || fail "the ride was not saved"
kill "$feed"

in_app 'cat files/rides/*-*.json' >"$out/ride.json"
echo "pauses between fixes over 3 s, and what the recorder did after the kill:"
in_app 'cat files/rides/*.log' | awk '$1 != "F" { print; next } p && $2 - p > 3000 { print "  " ($2 - p) / 1000 " s without a fix, until " $2 } { p = $2 }'
adb logcat -d | grep -E "RideService|crashed service.*rekab|Background started FGS.*rekab" | cut -c1-200 | tail -8
verdict="$(python3 scripts/emulator-ride.py check "$out/ride.json")" && v=ok || v=FAIL
soft ride-numbers "$v" "$verdict (ridden: 1400 m, 80 s, 72 km/h, 80 m up)"

seen="" page=0
while :; do
  ((++page))
  layout "saved ride, page $page"
  if ((page == 1)); then shot_both ride-7-saved-1; else shot "ride-7-saved-$page"; fi
  seen+="$(dump)"
  [[ $seen == *'"delete-ride"'* ]] && break
  ((page < 20)) || fail "the saved ride never ends"
  scroll_down 1000
  sleep 1
done
missing=""
for part in saved-distance saved-moving saved-max elevation-chart saved-heights saved-fuel ride-card share-gpx; do
  [[ $seen == *"\"$part"* ]] || missing+=" $part"
done
soft saved-ride "$([[ -z $missing ]] && echo ok || echo FAIL)" "${missing:-map, numbers, heights, fuel and picture on $page screens}"

tap share-gpx
gpx_there() { in_app 'ls cache' | grep -q 'rekab-.*[.]gpx'; }
wait_for 30 'GPX file' gpx_there || fail "no GPX file"
sleep 3
adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity' | tee -a "$out/summary.txt"
shot ride-8-share-gpx
adb shell input keyevent BACK
in_app 'cat cache/rekab-*.gpx' >"$out/ride.gpx"
xmllint --noout --nonet --schema ../../packages/ride/fixtures/gpx-1.1.xsd "$out/ride.gpx" 2>&1 | tail -3
xmllint --noout --nonet --schema ../../packages/ride/fixtures/gpx-1.1.xsd "$out/ride.gpx" 2>/dev/null && v=ok || v=FAIL
soft gpx "$v" "$(grep -c '<trkpt' "$out/ride.gpx") points, checked against GPX 1.1"

tap share-card
sleep 5
in_app 'cat cache/rekab-ride.png' >"$out/card.png"
adb shell input keyevent BACK
if size="$(identify -format '%wx%h %k colours' "$out/card.png" 2>/dev/null)" && [[ $size == 1080x* ]]; then
  soft picture ok "$size"
  convert "$out/card.png" -resize 540x -quality 70 "$out/ride-9-card.jpg"
  echo "IMG-BEGIN ride-9-card"
  base64 -w 200 "$out/ride-9-card.jpg"
  echo "IMG-END ride-9-card"
else
  soft picture FAIL "no picture 1080 px wide: ${size:-none}"
fi

open_url 'rekab://fuel'
type_into fill-liters 7
type_into fill-odometer 1000
tap fill-save
wait_for 30 'fill-up in the account' on_screen 'fill-[0-9a-f]\{8\}-' || fail "the fill-up was not saved"
layout "fill-ups"
shot_both ride-10-fuel
result fill-up ok "logged and answered by the API"

log "no network and no API from here on"
adb shell cmd connectivity airplane-mode enable
adb reverse --remove tcp:4000
adb shell am force-stop "$pkg"
launch
wait_for 240 'home, offline' home_shown && on_screen offline-banner || fail "no offline home screen"
gps stand 2
open_url 'rekab://sos'
wait_for 60 'SOS with a position' on_screen sos-lat || fail "SOS found no position"
layout "SOS"
shot ride-11-sos
ui="$(dump)"
[[ $ui == *'۳۷٫۲۲۲'* && $ui == *'۴۹٫۳۳۶'* ]] && v=ok || v=FAIL
soft sos "$v" "offline, coordinates in Persian digits, contact: $([[ $ui == *Ali* ]] && echo shown || echo MISSING)"
[[ $ui == *Ali* ]] || soft sos-contact FAIL "the emergency contact is missing"
tap sos-sms
sleep 5
adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity' | tee -a "$out/summary.txt"
shot ride-12-sms # for the eye only: what a real SMS app does is on the device checklist
adb shell input keyevent BACK # this old SMS app comes with a warning that would stay on top
adb shell am force-stop com.android.messaging
kill "$feed"
