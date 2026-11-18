<?php
// Copy this file to config.php (same folder) and fill it in. config.php is never served
// to browsers and is not overwritten when you upload a new version of the app.
return [
  // The address people use. Used in invite and password-reset links.
  'PUBLIC_URL' => 'https://team.roughcutlab.in',

  // The database file. Keep it OUTSIDE public_html so it can never be downloaded.
  // Use your hosting account's home folder.
  'DATABASE_PATH' => '/home/YOURACCOUNT/studio-data/studio.db',

  // Keep the same value the old Render site used ('true' or 'false'). 'false' turns the
  // fictional demo accounts off.
  'DEMO_MODE' => 'false',

  // Emails (invitations, password resets). An address on your own domain, created in
  // cPanel → Email Accounts. With only EMAIL_FROM set, mail goes out through the server.
  'EMAIL_FROM' => 'Rough Cut Labs Studio <studio@roughcutlab.in>',
  // Optional: send through that mailbox over SMTP instead (often better delivery).
  'SMTP_HOST' => '',          // e.g. mail.roughcutlab.in
  'SMTP_PORT' => '465',
  'SMTP_USER' => '',          // the full email address
  'SMTP_PASSWORD' => '',

  // Optional: "Continue with Google". Redirect URI to register in Google Cloud:
  // https://team.roughcutlab.in/api/auth/google/callback
  'GOOGLE_CLIENT_ID' => '',
  'GOOGLE_CLIENT_SECRET' => '',
  // Optional: checks whether submitted Drive links are shared publicly.
  'GOOGLE_DRIVE_API_KEY' => '',

  // Deadline reminders: the studio's timezone (https://www.php.net/timezones) and the hours
  // reminders may be sent, as "from-until" in 24h time.
  'TIMEZONE' => 'Asia/Kolkata',
  'REMINDER_HOURS' => '8-21',
  // Optional: lets a cron job send reminders even when nobody has the studio open. Choose a long
  // random string, then add a cron job in cPanel that opens
  // https://YOUR-DOMAIN/api/cron/reminders?key=THAT-STRING every 30 minutes. Leave empty to turn off.
  'CRON_KEY' => '',

  // One-time wipe of ALL data, then a setup screen for the first administrator.
  // Leave empty unless you really want to start over.
  'RESET_WORKSPACE' => '',
];
