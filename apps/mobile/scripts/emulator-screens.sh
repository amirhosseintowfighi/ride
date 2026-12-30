# The map, search and planning screens on the emulator, driven by taps, with the real API and the real Gilan rectangle
# pack. Sourced by emulator-check.sh. adb can't type Persian, so search is opened with a link.
map_area=540x640+0+300 # 540 px wide image: below the filter chips, above the bottom controls
place_area=540x300+0+300 # with a card open: the map above it, or the text of the card would count
night_names='#C7D0D8' # map.names of the dark map in packages/ui
fuel='#B86A00' # a dot by day, map.dot in packages/ui

open_url 'rekab://spike?auto=3'
wait_for 240 checksum logged 'RIDE_CHECK checksum ' || fail "no checksum result"
adb logcat -d | grep -o 'RIDE_CHECK checksum.*' | tail -1 | tee -a "$out/summary.txt"
logged 'RIDE_CHECK checksum ok' || fail "checksum"

# The planner, with the mock routing, elevation, weather and place search. The Gilan pack knows only
# «ماشک تهرانچی», so «تهران» also proves that places outside the phone's map are found online.
for city in %D8%AA%D9%87%D8%B1%D8%A7%D9%86 %DA%86%D8%A7%D9%84%D9%88%D8%B3 %D8%B1%D8%A7%D9%85%D8%B3%D8%B1; do
  open_url "rekab://plan?q=$city" # تهران، چالوس، رامسر
  tap hit-online-0
done
wait_for 30 'three points' on_screen remove-point-2 || fail "the trip has no three points"
hide_keyboard
layout planner
shot 6a-plan-form
tap option-unpaved-avoid # no road data here: the plan must say so
tap make-plan
wait_for 60 'planned trip' on_screen plan-result || fail "no plan"
sleep 3
seen="" page=0
while :; do # down the whole plan, checking every screenful
  ((++page))
  layout "plan, page $page"
  shot "6b-plan-$page"
  ui="$(dump)"
  seen+="$ui"
  if ((page == 1)); then
    [[ $ui == *'"trip-distance"'* && $ui == *'"trip-duration"'* && $ui == *'"trip-difficulty"'* ]] ||
      result plan-first-screen FAIL "distance, time and difficulty need scrolling"
    result plan-first-screen ok "distance, time and difficulty without scrolling"
    right_of trip-distance trip-duration || result rtl-plan FAIL "distance is not right of duration"
  fi
  [[ $ui == *'"edit-plan"'* ]] && break
  ((page < 20)) || # a busy emulator scrolls half as far per swipe
    fail "the plan never ends"
  scroll_down 1100
  sleep 1
done
no_faults
result plan-layout ok "$page screens: nothing past the edges, no text over text"
for part in warning-mock_geometry preference-note trip-duration trip-difficulty factor- trip-elevation fuel-range weather-score; do
  [[ $seen == *"\"$part"* ]] || missing+=" $part"
done
[[ $seen =~ fuel-(stop-|after|problem) ]] || missing+=" fuel advice"
result plan "$([[ -z ${missing:-} ]] && echo ok || echo FAIL)" "Tehran, Chalus, Ramsar: ${missing:-difficulty, fuel, elevation, weather and mock notes shown}"
tap save-trip
wait_for 30 'saved trip' on_screen trip-screen || fail "the trip was not saved"

log "no network and no API from here on"
adb shell cmd connectivity airplane-mode enable
adb reverse --remove tcp:4000
adb shell am force-stop "$pkg"
launch
wait_for 240 'home, offline' on_screen offline-banner || fail "no offline home screen"
on_screen 'Sara' || fail "the offline home forgot the rider"
result offline-home ok "still signed in, name kept"

tap open-trips
tap 'trip-[0-9a-f-]{36}'
wait_for 30 'saved trip, offline' on_screen trip-difficulty || scroll_down 1100
wait_for 30 'its difficulty' on_screen trip-difficulty || fail "the saved trip does not open offline"
layout "saved trip"
shot 6c-trip-offline
result offline-trip ok "opens with its difficulty"
adb shell input keyevent 4 && sleep 2
adb shell input keyevent 4

tap open-map
wait_for 60 'map with filters' on_screen filter-fuel || fail "no map screen"
sleep 8
shot 6-map
ink="$(label_ink 6-map "$map_area")"
result map-labels "$([[ $ink -ge 300 ]] && echo ok || echo FAIL)" "$ink label pixels"
# all places share one colour now: hide the others, then only fuel stations are left to count
chips="$(centre filter-fuel | cut -d' ' -f2)"
for _ in 1 2 3; do
  for c in $(dump | grep -oE 'resource-id="filter-[a-z_-]+"' | cut -d'"' -f2 | sort -u); do
    [[ $c == filter-fuel || " ${hid:-} " == *" $c "* ]] && continue
    adb shell input tap $(centre "$c") && hid+=" $c"
  done
  adb shell input swipe 200 "$chips" 900 "$chips" 400 # right to left: the rest lies on the left
  sleep 1
done
for _ in 1 2 3; do adb shell input swipe 900 "$chips" 200 "$chips" 200; done
sleep 3
shot 7-fuel-only
on="$(colour_px 7-fuel-only "$map_area" "$fuel")"
tap filter-fuel
sleep 3
shot 7-fuel-off
off="$(colour_px 7-fuel-off "$map_area" "$fuel")"
result fuel-filter "$([[ $on -ge 60 && $off -lt $((on / 10)) ]] && echo ok || echo FAIL)" "fuel pixels: on=$on off=$off, hidden before:${hid:-}"

# the same map at night; the screens around it turn dark in D3
open_url 'rekab://map?theme=dark'
wait_for 60 'dark map' on_screen filter-fuel || fail "no dark map"
sleep 8
shot 6-map-dark
ink="$(colour_px 6-map-dark "$map_area" "$night_names")"
result map-labels-dark "$([[ $ink -ge 300 ]] && echo ok || echo FAIL)" "$ink label pixels"

open_url 'rekab://map?theme=light&q=%D9%85%D8%A7%D8%B3%D9%88%D9%84%D9%87' # ماسوله
wait_for 60 'search results' on_screen 'hit-node/' || fail "«ماسوله» not found"
hide_keyboard
shot 8-search
on_screen 'ماسوله' || fail "results without the name"
result search ok "«ماسوله»: $(dump | grep -oE 'resource-id="hit-[^"]+"' | sort -u | wc -l) results"
tap 'hit-[0-9a-f]{8}-[0-9a-f-]+' # the place, not the village (hit-node/…)
wait_for 30 'place card' on_screen place-card || fail "no place card"
sleep 5
shot 9-place
ink="$(label_ink 9-place "$place_area")"
result place-labels "$([[ $ink -ge 100 ]] && echo ok || echo FAIL)" "$ink label pixels at street level"
tap close-card
sleep 2
tap app-root # its middle is the middle of the map, where the chosen place is
wait_for 30 'card from the map' on_screen place-card || fail "tapping the dot opened no card"
result place-card ok "opened from search and by tapping the dot"

# the same place at night: symbols and names
open_url 'rekab://map?theme=dark&q=%D9%85%D8%A7%D8%B3%D9%88%D9%84%D9%87'
wait_for 60 'search results' on_screen 'hit-node/' || fail "no results on the dark map"
hide_keyboard
tap 'hit-[0-9a-f]{8}-[0-9a-f-]+'
wait_for 30 'place card' on_screen place-card || fail "no place card on the dark map"
sleep 5
shot 9-place-dark
ink="$(colour_px 9-place-dark "$place_area" "$night_names")"
result place-labels-dark "$([[ $ink -ge 100 ]] && echo ok || echo FAIL)" "$ink label pixels at street level"

# MapLibre keeps drawing when something fails (a font block, a layer), so ask its log. The app
# was started again for the offline part; the log still holds the whole sign-in session too.
errors="$(adb logcat -d | grep -E ' E Mbgl|MapLibre Native \[ERROR' | cut -c1-300 | sort -u -k6)"
result map-errors "$([[ -z $errors ]] && echo ok || echo FAIL)" "${errors:-none logged}"
