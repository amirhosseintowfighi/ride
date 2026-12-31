# Curated routes and reviews on the emulator, with the real API and a moderator who works through it.
# The rider picks a route, takes it to the planner, and rates a place with a photo; the rating shows
# up only after the approval. Sourced by emulator-check.sh after emulator-signin.sh.
api=http://localhost:4000
staff_phone=09120000003
(cd ../api && npx tsx --env-file=../../.env scripts/set-role.ts "$staff_phone" superadmin) || fail "no staff account"
post() { curl -sf -H 'content-type: application/json' "$@"; }
staff_in() { # its token lasts 15 minutes, a whole run a little longer
  post "$api/auth/otp/request" -d "{\"phone\":\"+98${staff_phone:1}\"}" >/dev/null || fail "staff OTP"
  local code
  code="$(grep -oE "OTP for \+98${staff_phone:1}: [0-9]{6}" "$out/api.txt" | tail -1 | grep -oE '[0-9]{6}$')"
  staff="authorization: Bearer $(post "$api/auth/otp/verify" -d "{\"phone\":\"+98${staff_phone:1}\",\"code\":\"$code\"}" | jq -r .accessToken)"
}
staff_in
route="$(curl -sf "$api/routes" | jq -r '.[] | select(.slug == "fuman-masuleh").id')"
[[ -n $route ]] || fail "the seeded routes are missing"
# a drawn test picture, not a photo of the road
convert -size 1200x800 gradient:'#0E7490'-'#C2410C' -fill white -pointsize 90 -gravity center -annotate 0 TEST "$out/test-photo.jpg"
# the same picture on the phone, for the review; Android has to list it before a picker can show it
adb shell mkdir -p /sdcard/Pictures
adb push "$out/test-photo.jpg" /sdcard/Pictures/rekab-test.jpg >/dev/null
adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null
photo_listed() { adb shell content query --uri content://media/external/images/media --projection _display_name | grep -q rekab-test; }
wait_for 60 'the test picture in the media list' photo_listed || fail "Android does not list the test picture"
curl -sf -H "$staff" -F "file=@$out/test-photo.jpg;type=image/jpeg" "$api/admin/routes/$route/photos" >/dev/null || fail "route photo upload"

open_url 'rekab://routes'
wait_for 60 'route list' on_screen 'route-[0-9a-f]\{8\}-' || fail "no curated routes"
sleep 4
layout "route list"
shot_both r1-routes
open_url "rekab://routes/$route"
wait_for 60 'a route' on_screen route-screen || fail "the route does not open"
sleep 6
seen="" page=0
while :; do
  ((++page))
  layout "route, page $page"
  if ((page == 1)); then shot_both r2-route-1; else shot "r2-route-$page"; fi
  seen+="$(dump)"
  [[ $seen == *'"open-reviews"'* ]] && break
  ((page < 15)) || fail "the route page never ends"
  scroll_down 1100
  sleep 1
done
missing=""
for part in route-distance route-difficulty factor-curvature route-heights route-seed-note ride-route route-rating; do
  [[ $seen == *"\"$part"* ]] || missing+=" $part"
done
soft route "$([[ -z $missing ]] && echo ok || echo FAIL)" "${missing:-photo, map, difficulty, heights and note on $page screens}"
open_url "rekab://routes/$route"
tap ride-route
wait_for 30 'the route in the planner' on_screen route-points || fail "the planner did not get the route's points"
on_screen '۱۰ نقطه' || fail "not ten points"
layout "planner with a route"
shot r2b-planner
tap make-plan
wait_for 90 'its plan' on_screen plan-result || fail "no plan for a curated route"
result ride-this-route ok "10 points of the route, planned"

open_url 'rekab://map?q=%D9%85%D8%A7%D8%B3%D9%88%D9%84%D9%87' # ماسوله
wait_for 60 'search results' on_screen 'hit-node/' || fail "«ماسوله» not found"
hide_keyboard
tap 'hit-[0-9a-f]{8}-[0-9a-f-]+'
tap open-reviews
wait_for 60 'reviews of the place' on_screen review-save || fail "the place has no reviews screen"
tap star-4
type_into review-text 'goodroad'
layout "review form"

# The photo comes from Android's own file picker. Its «Recent» list is sometimes still empty when it
# opens and stays so; opened again it has the picture.
picture_at() {
  dump | python3 -c '
import re, sys
for node in re.findall(r"<node [^>]*>", sys.stdin.read()):
    box = re.search(r"bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", node)
    if "rekab-test" in node and box:
        x1, y1, x2, y2 = map(int, box.groups())
        print((x1 + x2) // 2, (y1 + y2) // 2)
        break'
}
picked=FAIL
for try in 1 2 3; do
  tap review-photo
  sleep 5
  shot r3-picker
  at="$(picture_at)"
  if [[ -n $at ]]; then
    adb shell input tap $at
    wait_for 30 'the picked photo' on_screen picked-photo && picked=ok
    break
  fi
  log "the picker shows no picture (try $try)"
  adb shell input keyevent BACK
  wait_for 30 'the review again' on_screen review-save || fail "no way back from the picker"
done
soft pick-photo "$picked" "from Android's file picker"
tap review-save
wait_for 60 'review sent' on_screen my-review-state || fail "the review was not saved"
sleep 3
shot r4-waiting

queue="$(curl -sf -H "$staff" "$api/admin/reviews?moderation=pending&page=1")"
review="$(jq -c '.items[] | select(.kind == "places")' <<<"$queue" | head -1)"
place="$(jq -r .subjectId <<<"$review")"
[[ -n $place && $place != null ]] || fail "the review is not in the moderation queue"
soft review-photo "$([[ $(jq -r .photoUrl <<<"$review") != null ]] && echo ok || echo FAIL)" "sent with the review"
before="$(curl -sf "$api/places/$place/reviews" | jq -c '[.rating, (.items | length)]')"
again() { # the same place, opened fresh: nothing may come from the app's memory
  adb shell am force-stop "$pkg"
  launch
  wait_for 240 'home' home_shown || fail "no home screen"
  open_url "rekab://reviews/places/$place?name=Masuleh"
  wait_for 60 'reviews, opened again' on_screen reviews-rating || fail "the reviews do not open"
  sleep 3
}
again
on_screen 'resource-id="review"' && shown=yes || shown=no
post -H "$staff" "$api/admin/reviews/places/$(jq -r .id <<<"$review")/moderation" \
  -d "$(jq -c '{decision: "approved", version}' <<<"$review")" >/dev/null || fail "approval refused"
again
seen="$(dump)"
shot r5-approved-1
[[ $seen == *'۴ از ۵'* ]] && rated=yes || rated=no
for _ in 1 2 3; do
  [[ $seen == *'resource-id="review"'* ]] && break
  scroll_down 1100
  sleep 1
  seen="$(dump)"
done
shot r5-approved-2
[[ $seen == *'resource-id="review"'* ]] && after=yes || after=no
soft moderation "$([[ $before == '[null,0]' && $shown == no && $rated$after == yesyes ]] && echo ok || echo FAIL)" \
  "before approval: API $before, listed: $shown; after: rating $rated, listed $after"
adb shell am force-stop "$pkg" # the planner still holds the route
launch
wait_for 240 'home' home_shown || fail "no home screen"
