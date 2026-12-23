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
tap garage-done # no bike for now
wait_for 60 'home screen' on_screen open-packs || fail "no home screen"
result sign-in ok "mock OTP, onboarding, home"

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

log "no network and no API from here on"
adb shell cmd connectivity airplane-mode enable
adb reverse --remove tcp:4000
adb shell am force-stop "$pkg"
launch
wait_for 240 'home, offline' on_screen offline-banner || fail "no offline home screen"
on_screen 'Sara' || fail "the offline home forgot the rider"
result offline-home ok "still signed in, name kept"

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
