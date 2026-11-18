#!/bin/sh
# Runs a separate DEMO copy of the Rough Cut Lab studio, full of fictional people, tasks,
# notes and messages, so you can try everything without touching your real studio.
#
#   Demo:        http://127.0.0.1:8081   (all demo accounts use the password demo-studio-2026)
#   Your studio: http://localhost:8080   (start.sh)
#
# The demo uses 127.0.0.1 instead of localhost on purpose: browsers share sign-in cookies
# between localhost:8080 and localhost:8081, so using the same name would sign you out of
# your real studio. Its data lives in ../studio-data/demo.db; delete that file to start fresh.
cd "$(dirname "$0")"
PHP="${PHP:-$(command -v php)}"
for p in /opt/homebrew/bin/php /usr/local/bin/php; do [ -z "$PHP" ] && [ -x "$p" ] && PHP="$p"; done
if [ -z "$PHP" ]; then echo "PHP not found. Install it with: brew install php"; exit 1; fi
if curl -s -o /dev/null http://127.0.0.1:8081/ 2>/dev/null; then
  echo "The demo is already running → http://127.0.0.1:8081"; exit 0
fi
mkdir -p ../studio-data
echo "Rough Cut Lab DEMO → http://127.0.0.1:8081  (password for every demo account: demo-studio-2026)"
echo "Ctrl+C to stop."
DEMO_MODE=true \
DATABASE_PATH="$(cd .. && pwd)/studio-data/demo.db" \
PUBLIC_URL=http://127.0.0.1:8081 \
EMAIL_OUTBOX="$(cd .. && pwd)/studio-data/demo-outbox" \
RESET_WORKSPACE= \
export PHP_CLI_SERVER_WORKERS="${PHP_CLI_SERVER_WORKERS:-8}"  # several requests at once
exec "$PHP" -S 127.0.0.1:8081 router.php
