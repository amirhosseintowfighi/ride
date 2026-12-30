# Helpers for emulator-check.sh and emulator-screens.sh. Expects $out (report dir) and $pkg.
log() { echo "[$(date +%T)] $*" | tee -a "$out/summary.txt"; }
# Evidence also goes to the job log: artifacts aren't always reachable, and a log line always is.
shot() {
  adb exec-out screencap -p >"$out/$1.png"
  convert "$out/$1.png" -resize 540x -quality 60 "$out/$1.jpg"
  echo "IMG-BEGIN $1"
  base64 -w 200 "$out/$1.jpg"
  echo "IMG-END $1"
}
fail() {
  log "FAIL: $*"
  shot failure
  adb logcat -d >"$out/logcat.txt"
  echo "--- on screen"
  adb exec-out uiautomator dump /dev/tty 2>/dev/null | grep -oE '(text|resource-id)="[^"]+"' | sort -u | head -60
  echo "--- activity"
  adb shell dumpsys activity activities | grep -m3 -E 'ResumedActivity|topResumed'
  echo "--- app log"
  grep -E "ReactNative|DevLauncher| E AndroidRuntime|RIDE_CHECK|$pkg|Mbgl|ANR in" "$out/logcat.txt" | grep -v AppsFilter | tail -60 | cut -c1-300
  echo "--- am / metro / api"
  cat "$out/am.txt"
  tail -15 "$out/metro.txt"
  tail -15 "$out/api.txt"
  exit 1
}
# result <name> <ok|FAIL> <detail>: one line per verdict, same format as the in-app checks
result() {
  echo "RIDE_CHECK $1 $2 $3" | tee -a "$out/summary.txt"
  [[ $2 == ok ]] || fail "$1: $3"
}
# like result, but the run goes on and fails at the end: one fault must not hide the next ones
faults=0
soft() {
  echo "RIDE_CHECK $1 $2 $3" | tee -a "$out/summary.txt"
  [[ $2 == ok ]] || ((++faults))
}
no_faults() { ((faults == 0)) || fail "$faults faults, listed above"; }
# wait_for <seconds> <what> <command...>
wait_for() {
  local end=$((SECONDS + $1)) what="$2"
  shift 2
  until "$@" >/dev/null 2>&1; do
    ((SECONDS < end)) || return 1
    sleep 1
  done
  log "ready: $what"
}
dump() { adb exec-out uiautomator dump /dev/tty 2>/dev/null; }
# testIDs show up as resource-id; matching them avoids any encoding trouble with Persian text
on_screen() { dump | grep -q "$1"; }
logged() { adb logcat -d | grep -q "$1"; }
open_url() { adb shell "am start -W -a android.intent.action.VIEW -d '$1' $pkg" >>"$out/am.txt" 2>&1; }
# disableOnboarding only skips the dev menu's intro; the menu itself opens over the app unless told not to
launch() { open_url 'exp+ride://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081&disableOnboarding=1&__expo_disable_auto_launch=1&__expo_disable_fab=1'; }

# centre "x y" of the first element whose testID matches the regex
centre() {
  dump | python3 -c '
import re, sys
for node in re.findall(r"<node [^>]*>", sys.stdin.read()):
    rid = re.search(r"resource-id=\"([^\"]*)\"", node)
    box = re.search(r"bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", node)
    if rid and box and re.fullmatch(sys.argv[1], rid.group(1)):
        x1, y1, x2, y2 = map(int, box.groups())
        if x2 > x1 and y2 > y1:
            print((x1 + x2) // 2, (y1 + y2) // 2)
            sys.exit()
sys.exit(1)' "$1"
}
hide_keyboard() {
  adb shell dumpsys input_method | grep -q 'mInputShown=true' && adb shell input keyevent 4 && sleep 1
  return 0
}
# the phone turns dark (yes) or light (no), and with it a map that is open
night() {
  adb shell cmd uimode night "$1" >/dev/null
  sleep 6
}
# in the empty side padding, so that a map or a button under the finger can't take the swipe
scroll_down() { adb shell input swipe 25 1700 25 $((1700 - $1)) 400; }
# tap <testID regex> [seconds to wait for it]. uiautomator answers only when the screen is still, so
# the code screen's 60 s countdown can hide everything until it ends: wait longer than that.
tap() {
  local at="" tries=0 end=$((SECONDS + ${2:-90}))
  until at="$(centre "$1")"; do
    ((SECONDS < end)) || fail "nothing to tap: $1"
    ((++tries % 2)) || scroll_down 700 # it may be further down
    sleep 1
  done
  adb shell input tap $at
}
type_into() { # <testID> <ascii text>
  tap "$1"
  sleep 1
  # one key at a time, like a person: a burst of 11 once lost the last two
  adb shell "for c in $(sed 's/./& /g' <<<"$2"); do input text \$c; done"
  sleep 1
  hide_keyboard
}

# MapLibre reports labels as rendered even when the GPU draws nothing, so look at the pixels.
# -alpha off: ImageMagick 7 counts the (always full) alpha channel as a colour otherwise
# label_ink <screenshot> <crop on the 540 px wide image>: near-black pixels, which only text has on a
# light map. label_light: the same for a dark map, pixels close to the colour of its names.
# The discs of places are dark as well: whatever lies around a symbol's amber or red doesn't count.
# White itself is taken out first: the roads of the light map are white.
label_ink() {
  not_places "$1" "$2" -separate -evaluate-sequence max -threshold 25% -negate
}
# Water by day is close to that colour, so a map that isn't dark counts as one without names.
label_light() {
  local size="${2%%+*}"
  (($(colour_px "$1" "$2" "$land_dark") > ${size%x*} * ${size#*x} / 4)) || { echo 0; return; }
  not_places "$1" "$2" -fill black -opaque white -fuzz 8% -fill white -opaque "$name_dark" -fuzz 0 -fill black +opaque white
}
symbol='#FFB020' danger='#FF5C5C' name_dark='#C7D0D8' land_dark='#0F1418' # packages/ui/src/map.ts
not_places() { # <screenshot> <crop> <convert arguments that turn text white and the rest black>
  local img=("$out/$1.png" -alpha off -resize 540x -crop "$2" +repage)
  shift 2
  convert \( "${img[@]}" "$@" -colorspace Gray \) \
    \( "${img[@]}" -fill black -opaque white -fuzz 8% -fill white -opaque "$symbol" -opaque "$danger" -fuzz 0 -fill black +opaque white \
    -colorspace Gray -morphology Dilate Disk:14 -negate \) \
    -compose Multiply -composite -format '%[fx:int(mean*w*h)]' info:
}
# colour_px <screenshot> <crop> <colour>: pixels close to that colour
colour_px() {
  convert "$out/$1.png" -alpha off -resize 540x -crop "$2" +repage -fuzz 8% -fill white +opaque "$3" \
    -fill black -opaque "$3" -colorspace Gray -negate -threshold 50% -format '%[fx:int(mean*w*h)]' info:
}
# layout <what> [dp] [testID]: fails on text past the side padding (24 dp by default) or over other text
layout() {
  local found density ui
  density="$(adb shell wm density | grep -oE '[0-9]+' | tail -1)"
  ui="$(dump)"
  found="$(python3 scripts/layout-check.py 1080 $((${2:-24} * density / 160)) ${3:-} <<<"$ui")" || {
    soft layout FAIL "$1: $found"
    grep -oE '(<node|</node>|text="[^"]+"|resource-id="[^"]+"|bounds="[^"]+")' <<<"$ui" | tr '\n' ' '
    echo
  }
}
# right_of <testID> <testID>: the first one is further right, as RTL wants
right_of() {
  local a b
  a="$(centre "$1")" && b="$(centre "$2")" && ((${a% *} > ${b% *}))
}
# Expo's developer menu may cover the app when Android has already restarted its process for the service
home_shown() {
  local ui
  ui="$(dump)"
  [[ $ui == *'"Open React Native dev menu"'* ]] && adb shell input keyevent BACK && return 1
  [[ $ui == *'"open-sos"'* ]]
}
# after a part that ended without a network
back_online() {
  adb shell cmd connectivity airplane-mode disable
  adb reverse tcp:4000 tcp:4000
  adb shell am force-stop "$pkg"
  launch
  wait_for 240 'home, online again' home_shown || fail "no home screen after going online"
}
