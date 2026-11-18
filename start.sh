#!/bin/sh
# Runs the Rough Cut Lab studio at http://localhost:8080
cd "$(dirname "$0")"
PHP="${PHP:-$(command -v php)}"
for p in /opt/homebrew/bin/php /usr/local/bin/php; do [ -z "$PHP" ] && [ -x "$p" ] && PHP="$p"; done
if [ -z "$PHP" ]; then echo "PHP not found. Install it with: brew install php"; exit 1; fi
[ -f api/config.php ] || cp api/config.local.php api/config.php
if curl -s -o /dev/null http://localhost:8080/ 2>/dev/null; then
  echo "Rough Cut Lab is already running → http://localhost:8080"; exit 0
fi
echo "Rough Cut Lab studio → http://localhost:8080  (Ctrl+C to stop)"
export PHP_CLI_SERVER_WORKERS="${PHP_CLI_SERVER_WORKERS:-8}"  # several requests at once
exec "$PHP" -S localhost:8080 router.php
