#!/usr/bin/env bash
# Demo proof: consent is enforced by the server, not the app (DESIGN.md §1).
# 1. No token -> 401.  2. A practises with B's shared details.  3. B revokes.
# 4. A's very next turn is refused (403), with or without the app.
# Every step asserts its HTTP status; the script exits non-zero if any check fails.
#
# The proof only holds when the old client-trusting routes are off. They are off by default since
# phase F; the script refuses to run if someone started the server with LEGACY_API=1.
#   npm start                                  # terminal 1
#   npm run seed:demo                          # copy the export line it prints
#   bash scripts/demo/consent-proof.sh
set -euo pipefail
: "${BASE:?export BASE, A_TOKEN and B_TOKEN from npm run seed:demo}"
: "${A_TOKEN:?}" "${B_TOKEN:?}"
API="$BASE/api/v2"
J='Content-Type: application/json'
FAILED=0
show() { printf '\n\033[1m%s\033[0m\n' "$1"; }

# expect STATUS curl-args... : runs the request, prints the body, checks the status.
expect() {
  local want="$1"; shift
  local out code
  out=$(curl -s -w '\n%{http_code}' "$@")
  code="${out##*$'\n'}"
  BODY="${out%$'\n'*}"
  echo "$BODY"
  if [[ "$code" == "$want" ]]; then
    printf '\033[32m-> HTTP %s (expected %s) PASS\033[0m\n' "$code" "$want"
  else
    printf '\033[31m-> HTTP %s (expected %s) FAIL\033[0m\n' "$code" "$want"
    FAILED=1
  fi
}

show "0. Preflight: the old client-trusting routes must be off"
legacy=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/chat" -H "$J" -d '{}')
if [[ "$legacy" != "404" ]]; then
  printf '\033[31mThe old /api/chat route is reachable (HTTP %s). This is not a consent proof.\nRestart the server without LEGACY_API=1.\033[0m\n' "$legacy"
  exit 2
fi
echo "/api/chat -> 404 (off)"

show "1. No token: the server refuses"
expect 401 -X POST "$API/sessions" -H "$J" -d '{"scenario":"boundaries","scene":"cafe","mode":"personalised"}'

show "2. Phone A starts personalised practice (built from B's shared details only)"
# Not "boundaries": that scenario gives no live tip (the report says how it went instead), and the next step shows the tip.
expect 201 -X POST "$API/sessions" -H "$J" -H "Authorization: Bearer $A_TOKEN" \
  -d '{"scenario":"short_answers","scene":"cafe","mode":"personalised"}'
SESSION=$(echo "$BODY" | sed -E 's/.*"sessionId":"([^"]+)".*/\1/')

show "   A crosses B's boundary: the live nudge fires"
expect 200 -X POST "$API/sessions/$SESSION/turns" -H "$J" -H "Authorization: Bearer $A_TOKEN" \
  -d "{\"utteranceId\":\"demo-$RANDOM-$RANDOM-1\",\"text\":\"So how much do you earn?\"}"
if [[ "$BODY" == *'"nudge":{'* ]]; then
  printf '\033[32m-> the live tip is in the reply PASS\033[0m\n'
else
  printf '\033[31m-> no live tip in the reply FAIL\033[0m\n'
  FAILED=1
fi

show "3. Phone B withdraws consent"
expect 200 -X POST "$API/me/consent/revoke" -H "Authorization: Bearer $B_TOKEN" >/dev/null
echo "revoked"

show "4. Phone A's next turn: refused by the server"
expect 403 -X POST "$API/sessions/$SESSION/turns" -H "$J" -H "Authorization: Bearer $A_TOKEN" \
  -d "{\"utteranceId\":\"demo-$RANDOM-$RANDOM-2\",\"text\":\"Okay, what do you do on weekends?\"}"

show "   Even starting a new personalised session is refused"
expect 403 -X POST "$API/sessions" -H "$J" -H "Authorization: Bearer $A_TOKEN" \
  -d '{"scenario":"boundaries","scene":"cafe","mode":"personalised"}'

if [[ "$FAILED" != 0 ]]; then
  printf '\n\033[31mCONSENT PROOF FAILED\033[0m\n'
  exit 1
fi
printf '\n\033[32mCONSENT PROOF PASSED\033[0m\n'
