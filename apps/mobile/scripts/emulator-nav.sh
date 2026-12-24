# Navigation on the emulator: a simulated ride goes in as GPS, the spoken lines come out of the app
# log and must be exactly the ones in packages/nav/fixtures/replay.json, in that order.
# Sourced by emulator-check.sh after emulator-signin.sh.
adb logcat -G 16M

open_url 'rekab://spike?auto=4'
wait_for 60 'two test tones' logged 'RIDE_CHECK clips ' || fail "no answer from the clip player"
adb logcat -d | grep -o 'RIDE_CHECK clips.*' | tail -1 | tee -a "$out/summary.txt"
logged 'RIDE_CHECK clips ok' || soft clips FAIL "the player did not play two files in a row"
wait_for 60 'text-to-speech answer' logged 'RIDE_CHECK tts ' || fail "no text-to-speech result"
adb logcat -d | grep -o 'RIDE_CHECK tts.*' | tail -1 | tee -a "$out/summary.txt"
echo "RIDE_CHECK tts-engines $(adb shell cmd package query-services -a android.intent.action.TTS_SERVICE --components 2>&1 | tr -d '\r' | tr '\n' ' ')" | tee -a "$out/summary.txt"

trip="$(node scripts/replay-trip.mjs "$phone" "$out/api.txt")" || fail "the trip was not made"
adb shell cmd location set-location-enabled true
adb shell pm grant "$pkg" android.permission.ACCESS_FINE_LOCATION
adb shell pm grant "$pkg" android.permission.ACCESS_COARSE_LOCATION

# the shown layout while standing at the start: a moving map never lets uiautomator answer
nav_start() { # <online|offline>
  python3 scripts/emulator-replay.py "$1" start &
  gps=$!
  tap start-navigation
  wait_for 60 "navigation, $1" on_screen nav-distance || fail "no navigation screen"
  layout "navigation, $1" 12
  shot "nav-$1-1-start"
}
said() { adb logcat -d | tr -d '\r' | grep -o 'RIDE_NAV .*' | tail -n "+$((heard + 1))"; }
nav_replay() { # <online|offline> <screenshot second...>
  local leg="$1" n=1 wanted got
  shift
  kill $gps # only now: 10 s without a position would count as a lost signal
  python3 scripts/emulator-replay.py "$leg" ride &
  gps=$!
  local from=$SECONDS
  for at in "$@"; do
    while ((SECONDS - from < at)); do sleep 0.5; done
    shot "nav-$leg-$((++n))-at-${at}s"
  done
  wait $gps || fail "the replay stopped"
  sleep 3
  said | tee -a "$out/summary.txt"
  wanted="$(python3 scripts/emulator-replay.py "$leg" say)"
  got="$(said | sed -n 's/^RIDE_NAV say //p')"
  if [[ $got == "$wanted" ]]; then
    result "nav-$leg" ok "$(wc -l <<<"$got") lines, all as expected and in order"
  else
    diff <(echo "$wanted") <(echo "$got")
    soft "nav-$leg" FAIL "said something else (expected < > said, above)"
  fi
}

heard=0
open_url "rekab://trips/$trip"
nav_start online
nav_replay online 45 107 180
wait_for 30 'arrival' on_screen nav-done || fail "no arrival screen"
layout "arrival" 12
shot nav-online-9-arrived
tap nav-done
wait_for 30 'back at the trip' on_screen start-navigation || fail "ending the ride does not go back"

log "no network and no API from here on"
adb shell cmd connectivity airplane-mode enable
adb reverse --remove tcp:4000
adb shell am force-stop "$pkg"
launch
wait_for 240 'home, offline' on_screen offline-banner || fail "no offline home screen"
heard="$(heard=0 said | wc -l)"
open_url "rekab://trips/$trip"
nav_start offline
nav_replay offline 50 100
tap nav-end
tap nav-end 3
wait_for 30 'back at the trip' on_screen start-navigation || fail "«پایان» twice does not end the ride"
result nav-end ok "two taps end the ride"
