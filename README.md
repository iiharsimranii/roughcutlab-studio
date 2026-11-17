# Rough Cut Lab · Studio

The Rough Cut Lab studio app (task board, reviews, approvals, team).

## Run it on this Mac

1. Install PHP once (needs Homebrew: https://brew.sh):
   `brew install php`
2. Start it:
   `./start.sh`
3. Open http://localhost:8080. To create the first administrator, set RESET_WORKSPACE in `api/config.php` to a phrase you choose (it is `roughcutlab-setup` on this Mac), reload the page, and enter that phrase on the setup screen.

`start.sh` copies `api/config.local.php` to `api/config.php` the first time. The data is stored in `../studio-data/studio.db` (outside this folder).

## Put it on the web later (cPanel, like the Design Dimensions site)

- Upload everything in this folder (the helper files `router.php`, `start.sh`, `README.md` are blocked from the web by .htaccess) to the subdomain's folder (for example `team.roughcutlab.in`).
- Copy `api/config.sample.php` to `api/config.php` and fill in PUBLIC_URL, DATABASE_PATH (outside public_html), and EMAIL_FROM.
- Set RESET_WORKSPACE to a phrase you choose, open the site, and use that phrase on the setup screen to create the first administrator. Afterwards you can leave it or empty it, but setting it to a DIFFERENT phrase later wipes all data.
- Google sign-in redirect URI: `https://<your domain>/api/auth/google/callback`
