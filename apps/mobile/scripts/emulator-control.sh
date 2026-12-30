# Once, for D2: with the labels switched off, all four label checks must fall below their thresholds.
sed -i "s/^\\( *\\)'text-field': .*/\\1visibility: 'none' as const,/" src/map/style.ts src/screens/MapScreen.tsx src/hazards/MapHazards.tsx
git diff --stat | tee -a "$out/summary.txt"
grep -n "visibility: 'none'" src/map/style.ts src/screens/MapScreen.tsx src/hazards/MapHazards.tsx
# in CI mode Metro doesn't look for changed files: a new one has to read them
CI=1 npx expo start --dev-client --port 8083 >"$out/metro-control.txt" 2>&1 &
without=$!
wait_for 90 'another metro' curl -sf localhost:8083/status || fail "no second Metro"
adb reverse tcp:8081 tcp:8083
adb shell am force-stop "$pkg"
launch
wait_for 240 'the app without labels' on_screen open-map || fail "the app does not start without labels"
control() { # <light|dark> <threshold> <query> <name>
  open_url "rekab://map?theme=$1$3"
  wait_for 60 'map' on_screen 'filter-fuel' || fail "no map"
  if [[ -n $3 ]]; then
    hide_keyboard
    tap 'hit-[0-9a-f]{8}-[0-9a-f-]+'
    wait_for 30 'place card' on_screen place-card
  fi
  local area="$map_area"
  [[ -z $3 ]] || area="$place_area"
  sleep 8
  shot "x-$4-$1"
  if [[ $1 == light ]]; then ink="$(label_ink "x-$4-$1" "$area")"; else ink="$(colour_px "x-$4-$1" "$area" "$night_names")"; fi
  soft "control-$4-$1" "$([[ $ink -lt $2 ]] && echo ok || echo FAIL)" "without labels: $ink pixels, the check wants $2"
}
q='&q=%D9%85%D8%A7%D8%B3%D9%88%D9%84%D9%87'
control light 300 '' far
control dark 300 '' far
control light 100 "$q" place
control dark 100 "$q" place
git checkout src
kill $without
adb reverse tcp:8081 tcp:8081
adb shell am force-stop "$pkg"
launch
wait_for 240 'the app again' on_screen open-map || fail "the app does not start again"
