# The M2b screens on the emulator, driven by taps, with the real API and the real Gilan rectangle
# pack. Sourced by emulator-check.sh. adb can't type Persian, so search is opened with a link.
region=gilan-bbox
phone=09120000001
map_area=540x640+0+300 # 540 px wide image: below the filter chips, above the bottom controls
fuel='#15803D'

log "signing in with the mock OTP"
adb shell am force-stop "$pkg"
launch
wait_for 240 'sign-in screen' on_screen phone-input || fail "no sign-in screen"
type_into phone-input "$phone"
tap phone-submit
# its countdown hides the screen from uiautomator for up to 60 s
wait_for 100 'code screen' on_screen code-input || fail "no code screen"
code="$(grep -oE "OTP for \+98${phone:1}: [0-9]{6}" "$out/api.txt" | tail -1 | grep -oE '[0-9]{6}$')"
[[ -n $code ]] || fail "no mock OTP in the API log"
type_into code-input "$code"
tap code-submit
wait_for 60 onboarding on_screen name-input || fail "no onboarding after sign-in"
type_into name-input Sara
type_into weight-input 80
type_into contact-name-0 Ali
type_into contact-phone-0 09120000002
tap profile-save
tap add-bike
tap 'model-[0-9a-f-]{36}'
tap bike-save
wait_for 60 'garage with a bike' on_screen garage-done || fail "the bike was not saved"
tap garage-done
wait_for 60 'home screen' on_screen open-packs || fail "no home screen"
result sign-in ok "mock OTP, onboarding with a bike, home"

tap open-packs
wait_for 60 'pack list' on_screen "download-$region" || fail "the pack is not offered"
ui="$(dump)"
[[ $ui == *"coverage-$region"* && $ui == *'محدوده‌ی مستطیلی'* && $ui == *"source-$region"* ]] ||
  result coverage-note FAIL "not shown before the download"
result coverage-note ok "shown before the download"
shot 4-packs
started=$(date +%s%3N)
tap "download-$region"
wait_for 240 'pack installed' on_screen "show-$region" || fail "the pack was not installed"
result download ok "$(curl -s localhost:4000/packs | grep -oE '"bytes":[0-9]+' | head -1) in $(($(date +%s%3N) - started))ms, checksum included"
shot 5-installed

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
  fi
  if [[ $ui == *'"trip-duration"'* ]]; then right_of trip-distance trip-duration || result rtl-plan FAIL "distance is not right of duration"; fi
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
on="$(colour_px 6-map "$map_area" "$fuel")"
tap filter-fuel
sleep 3
shot 7-fuel-off
off="$(colour_px 7-fuel-off "$map_area" "$fuel")"
result fuel-filter "$([[ $on -ge 60 && $off -lt $((on / 10)) ]] && echo ok || echo FAIL)" "fuel pixels: on=$on off=$off"

open_url 'rekab://map?q=%D9%85%D8%A7%D8%B3%D9%88%D9%84%D9%87' # ماسوله
wait_for 60 'search results' on_screen 'hit-node/' || fail "«ماسوله» not found"
hide_keyboard
shot 8-search
on_screen 'ماسوله' || fail "results without the name"
result search ok "«ماسوله»: $(dump | grep -oE 'resource-id="hit-[^"]+"' | sort -u | wc -l) results"
tap 'hit-[0-9a-f]{8}-[0-9a-f-]+' # the place, not the village (hit-node/…)
wait_for 30 'place card' on_screen place-card || fail "no place card"
sleep 5
shot 9-place
ink="$(label_ink 9-place "$map_area")"
result place-labels "$([[ $ink -ge 100 ]] && echo ok || echo FAIL)" "$ink label pixels at street level"
tap close-card
sleep 2
tap app-root # its middle is the middle of the map, where the chosen place is
wait_for 30 'card from the map' on_screen place-card || fail "tapping the dot opened no card"
result place-card ok "opened from search and by tapping the dot"

# MapLibre keeps drawing when something fails (a font block, a layer), so ask its log. The app
# was started again for the offline part; the log still holds the whole sign-in session too.
errors="$(adb logcat -d | grep -E ' E Mbgl|MapLibre Native \[ERROR' | cut -c1-300 | sort -u -k6)"
result map-errors "$([[ -z $errors ]] && echo ok || echo FAIL)" "${errors:-none logged}"
