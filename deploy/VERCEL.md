# Put the studio on Vercel (free, no credit card)

The studio runs on **Vercel** (the website and PHP app) with its data in **Turso** (a free
hosted SQLite database). Both sign up with GitHub and need no card. About 20 minutes.
After that, every push to GitHub updates the live studio by itself.

> Vercel's free **Hobby** plan is meant for personal, non-commercial use. For a company studio
> Vercel's terms ask for the **Pro** plan (about $20 a month). Starting on Hobby works; upgrade
> when you are ready.

---

## 1. Make the database (Turso)

1. Go to **turso.tech**, choose **Sign up**, and continue with **GitHub**.
2. **Create database** → name `roughcutlab` → location **Mumbai (aws-ap-south-1)** (same city
   as the Vercel servers below, so pages stay fast).
3. Open the database and copy its **URL**. It looks like
   `libsql://roughcutlab-yourname.aws-ap-south-1.turso.io`.
4. **Create token** (Generate Token / Create database token) → no expiry → **copy the token**.
   Keep it private: it is the key to all your data. Don't paste it in chat.

## 2. Bring your current data across (optional)

Skip this to start fresh. To keep your people, tasks, notes and messages, open **Terminal** on
this Mac and run:

```bash
php ~/claude/roughcutlab/tools/turso-import.php ~/claude/studio-data/studio.db
```

It asks for the URL and the token (the token is typed hidden), copies everything and prints a
count per table.

## 3. Put the app on Vercel

1. Go to **vercel.com**, **Sign up** → **Continue with GitHub** (use the `iiharsimranii` account).
   Choose the free Hobby plan.
2. **Add New… → Project** → find **roughcutlab-studio** → **Import**. (If it isn't listed,
   click "Adjust GitHub App Permissions" and give Vercel access to that repository.)
3. On the configure screen:
   - **Framework Preset:** Other
   - **Root Directory:** leave as is
   - **Build Command / Output Directory:** leave empty
4. Open **Environment Variables** and add these (name → value):

| Name | Value |
|---|---|
| `TURSO_DATABASE_URL` | the URL from step 1 |
| `TURSO_AUTH_TOKEN` | the token from step 1 |
| `PUBLIC_URL` | `https://roughcutlab-studio.vercel.app` (change later if you add your own domain) |
| `DEMO_MODE` | `false` |
| `TIMEZONE` | `Asia/Kolkata` |
| `REMINDER_HOURS` | `8-21` |
| `CRON_SECRET` | any long random text, e.g. from `openssl rand -hex 24` in Terminal |
| `RESET_WORKSPACE` | **only for a fresh start** (you skipped step 2): a setup phrase you choose, e.g. `rcl-start-2026`. Leave it out if you imported your data. |

5. Press **Deploy**. In about a minute you get the address, e.g.
   `https://roughcutlab-studio.vercel.app`. If Vercel chose a different address, update
   `PUBLIC_URL` to match (Settings → Environment Variables) and redeploy (Deployments → ⋯ → Redeploy).

## 4. First visit

- **Imported your data:** sign in with your usual email and password.
- **Fresh start:** choose **Set up**, enter the `RESET_WORKSPACE` phrase, and create the first
  administrator. Never change that phrase later: a new phrase wipes all data.

Then invite the team from **Settings → People**.

## 5. Your own address (optional)

Vercel project → **Settings → Domains** → add `studio.roughcutlabs.co.in`. Vercel shows a DNS
record to add (a **CNAME** to `cname.vercel-dns.com`); whoever manages the roughcutlabs.co.in
domain adds it. HTTPS is automatic. Then set `PUBLIC_URL` to `https://studio.roughcutlabs.co.in`
and redeploy.

## 6. Email (invites and password resets)

Vercel cannot send mail by itself. Add an SMTP mailbox (for example Google Workspace or Zoho
with an app password) as environment variables, then redeploy:

`EMAIL_FROM` (e.g. `Rough Cut Labs Studio <studio@roughcutlabs.co.in>`), `SMTP_HOST`
(e.g. `smtp.gmail.com`), `SMTP_PORT` (`465`), `SMTP_USER`, `SMTP_PASSWORD`.

Until then, invite links are shown in Settings → People to copy and send yourself.

---

## How it works

- **Updates:** push to the `main` branch on GitHub and Vercel deploys it automatically.
- **Reminders:** Vercel's free plan runs scheduled jobs once a day, so deadline reminders go out
  every morning at 9:00 IST, and also whenever anyone has the studio open (at most every 30
  minutes).
- **Backups:** Turso keeps point-in-time history of the database. You can also export it any time
  from the Turso dashboard.
- **Speed:** the app runs in Vercel's Mumbai region next to the Mumbai database. The first
  request after a quiet spell takes a moment longer while Vercel wakes the app up.
- **Files kept out of Vercel** (`.vercelignore`): local scripts, the tools folder, settings files
  and any `.db` file.
