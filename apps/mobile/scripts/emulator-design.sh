# The parts of the design as the phone draws them, and how long frames take. Sourced by
# emulator-check.sh after emulator-screens.sh, still offline and with the map pack.
#
# Frame times: three rounds each (docs/design/DESIGN.md §5). The emulator draws in software: good for
# finding a regression, no statement about a phone. CI machines differ by more than half, so numbers
# are only compared within one run: the map of this branch with the map of main (BASE_DIR, a checkout
# with its packages installed; without it nothing is compared).
for theme in dark light; do
  open_url "rekab://gallery?theme=$theme"
  wait_for 60 "gallery, $theme" on_screen '"gallery"' || fail "no gallery"
  sleep 3
  layout "gallery, $theme" 16
  shot "u1-gallery-$theme"
done
page=0
until on_screen gallery-end; do
  ((++page < 12)) || fail "the gallery never ends"
  scroll_down 1100
  sleep 1
  shot "u2-gallery-$page"
done
result gallery ok "$page more screens"

map_layer() { adb shell dumpsys SurfaceFlinger --list | tr -d '\r' | grep -oE "SurfaceView\[$pkg[^ ]*\(BLAST\)#[0-9]+" | tail -1; }
frames() { # <name> <ui|map> <ms per swipe> <x1> <y1> <x2> <y2>
  local round line layer all="" there="$4 $5 $6 $7 $3" back="$6 $7 $4 $5 $3"
  for round in 1 2 3; do
    # eight swipes in one call: adb needs too long in between
    if [[ $2 == ui ]]; then
      adb shell dumpsys gfxinfo "$pkg" reset >/dev/null
      adb shell "for i in 1 2 3 4; do input swipe $there; input swipe $back; done"
      adb shell dumpsys gfxinfo "$pkg" framestats >"$out/frames-$1-$round.txt"
    else
      layer="$(map_layer)"
      adb shell "dumpsys SurfaceFlinger --latency-clear '$layer'" >/dev/null
      adb shell "for i in 1 2 3 4; do input swipe $there; input swipe $back; done"
      adb shell "dumpsys SurfaceFlinger --latency '$layer'" >"$out/frames-$1-$round.txt"
    fi
    line="$(python3 scripts/frame-times.py "$2" <"$out/frames-$1-$round.txt" 2>&1)" || {
      soft "frames-$1" FAIL "$layer $line"
      return
    }
    all+=" [$line]"
  done
  soft "frames-$1" ok "[frames p50 p90] in ms:$all"
}
frames gallery ui 300 25 1700 25 900
map_frames() { # <name>
  open_url 'rekab://map'
  wait_for 60 'map' on_screen filter-fuel || fail "no map screen"
  sleep 5
  frames "$1" map 2000 300 900 700 1400
}
if [[ -d ${BASE_DIR:-} ]]; then
  # the same app with the JavaScript of main, from a Metro of its own; each starts afresh
  (cd "$BASE_DIR/apps/mobile" && CI=1 exec npx expo start --dev-client --port 8082) >"$out/metro-base.txt" 2>&1 &
  base_metro=$!
  trap 'kill $metro $server $base_metro 2>/dev/null' EXIT
  wait_for 90 'metro of main' curl -sf localhost:8082/status || fail "the metro of main did not start"
  other_js() { # <port of metro>
    adb reverse tcp:8081 "tcp:$1"
    adb shell am force-stop "$pkg"
    launch
    wait_for 300 "home, JavaScript from $1" home_shown || fail "no home screen"
  }
  other_js 8082
  map_frames map-main
  grep -q 'Bundled' "$out/metro-base.txt" || soft frames-compared FAIL "main's JavaScript was never asked for"
  shot u3-map-main
  kill $base_metro
  other_js 8081
fi
map_frames map
night yes
map_frames map-dark
night no
if [[ -d ${BASE_DIR:-} ]]; then
  p90() { for r in 1 2 3; do python3 scripts/frame-times.py map <"$out/frames-$1-$r.txt" | cut -d' ' -f3; done | sort -n | sed -n 2p; }
  was="$(p90 map-main)"
  for v in map map-dark; do
    is="$(p90 $v)"
    soft "$v-not-slower" "$([[ $((is * 100)) -le $((was * 110)) ]] && echo ok || echo FAIL)" "90th percentile, middle of three rounds: main $was ms, here $is ms"
  done
fi
open_url 'rekab://trips'
tap 'trip-[0-9a-f-]{36}'
wait_for 30 'saved trip' on_screen trip-screen || fail "the saved trip does not open"
sleep 2
frames trip ui 300 25 1700 25 900
