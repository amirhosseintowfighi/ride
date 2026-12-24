# Hazards and premium on the emulator with the real API; the staff account plays the second rider.
# Sourced by emulator-check.sh after emulator-routes.sh ($api, $staff, $route, post).
adb shell pm grant "$pkg" android.permission.ACCESS_COARSE_LOCATION
adb shell pm grant "$pkg" android.permission.ACCESS_FINE_LOCATION
adb shell pm grant "$pkg" android.permission.RECORD_AUDIO
adb shell cmd location set-location-enabled true
at_lat=37.2 at_lon=49.3
here() { # the phone stands still at one place, a fix a second
  gps_off
  (while adb emu geo fix $at_lon $at_lat >/dev/null; do sleep 1; done) &
  feed=$!
}
gps_off() { [[ -z ${feed:-} ]] || kill "$feed" 2>/dev/null; feed=""; }
hazards() { curl -sf -H "$staff" "$api/hazards?bbox=49.2,37.1,49.4,37.3"; }
known() { hazards | jq -e --arg t "$1" 'any(.[]; .type == $t)'; }
now() { date -u +%Y-%m-%dT%H:%M:%SZ; }

# somebody else's report, confirmed from the map
other="$(cat /proc/sys/kernel/random/uuid)"
post -H "$staff" "$api/hazards" -d "{\"id\":\"$other\",\"type\":\"animals\",\"lat\":$at_lat,\"lon\":$at_lon,\"headingDeg\":null,\"reportedAt\":\"$(now)\"}" >/dev/null || fail "second rider's report"
here
open_url 'rekab://map'
wait_for 60 'map' on_screen report-hazard || fail "no map"
tap locate
sleep 8
gps_off
sleep 3
adb logcat -d | grep -q 'Failed to obtain last location' && soft map-follow FAIL 'MapLibre was asked to follow without a position'
shot h1-map
adb shell input tap 540 1200 # the camera follows the rider, and the hazard is where the rider is
wait_for 30 'hazard card' on_screen hazard-card || fail "a tap on the hazard shows no card"
layout "hazard card" 12
shot h2-card
still="$(centre hazard-still)" || fail "no way to confirm a hazard"
here
sleep 2
adb shell input tap $still
sleep 5
gps_off
confirms="$(hazards | jq --arg id "$other" '.[] | select(.id == $id).confirms')"
soft hazard-confirm "$([[ $confirms == 1 ]] && on_screen '۱ نفر' && echo ok || echo FAIL)" "confirms in the API: $confirms"

# an own report with a voice note
here
open_url 'rekab://hazard'
wait_for 60 'hazard pictures' on_screen hazard-oil || fail "no hazard screen"
sleep 3
layout "hazard pictures"
on_screen hazard-checkpoint && soft hazard-types FAIL "the checkpoint type is shown"
shot h3-pictures
tap hazard-oil
wait_for 30 'report' on_screen hazard-done || fail "the report was not taken"
wait_for 30 'the report in the API' known oil || fail "the report did not reach the API"
sleep 2
layout "reported"
shot h4-reported
tap voice-start
sleep 4
shot h5-recording
tap voice-stop
wait_for 30 'voice note' on_screen voice-sent && sent=yes || sent=no
sleep 4
mine="$(hazards | jq -c '.[] | select(.type == "oil")')"
id="$(jq -r .id <<<"$mine")"
early="$(jq -r .audioUrl <<<"$mine")"
post -H "$staff" "$api/admin/hazards/$id/moderation" -d '{"decision":"approved","hasAudio":true}' >/dev/null && ok=yes || ok=no
url="$(hazards | jq -r --arg id "$id" '.[] | select(.id == $id).audioUrl')"
curl -sf -H "$staff" "$api$url" -o "$out/voice.m4a"
soft voice-note "$([[ $sent$ok$early == yesyesnull && $(head -c 8 "$out/voice.m4a" | tail -c 4) == ftyp ]] && echo ok || echo FAIL)" \
  "sent $sent, before approval: $early, approved $ok, $(stat -c %s "$out/voice.m4a" 2>/dev/null) bytes"

# without a connection to the API it waits on the phone
adb reverse --remove tcp:4000
adb shell am force-stop "$pkg" # an open connection would outlive the removed port
launch
wait_for 240 'home, no API' on_screen offline-banner || fail "no offline home screen"
open_url 'rekab://hazard'
wait_for 60 'hazard pictures again' on_screen hazard-gravel || fail "no hazard screen"
tap hazard-gravel
wait_for 40 'kept on the phone' on_screen 'اینترنت که وصل شد' || fail "offline, the report is not kept"
shot h6-offline
known gravel && soft hazard-offline FAIL "it was in the API at once"
adb reverse tcp:4000 tcp:4000
wait_for 90 'the kept report in the API' known gravel && late=ok || late=FAIL
soft hazard-offline "$late" "sent by itself when the API was back"
gps_off

# premium: the line of the route is locked until the (test) purchase
curl -sf -X PATCH -H "$staff" -H 'content-type: application/json' "$api/admin/routes/$route" -d '{"premium":true}' >/dev/null || fail "route not made premium"
adb shell am force-stop "$pkg"
launch
wait_for 240 'home' home_shown || fail "no home screen"
open_url "rekab://routes/$route"
tap open-premium
wait_for 60 'the offer' on_screen premium-test || fail "no offer"
sleep 2
layout "premium offer"
shot h7-premium
tap premium-buy
wait_for 60 'premium' on_screen premium-until || fail "the test purchase does not open premium"
shot h8-premium-active
adb shell input keyevent BACK
tap ride-route
wait_for 30 'the premium route in the planner' on_screen route-points || fail "still locked after the purchase"
result premium ok "locked, offered, bought for test, open"
no_faults
adb shell am force-stop "$pkg"
launch
wait_for 240 'home' home_shown || fail "no home screen"
