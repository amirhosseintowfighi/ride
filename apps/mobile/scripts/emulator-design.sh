# The parts of the design as the phone draws them, and how long frames take. Sourced by
# emulator-check.sh after emulator-screens.sh, still offline and with the map pack.
#
# Frame times: three rounds each (nine for the gallery), on what riders see today (docs/design/DESIGN.md §5). The emulator
# draws in software: good for finding a regression, no statement about a phone. CI machines differ by
# more than half, so a comparison needs both versions in one run: on a branch, the workflow puts
# `main` into $BASELINE, and the same app takes its JavaScript from there. The machine itself gets
# slower and faster over the minutes (17% on a page that was the same in both), so the order is main,
# branch, branch, main, and all rounds of each count. The 90th percentile may be 10% worse at most.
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
frames() { # <name> <ui|map> <ms per swipe> <x1> <y1> <x2> <y2> [rounds]
  local round line layer all="" there="$4 $5 $6 $7 $3" back="$6 $7 $4 $5 $3"
  for ((round = 1; round <= ${8:-3}; round++)); do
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
  soft "frames-$version$1" ok "[frames p50 p90] in ms:$all"
  p90["$version$1"]+=" $(grep -oE '[0-9]+\]' <<<"$all" | tr -d ']' | tr '\n' ' ')"
}
measure() {
  # an app that has just started gets faster while Android compiles it: scroll first, without counting
  open_url 'rekab://gallery?theme=light'
  wait_for 120 "gallery" on_screen '"gallery"' || fail "no gallery"
  sleep 3
  adb shell "for i in 1 2 3 4 5 6 7 8 9 10 11 12; do input swipe 25 1700 25 900 300; input swipe 25 900 25 1700 300; done"
  open_url 'rekab://map'
  wait_for 60 'map' on_screen filter-fuel || fail "no map screen"
  sleep 5
  frames map map 2000 300 900 700 1400
  open_url 'rekab://trips'
  tap 'trip-[0-9a-f-]{36}'
  wait_for 30 'saved trip' on_screen trip-screen || fail "the saved trip does not open"
  sleep 2
  frames trip ui 300 25 1700 25 900
  open_url 'rekab://gallery?theme=light'
  wait_for 60 "gallery" on_screen '"gallery"' || fail "no gallery"
  sleep 3
  # so heavy here that a round has only 28 frames, and rounds of the same code differ by half:
  # three were too few for the 10% (docs/FLAKES.md)
  frames gallery ui 300 25 1700 25 900 9
}
restart_with() { # <port of the Metro on this machine>
  adb reverse tcp:8081 "tcp:$1"
  adb shell am force-stop "$pkg"
  sleep 1
  launch
  wait_for 300 "the app from port $1" on_screen open-map || fail "the app does not start from port $1"
  sleep 3
}
middle() { tr ' ' '\n' <<<"$1" | grep . | sort -n | awk '{v[NR]=$1} END {print NR ? int((v[int((NR+1)/2)] + v[int(NR/2)+1]) / 2) : 0}'; }
declare -A p90
version=""
if [[ -z ${BASELINE:-} ]]; then
  measure
else
  (cd "$BASELINE/apps/mobile" && CI=1 exec npx expo start --dev-client --port 8082) >"$out/metro-main.txt" 2>&1 &
  trap 'kill $metro $server '"$!"' 2>/dev/null' EXIT
  wait_for 90 'metro of main' curl -sf localhost:8082/status || fail "the Metro of main did not start"
  for version in main- "" "" main-; do
    restart_with "$([[ $version == main- ]] && echo 8082 || echo 8081)"
    measure
  done
  restart_with 8081 # what follows is about this branch again
  for what in map trip gallery; do
    was="$(middle "${p90[main-$what]:-}")" is="$(middle "${p90[$what]:-}")"
    soft "frames-compare-$what" "$([[ $was -gt 0 && $is -gt 0 && $((is * 100)) -le $((was * 110)) ]] && echo ok || echo FAIL)" \
      "p90 on main $was ms, here $is ms (rounds: main${p90[main-$what]:-}, here${p90[$what]:-})"
  done
fi
