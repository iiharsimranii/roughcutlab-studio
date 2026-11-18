#!/bin/sh
# Puts the studio on the internet from this Mac with a free Cloudflare quick tunnel.
#   ~/claude/roughcutlab/start-public.sh
# Starts the studio if it is not running, opens the tunnel, writes the new public address into
# api/config.php (so invite and password-reset links use it) and prints the link to share.
# Keeps the Mac awake while it runs. Stop with Ctrl+C. The link changes every time you start it.
# Needs: brew install cloudflared
cd "$(dirname "$0")" || exit 1
command -v cloudflared >/dev/null || { echo "Install the tunnel tool first:  brew install cloudflared"; exit 1; }
[ -f api/config.php ] || cp api/config.local.php api/config.php

if ! curl -s -o /dev/null -m 2 "http://[::1]:8080/api/auth/me" && ! curl -s -o /dev/null -m 2 "http://127.0.0.1:8080/api/auth/me"; then
  echo "Starting the studio on this Mac..."
  PHP="$(command -v php || echo /opt/homebrew/bin/php)"
  PHP_CLI_SERVER_WORKERS=8 "$PHP" -S localhost:8080 router.php >/tmp/roughcutlab-server.log 2>&1 &
  SERVER_PID=$!
  sleep 1
fi
if curl -s -o /dev/null -m 2 "http://[::1]:8080/api/auth/me"; then TARGET="http://[::1]:8080"; else TARGET="http://127.0.0.1:8080"; fi

LOG="$(mktemp -t rcl-tunnel)"
echo "Opening the public link (this takes a few seconds)..."
caffeinate -dims cloudflared tunnel --no-autoupdate --url "$TARGET" >"$LOG" 2>&1 &
TUNNEL_PID=$!
trap 'kill $TUNNEL_PID ${SERVER_PID:-} 2>/dev/null; rm -f "$LOG"; echo; echo "Stopped. The public link no longer works."; exit 0' INT TERM

URL=""
i=0
while [ -z "$URL" ] && [ $i -lt 60 ]; do
  URL="$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG" | head -1)"
  i=$((i + 1)); sleep 1
done
[ -n "$URL" ] || { echo "Could not open the tunnel. Details:"; cat "$LOG"; kill $TUNNEL_PID 2>/dev/null; exit 1; }

sed -i '' "s#'PUBLIC_URL' => '[^']*'#'PUBLIC_URL' => '$URL'#" api/config.php
echo
echo "  The studio is live at:  $URL"
echo
echo "  Share that link with the team. It works while this window stays open and the Mac"
echo "  stays on (lid open). Press Ctrl+C to stop."
wait $TUNNEL_PID
