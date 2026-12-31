# Sign-in, onboarding with a bike, and the real Gilan pack from the real API. Sourced by
# emulator-check.sh; what follows starts on the pack screen.
region=gilan-bbox
phone=09120000001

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
wait_for 60 'safety notice' on_screen accept-notice || fail "no safety notice on the first run"
layout 'safety notice'
shot_both 3a-safety-notice
tap accept-notice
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
wait_for 60 'home screen' on_screen open-sos || fail "no home screen"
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
shot_both 5-installed
