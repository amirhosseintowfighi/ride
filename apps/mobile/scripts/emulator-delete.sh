# The rider deletes the account: gone from the API, the storage and the phone. Last, because nothing
# can follow it. Sourced by emulator-check.sh after emulator-screens.sh ($api, $staff, $place, $phone).
back_online
staff_in
rider() { curl -sf -H "$staff" "$api/admin/users?q=$phone"; }
in_files() { adb shell "run-as $pkg sh -c 'ls $1'" </dev/null 2>/dev/null | tr -d '\r' | tr '\n' ' '; }
mine="$(rider | jq -c '.items[0] | [.hazards, .reviews]')"
[[ $mine =~ ^\[[1-9][0-9]*,[1-9][0-9]*\]$ ]] || fail "the rider has no hazards and reviews to delete: $mine"
[[ $(in_files files) == *trips* ]] || fail "no saved trip on the phone to delete"

open_url 'rekab://profile'
tap open-delete-account
wait_for 30 'delete screen' on_screen delete-account-screen || fail "no screen to delete the account"
layout "delete account"
shot d1-delete
tap delete-account
wait_for 10 'the second question' on_screen keep-account || fail "no second question"
layout "delete account, asked again"
shot d2-asked
[[ $(rider | jq .total) == 1 ]] || fail "deleted at the first tap"
tap delete-account-now
wait_for 60 'the end' on_screen 'حسابت پاک شد' || fail "no word that the account is gone"
shot d3-deleted
tap android:id/button1 # the button of Android's own dialog
wait_for 60 'sign-in' on_screen phone-input || fail "not at sign-in"
soft delete-server "$([[ $(rider | jq .total) == 0 ]] && echo ok || echo FAIL)" "had [hazards, reviews] $mine, accounts now: $(rider | jq .total)"
reviews="$(curl -sf "$api/places/$place/reviews" | jq '.items | length')"
soft delete-review "$([[ $reviews == 0 ]] && echo ok || echo FAIL)" "reviews of the place now: $reviews"
left="$(in_files files) | $(in_files cache)"
[[ $left =~ (rides|trips|fills.json|hazards.json|totals.json|rekab-|Audio) ]] && v=FAIL || v=ok
soft delete-phone "$v" "left on the phone: $left"
[[ $left == *packs* ]] && v=ok || v=FAIL
soft delete-keeps-maps "$v" "the downloaded map stays"
