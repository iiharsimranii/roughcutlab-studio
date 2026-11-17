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

## Look and extras

- `rcl-glass.css`: the iOS-style look (light and dark): solid, readable content surfaces with frosted glass only on the sidebar, menus and sheets. It loads after the main stylesheet. Delete its line in `index.html` to go back to the plain look.
- `rcl-extras.js`: the show/hide eye on every password field.
- When you change either file, bump the `?v=` number in `index.html` so browsers fetch the new copy.

## Forgot password

- On the live site, reset emails go out through EMAIL_FROM (cPanel mail) or SMTP.
- On this Mac, emails are not sent. They are saved in `../studio-data/outbox/`, and the reset link is printed in the server's Terminal tab. Open that link to choose a new password.
- Admins can also set a new password for anyone from Settings → People.

## Pop-up notifications

Everything the studio notifies about (assigned to you, waiting for your approval, approved,
changes requested, comments, blocked/unblocked, delivered, sign-up requests) also pops up as a
computer notification, from `rcl-extras.js`:

- After signing in, a card asks "Get notified on this computer". Click **Turn on** and allow it.
- Pop-ups appear while the studio is open in a browser tab (it can be in the background) and
  you're not looking at it. While you're using the studio, the sidebar bell shows them instead.
- Clicking a pop-up opens that task.
- On a Mac, Chrome must also be allowed in System Settings → Notifications → Google Chrome.
- On the live site this needs https (already set up by .htaccess).

## Notes

`/notes` (also linked as **Notes** in the sidebar) is a notebook for everyone in the studio:

- Notes are private to their author. Turn on **Share with team** to let everyone read a note
  (only the author can edit or delete it).
- Pin important notes to the top, search them, and filter by All / Mine / Shared.
- Link a note to a task by typing its number (e.g. RCL-12). The link opens the task.
- Notes save automatically as you type.

Files: `notes.html`, `rcl-notes.js`, `rcl-notes.css`, and `api/lib/notes.php` (the `notes`
table is created automatically on first use).

## Messages

`/messages` (also **Messages** in the sidebar, with an unread badge) is team chat:

- **Everyone**: one channel for the whole studio. It shows an unread badge but doesn't send notifications.
- **People**: everyone in the studio is listed under the conversations. Click a person to open
  your chat with them (with its full history) or start one. A link like `/messages#to=12`
  opens a chat with person 12 directly.
- **Private chats and groups**: click **New message**, pick one person for a private chat or
  several for a group (with an optional name). Starting a chat with someone you already talk
  to reopens that chat.
- **Link tasks**: type a task number (RCL-12) anywhere in a message, or use **Link task** to
  browse every task you can see (grouped by stage, scrollable) or search by name or number. Linked tasks show as cards with their stage; clicking opens the task.
  People only see a card for tasks they are allowed to see.
- **From a task**: open any task and click **Message** (next to Save). Choose:
  - **Task chat**: one chat per task with everyone working on it (creator, assignee, approvers,
    delivery owner). It is created the first time and reopened after that, so its history stays
    together. People who join the task later are added when the chat is next opened.
  - **Everyone**, any existing chat, or any person.
  Messages opens with the task number already typed, so it shows as a task card when sent.
- New messages in private and group chats notify the people in them (and pop up on their
  computer if they turned that on). One notification per burst of messages.
- Delete your own messages with the × next to them. Enter sends, Shift+Enter adds a new line.

Files: `messages.html`, `rcl-messages.js`, `rcl-messages.css`, `api/lib/messages.php`.

## Demo copy (to try everything)

```
./start-demo.sh
```

Opens a separate demo studio at **http://127.0.0.1:8081** with fictional people, clients, tasks,
notes and messages. Your real studio and its data are not touched. Every demo account uses the
password `demo-studio-2026`, or just click a person on the sign-in page.

| Person | Role | What to try |
|---|---|---|
| Aanya Shah | Creative Head | Approve or request changes, team notes, unread chats |
| Rohan Mehta | Video Editor | Submit versions, his private edit notes |
| Meera Kapoor | Graphic Designer | A blocked task, poster notes |
| Kabir Sethi | Account Manager | Create and assign tasks, second approval step, deliveries |
| Nisha Rao | Marketing Recipient (client) | Only sees delivered Halden Audio work |
| Studio Admin | Administrator | Settings, people, roles |

Use 127.0.0.1 (not localhost) for the demo: browsers share sign-in cookies across ports on the
same name, so the demo would otherwise sign you out of your real studio. Delete
`../studio-data/demo.db` to reset the demo.

## Review notes (timecoded)

Open any task and use **Review notes** (above the brief):

- Type a note and press Enter. Start it with a timecode (`0:12`, `12:04`, `1:02:03`) to pin it to
  a moment in the cut, e.g. `0:12 hold the product turn longer`. Without one it is a general note.
- Each note is a checkbox. The editor ticks it when fixed; it records the version
  ("Done in v2 by Rohan") and moves under **Show N done**.
- Open notes are sorted by timecode. Notes from an earlier version that are still open show
  "From v1 · still open", so nothing gets lost when a new version is submitted.
- The person doing the work is notified when notes arrive (one notice per 15 minutes of
  adding), and the reviewer(s) are notified when the last open note is ticked.
- Anyone who can fully see the task can add and tick notes; only the author can edit or
  delete their own. Clients who only see delivered work cannot see internal review notes.

Files: `rcl-review.js`, styles in `rcl-glass.css`, `api/lib/review_notes.php` (table `review_notes`).

## Deadline reminders

The studio creates notifications (bell + computer pop-up) so nothing slips:

- **Due dates:** "is due tomorrow", "is due today", and "is overdue by N days" at 1, 3 and 7
  days late. They go to whoever has to act next on the task (the editor, the approver, the
  person delivering...). The task's creator is also told the first time it goes overdue.
- **Approvals:** the current approver is nudged after a version has waited 1, 2 and 4 days, and
  again when a review deadline arrives or passes.
- Each reminder is sent once, and only the latest applicable step is sent, so a task ignored
  for a week produces one message, not a pile. Delivered and backlog tasks are never reminded.
- Reminders only go out between 8:00 and 21:00 in the studio's timezone.

Settings in `api/config.php` (see `config.sample.php`): `TIMEZONE` (default UTC, so set yours,
e.g. `Asia/Kolkata`), `REMINDER_HOURS` (default `8-21`) and an optional `CRON_KEY`.

It checks automatically (at most every 30 minutes) while anyone has the studio open. To also send
reminders when nobody is online, set `CRON_KEY` to a long random string and add a cPanel cron job
(every 30 minutes) that fetches `https://YOUR-DOMAIN/api/cron/reminders?key=THE-KEY`.

Heads-up: `RESET_WORKSPACE` wipes all data when its value changes, except in demo mode.

## @mentions

Type `@` in the Messages box or in a task comment box and pick a person (↑ ↓, Enter or Tab to
choose, Esc to close). The person gets a notification and pop-up, even in a busy channel such as
Everyone:

- In messages: "Kabir mentioned you in Everyone: …". It replaces the normal message notice, so
  nobody gets two. Mentions show highlighted in the chat (yours stands out more).
- In task comments: "Kabir mentioned you in a comment on …". Only people who can see the task
  are notified; mentioning someone who can't (for example a client on unfinished work) does
  nothing.
- A first name works when only one person has it (`@Rohan`); otherwise use the full name.
  Email-like text (`a@b.com`) is never treated as a mention.

Files: `rcl-mentions.js` (the picker), `api/lib/mentions.php`.

## Import a content calendar

**Import** in the sidebar (shown to people who can create tasks) turns an Excel or CSV content
calendar into tasks:

1. Drop in an `.xlsx` or `.csv` file (or paste rows copied from Excel). It is read in your
   browser; nothing is uploaded until you click Import. A template can be downloaded on the page.
2. **Match your columns.** Headings like Deadline / Due / Post date, Client / Brand, Project /
   Campaign, Task title, Brief, Assigned to, Priority and Approver are recognised automatically.
   "Task" next to a separate "Task title" (for example Reel, Carousel) and any other columns
   (Platform, Format...) are added to the task's brief. Fix any guess in the dropdowns. Merged
   cells are filled in; "Blank cells repeat the row above" handles dates/clients left blank.
3. **Handing out the work.** Rows with no assignee are allotted automatically to the person with
   the fewest open tasks (counting what has already been allotted in this import), so the work is
   spread evenly. Pick who can receive work, a default approver and the delivery owner. A name in
   the sheet ("Rohan") is matched to a person.
4. **Check, then import.** Every row is previewed with problems flagged (unknown client, no
   title, a date that can't be read, a person who can't be assigned work...) and rows that already
   exist are skipped. Problem rows are left out; fix them in the sheet and upload again.
5. Each person receives one notification for the whole batch ("assigned you 3 new tasks").

Administrators can also tick "Create clients and projects that don't exist yet". Up to 500 rows
at a time. `.xls` and Numbers files need to be saved as `.xlsx` or CSV first.

Files: `import.html`, `rcl-import.js`, `rcl-import.css`, `api/lib/import.php`.
