#!/usr/bin/env bash
# Rough Cut Labs studio: one-command server setup for an Ubuntu VM (Oracle Cloud "Always Free",
# Google Cloud e2-micro or any Ubuntu 22.04 / 24.04 server).
#
#   sudo bash oracle-setup.sh <web-address> [studio.db]
#
#   <web-address>  e.g. studio.roughcutlabs.co.in   (its DNS A record must point at this server)
#                  or   auto                         (uses a free  <ip>.sslip.io  address)
#   [studio.db]    optional: an existing database to bring across (your current data)
#
# Run it from the folder where you unzipped roughcutlab-deploy.zip. It is safe to run again
# to update the app: settings and data are kept.
#
# What it does: installs PHP + SQLite + Caddy (automatic HTTPS), opens ports 80/443, puts the
# app in /var/www/roughcutlab and the data in /var/lib/roughcutlab, writes the settings file,
# and adds two scheduled jobs: deadline reminders every 15 minutes and a daily backup
# (kept for 14 days).
set -euo pipefail

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[31mError: %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "run with sudo:  sudo bash $0 $*"
[ $# -ge 1 ] || die "usage: sudo bash $0 <web-address|auto> [studio.db]"
SRC="$(cd "$(dirname "$0")" && pwd)"
[ -f "$SRC/index.html" ] && [ -f "$SRC/api/index.php" ] || die "run this from the unzipped roughcutlab-deploy folder"

DOMAIN="$1"
IMPORT_DB="${2:-}"
APP=/var/www/roughcutlab
DATA=/var/lib/roughcutlab
CONF="$APP/api/config.php"

if [ "$DOMAIN" = "auto" ]; then
  IP="$(curl -fsS4 https://ifconfig.me || curl -fsS4 https://api.ipify.org)"
  [ -n "$IP" ] || die "could not find this server's public IP"
  DOMAIN="$(echo "$IP" | tr . -).sslip.io"
fi
[ -z "$IMPORT_DB" ] || [ -f "$IMPORT_DB" ] || die "database file not found: $IMPORT_DB"

say "Installing PHP, SQLite and the Caddy web server"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y php-fpm php-sqlite3 php-mbstring php-curl sqlite3 curl unzip debian-keyring debian-archive-keyring apt-transport-https gnupg iptables-persistent
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi
PHPV="$(php -r 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;')"
php -r 'exit(version_compare(PHP_VERSION, "8.1", ">=") ? 0 : 1);' || die "PHP $PHPV is too old; use Ubuntu 22.04 or newer"
SOCK="/run/php/php${PHPV}-fpm.sock"

say "Opening web ports 80 and 443 in the server firewall"
# Oracle's Ubuntu images reject everything except SSH by default. (Also open 80/443 in the
# VCN security list in the Oracle console; see the guide.)
for p in 80 443; do
  if ! iptables -C INPUT -p tcp -m state --state NEW --dport "$p" -j ACCEPT 2>/dev/null; then
    POS="$(iptables -L INPUT --line-numbers -n | awk '$2=="REJECT"{print $1; exit}')"
    if [ -n "$POS" ]; then iptables -I INPUT "$POS" -p tcp -m state --state NEW --dport "$p" -j ACCEPT
    else iptables -A INPUT -p tcp -m state --state NEW --dport "$p" -j ACCEPT; fi
  fi
done
netfilter-persistent save >/dev/null 2>&1 || true

say "Copying the app to $APP"
mkdir -p "$APP" "$DATA/backups"
KEEP=""
[ -f "$CONF" ] && KEEP="$(mktemp)" && cp "$CONF" "$KEEP"
# Replace the code but never the data or settings.
find "$APP" -mindepth 1 -maxdepth 1 ! -name api -exec rm -rf {} + 2>/dev/null || true
cp -a "$SRC/." "$APP/"
rm -f "$APP/router.php" "$APP/start.sh" "$APP/start-demo.sh" "$APP/oracle-setup.sh" "$APP/api/config.local.php"
rm -rf "$APP/tools" "$APP/deploy"
[ -n "$KEEP" ] && cp "$KEEP" "$CONF" && rm -f "$KEEP"

FIRST_RUN=0
if [ ! -f "$CONF" ]; then
  FIRST_RUN=1
  say "Writing settings ($CONF)"
  CRON_KEY="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 32)"
  if [ -n "$IMPORT_DB" ]; then PHRASE=""; else PHRASE="rcl-$(head -c 12 /dev/urandom | base64 | tr -dc 'a-z0-9' | head -c 10)"; fi
  cat > "$CONF" <<PHP
<?php
// Rough Cut Labs studio settings (written by oracle-setup.sh). Edit, then: sudo systemctl reload php${PHPV}-fpm
return [
  'PUBLIC_URL' => 'https://${DOMAIN}',
  'DATABASE_PATH' => '${DATA}/studio.db',
  'DEMO_MODE' => 'false',
  // Email: Oracle blocks port 25, so send through a mailbox over SMTP (e.g. your Google
  // Workspace or Zoho address with an app password).
  'EMAIL_FROM' => 'Rough Cut Labs Studio <studio@${DOMAIN}>',
  'SMTP_HOST' => '',
  'SMTP_PORT' => '465',
  'SMTP_USER' => '',
  'SMTP_PASSWORD' => '',
  'GOOGLE_CLIENT_ID' => '',
  'GOOGLE_CLIENT_SECRET' => '',
  'GOOGLE_DRIVE_API_KEY' => '',
  'TIMEZONE' => 'Asia/Kolkata',
  'REMINDER_HOURS' => '8-21',
  'CRON_KEY' => '${CRON_KEY}',
  // First-administrator setup phrase. Changing it to a new value later WIPES ALL DATA.
  'RESET_WORKSPACE' => '${PHRASE}',
];
PHP
fi
CRON_KEY="$(php -r '$c = include "'"$CONF"'"; echo $c["CRON_KEY"] ?? "";')"

if [ -n "$IMPORT_DB" ]; then
  if [ -f "$DATA/studio.db" ]; then
    cp "$DATA/studio.db" "$DATA/backups/before-import-$(date +%Y%m%d-%H%M%S).db"
  fi
  say "Bringing across your data from $IMPORT_DB"
  sqlite3 "$IMPORT_DB" "PRAGMA wal_checkpoint(TRUNCATE);" >/dev/null 2>&1 || true
  cp "$IMPORT_DB" "$DATA/studio.db"
  rm -f "$DATA/studio.db-wal" "$DATA/studio.db-shm"
fi

say "Setting file permissions"
chown -R root:root "$APP"
chown root:www-data "$CONF" && chmod 640 "$CONF"
chown -R www-data:www-data "$DATA" && chmod 750 "$DATA"

say "Configuring Caddy for https://${DOMAIN}"
cat > /etc/caddy/Caddyfile <<CADDY
${DOMAIN} {
	root * ${APP}
	encode zstd gzip

	# never served: settings, libraries, helper files
	@private path /api/config.php /api/config.sample.php /api/config.local.php /api/lib/* /README.md /ORACLE.md /oracle-setup.sh
	respond @private 404

	# the API
	@api path /api /api/*
	rewrite @api /api/index.php

	# the add-on pages
	rewrite /notes /notes.html
	rewrite /messages /messages.html
	rewrite /import /import.html
	rewrite /overview /overview.html

	php_fastcgi unix/${SOCK}

	# built assets can be cached; pages are always fresh
	@assets path *.js *.css *.woff2 *.svg *.png
	header @assets Cache-Control "public, max-age=604800"
	@pages path / /index.html /notes.html /messages.html /import.html /overview.html
	header @pages Cache-Control "no-cache"
	header {
		X-Content-Type-Options nosniff
		Referrer-Policy strict-origin-when-cross-origin
		-Server
	}

	try_files {path} /index.html
	file_server
}
CADDY
caddy validate --config /etc/caddy/Caddyfile >/dev/null
systemctl enable --now "php${PHPV}-fpm" caddy >/dev/null 2>&1
systemctl restart "php${PHPV}-fpm"
systemctl reload caddy || systemctl restart caddy

say "Scheduling reminders (every 15 min) and daily backups (kept 14 days)"
cat > /etc/cron.d/roughcutlab <<CRON
# Rough Cut Labs studio
*/15 * * * * root curl -fsS -m 60 "https://${DOMAIN}/api/cron/reminders?key=${CRON_KEY}" >/dev/null 2>&1
15 3 * * * www-data sqlite3 ${DATA}/studio.db ".backup '${DATA}/backups/studio-\$(date +\%Y\%m\%d).db'" && find ${DATA}/backups -name 'studio-*.db' -mtime +14 -delete
CRON
chmod 644 /etc/cron.d/roughcutlab

say "Checking the site"
sleep 3
CODE="$(curl -s -o /dev/null -w '%{http_code}' "https://${DOMAIN}/api/auth/me" || true)"
if [ "$CODE" = "401" ] || [ "$CODE" = "200" ]; then OK="yes"; else OK="no (got '$CODE'; HTTPS can take a minute the first time)"; fi

PHRASE_NOW="$(php -r '$c = include "'"$CONF"'"; echo $c["RESET_WORKSPACE"] ?? "";')"
cat <<DONE

------------------------------------------------------------------
 Rough Cut Labs studio is installed.

   Address:  https://${DOMAIN}
   Working:  ${OK}
   Settings: ${CONF}
   Data:     ${DATA}/studio.db   (daily backups in ${DATA}/backups)
DONE
if [ "$FIRST_RUN" = 1 ] && [ -n "$PHRASE_NOW" ]; then
cat <<DONE

   First visit: open the address, choose "Set up", and enter this
   setup phrase to create the first administrator:

       ${PHRASE_NOW}

   Keep it private. Never change it later: a new phrase wipes all data.
DONE
fi
cat <<DONE

   To update the app later: upload a new roughcutlab-deploy.zip,
   unzip it and run this script again. Data and settings are kept.
------------------------------------------------------------------
DONE
