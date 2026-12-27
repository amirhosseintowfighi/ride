# Ads and sponsored places with the real API: an editor sells both, the rider sees them labelled,
# and only where they may be. Sourced by emulator-check.sh after emulator-hazards.sh ($api, $staff,
# $route, $place, post).
adb shell cmd location set-location-enabled false # a still map, or uiautomator doesn't answer
today="$(TZ=Asia/Tehran date +%F)"
period="\"startsOn\":\"$today\",\"endsOn\":\"$today\""
ad="$(post -H "$staff" "$api/admin/ads" -d "{\"advertiser\":\"آگهی آزمون\",\"title\":\"تبلیغ آزمایشی\",\"body\":null,\"url\":\"https://example.com\",\"slots\":[\"route_detail\"],$period}" | jq -r .id)"
[[ $ad =~ ^[0-9a-f-]{36}$ ]] || fail "the ad was not made"
post -X PUT -H "$staff" "$api/admin/places/$place/sponsorship" -d "{\"label\":\"نشان آزمایشی\",$period}" >/dev/null || fail "the place was not sponsored"
overview() { curl -sf -H "$staff" "$api/admin/ads" | jq -r "$1"; }
seen_ad() { overview ".ads[] | select(.id == \"$ad\") | [.views, .clicks] | @csv"; }
seen_place() { overview ".places[] | select(.placeId == \"$place\") | [.views, .clicks] | @csv"; }

adb shell dumpsys package "$pkg" | grep -q 'AD_ID' && v=FAIL || v=ok
soft no-ad-id "$v" "the app does not ask for Android's advertising id"

adb shell am force-stop "$pkg" # the list of sponsored places is fetched with the first map
launch
wait_for 240 'home' home_shown || fail "no home screen"
open_url "rekab://routes/$route"
wait_for 60 'a route' on_screen route-screen || fail "the route does not open"
sleep 4
first="$(dump)"
page=0
until on_screen 'resource-id="ad"'; do
  ((++page < 20)) || fail "no ad on the route page"
  scroll_down 1100
  sleep 1
done
for _ in 1 2; do scroll_down 1100; done
sleep 3
layout "route page with an ad"
shot a1-route-ad
ui="$(dump)"
[[ $first != *'resource-id="ad"'* && $ui == *'text="تبلیغ"'* && $ui == *'آگهی آزمون'* ]] && v=ok || v=FAIL
soft ad-label "$v" "last on the page, with «تبلیغ» and who pays"
[[ $(seen_ad) == 1,0 ]] && v=ok || v=FAIL
soft ad-count "$v" "views, clicks: $(seen_ad)"

free=""
for page in map:report-hazard ride:ride-start sos:sos-screen hazard:hazard-oil; do
  open_url "rekab://${page%%:*}"
  wait_for 60 "${page%%:*}" on_screen "${page#*:}" || fail "no ${page%%:*} screen"
  sleep 3 # an ad would need a moment to arrive
  on_screen 'resource-id="ad"' && free+=" ${page%%:*}"
done
soft ad-free "$([[ -z $free ]] && echo ok || echo FAIL)" "${free:-no ad on the map, ride, SOS and hazard screens}"

masuleh='rekab://map?q=%D9%85%D8%A7%D8%B3%D9%88%D9%84%D9%87'
open_url "$masuleh"
wait_for 60 'the mark in the results' on_screen sponsored-mark || fail "no «سپانسری» in the results"
hide_keyboard
sleep 2
layout "results with a sponsored place" 12 search-panel
shot a2-sponsored-results
ui="$(dump)"
[[ $ui == *'سپانسری'* && $ui == *'نشان آزمایشی'* ]] && v=ok || v=FAIL
soft sponsored-label "$v" "«سپانسری» and its text in the results"
tap "hit-$place"
wait_for 30 'the mark on the card' on_screen sponsored-mark && v=ok || v=FAIL
sleep 2
layout "card of a sponsored place" 12
shot a3-sponsored-card
soft sponsored-card "$v" "on the card too"
[[ $(seen_place) == 1,1 ]] && v=ok || v=FAIL
soft sponsored-count "$v" "views, clicks: $(seen_place)"

adb reverse --remove tcp:4000
adb shell am force-stop "$pkg"
launch
wait_for 240 'home, no API' on_screen offline-banner || fail "no offline home screen"
open_url "$masuleh"
wait_for 60 'the mark, offline' on_screen sponsored-mark && v=ok || v=FAIL
soft sponsored-offline "$v" "still marked without a connection"

curl -sf -X DELETE -H "$staff" "$api/admin/ads/$ad" >/dev/null || fail "the ad was not deleted"
curl -sf -X DELETE -H "$staff" "$api/admin/places/$place/sponsorship" >/dev/null || fail "still sponsored"
adb reverse tcp:4000 tcp:4000
adb shell am force-stop "$pkg"
launch
wait_for 240 'home' home_shown || fail "no home screen"
