# The parts of the design as the phone draws them, and how long frames take. Sourced by
# emulator-check.sh after emulator-screens.sh, still offline and with the map pack.
#
# Frame times: three rounds each, on what riders see today, so that D2 and D3 have something to be
# compared with (docs/design/DESIGN.md §5). The emulator draws in software: good for finding a
# regression, no statement about a phone. CI machines differ by more than half, so nothing fails on a
# number here: a comparison needs both versions in one run.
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
open_url 'rekab://map'
wait_for 60 'map' on_screen filter-fuel || fail "no map screen"
sleep 5
frames map map 2000 300 900 700 1400
open_url 'rekab://trips'
tap 'trip-[0-9a-f-]{36}'
wait_for 30 'saved trip' on_screen trip-screen || fail "the saved trip does not open"
sleep 2
frames trip ui 300 25 1700 25 900
