#!/bin/sh
# Runs the Rough Cut Lab studio at http://localhost:8080
cd "$(dirname "$0")"
PHP="${PHP:-$(command -v php || echo ./bin/php)}"
echo "Rough Cut Lab studio → http://localhost:8080  (Ctrl+C to stop)"
[ -f api/config.php ] || cp api/config.local.php api/config.php
exec "$PHP" -S localhost:8080 router.php
