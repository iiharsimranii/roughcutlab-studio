<?php
// Local settings for running on this Mac. For the live site, start from config.sample.php.
return [
  'PUBLIC_URL' => 'http://localhost:8080',
  'DATABASE_PATH' => __DIR__ . '/../../studio-data/studio.db',
  'DEMO_MODE' => 'false',
  'EMAIL_FROM' => 'Rough Cut Labs Studio <studio@roughcutlab.test>',
  // Emails are not sent from this Mac. They are saved in studio-data/outbox and their links
  // are printed in the server's Terminal tab. Remove this line on the live site.
  'EMAIL_OUTBOX' => __DIR__ . '/../../studio-data/outbox',
  // Deadline reminders use this timezone and only go out between 8:00 and 21:00 (REMINDER_HOURS).
  'TIMEZONE' => 'Asia/Kolkata',
  'SMTP_HOST' => '', 'SMTP_PORT' => '465', 'SMTP_USER' => '', 'SMTP_PASSWORD' => '',
  'GOOGLE_CLIENT_ID' => '', 'GOOGLE_CLIENT_SECRET' => '', 'GOOGLE_DRIVE_API_KEY' => '',
  'RESET_WORKSPACE' => '',
];
