# Host the studio free on Oracle Cloud ("Always Free")

About an hour, once. You get a small server that is free with no end date, runs all the time,
and keeps the studio's data on its own disk. Everything below happens in your browser and in
the Mac's **Terminal** app.

You need: a card for Oracle's identity check (not charged), the file
`roughcutlab-deploy.zip`, and, if you want `studio.roughcutlabs.co.in`, access to the domain's
DNS settings (whoever manages roughcutlabs.co.in).

---

## 1. Create the Oracle account

1. Go to **cloud.oracle.com** and choose **Sign up** / **Start for free**.
2. **Home region: pick India West (Mumbai) or India South (Hyderabad).** It cannot be changed
   later, and free servers can only be made in the home region.
3. Verify with your card. Oracle places a small temporary hold and releases it; Always Free
   resources are never billed.

## 2. Make the server

Console → **Compute → Instances → Create instance**.

| Setting | Choose |
|---|---|
| Name | `roughcutlab` |
| Image | **Canonical Ubuntu 24.04** (Change image → Ubuntu) |
| Shape | **Ampere → VM.Standard.A1.Flex**, 1 OCPU, 6 GB memory (free up to 4 OCPU / 24 GB) |
| Networking | Create new virtual cloud network, **public subnet**, **Assign a public IPv4 address: Yes** |
| SSH keys | **Generate a key pair for me** → **Save private key** (keep this file safe) |
| Boot volume | Leave as is (free up to 200 GB) |

Press **Create**. After a minute it shows **Running** and a **Public IP address**; note it.

> "Out of capacity"? Try another *Availability domain* in the same screen, try again later, or
> pick the shape **VM.Standard.E2.1.Micro** (also free, smaller but enough for a small team).

## 3. Open the web ports

Instance page → **Subnet** link → **Security Lists** → the default list → **Add Ingress Rules**:

- Source CIDR `0.0.0.0/0`, IP protocol **TCP**, Destination port **80**. Add.
- Same again with port **443**.

(The setup script opens the server's own firewall too; both are needed.)

## 4. Point a web address at it (optional but nicer)

In the DNS settings for **roughcutlabs.co.in**, add an **A record**:

- Name / host: `studio`
- Value / points to: the server's public IP
- TTL: automatic / 300

Skip this for now if you like: the script can use a free address like
`140-238-12-34.sslip.io` instead (use `auto` in step 6). You can switch later.

## 5. Upload the studio

On your Mac, open **Terminal** and run (replace the key file name and the IP):

```bash
chmod 400 ~/Downloads/ssh-key-2026-11-18.key
```

```bash
scp -i ~/Downloads/ssh-key-2026-11-18.key ~/Downloads/roughcutlab-deploy.zip ubuntu@140.238.12.34:~
```

To bring your current data across (people, tasks, notes, messages), upload it too:

```bash
scp -i ~/Downloads/ssh-key-2026-11-18.key ~/claude/studio-data/studio.db ubuntu@140.238.12.34:~
```

Type `yes` if asked about the fingerprint.

## 6. Install

Connect to the server:

```bash
ssh -i ~/Downloads/ssh-key-2026-11-18.key ubuntu@140.238.12.34
```

Then, on the server:

```bash
sudo apt-get update && sudo apt-get install -y unzip && unzip -o roughcutlab-deploy.zip -d roughcutlab && cd roughcutlab
```

and one of these:

```bash
sudo bash oracle-setup.sh studio.roughcutlabs.co.in
```

```bash
sudo bash oracle-setup.sh studio.roughcutlabs.co.in ~/studio.db
```

(the second brings your current data; use `auto` instead of the address if you skipped step 4).

It takes a few minutes and ends with a summary: the address, and for a fresh start a
**setup phrase**.

## 7. First visit

Open the address. HTTPS is set up automatically (it can take a minute the first time).

- **Fresh start:** choose **Set up**, enter the setup phrase, and create the first
  administrator. Then invite the team from Settings → People.
- **Brought your data:** just sign in with your usual account.

## 8. Email (invites and password resets)

Oracle blocks normal mail sending, so send through a mailbox over SMTP, for example a Google
Workspace or Zoho address with an **app password**. On the server:

```bash
sudo nano /var/www/roughcutlab/api/config.php
```

Fill in `EMAIL_FROM`, `SMTP_HOST` (e.g. `smtp.gmail.com`), `SMTP_PORT` `465`, `SMTP_USER`,
`SMTP_PASSWORD`. Save (Ctrl+O, Enter, Ctrl+X), then:

```bash
sudo systemctl reload php*-fpm
```

## Updating the studio later

Build a new `roughcutlab-deploy.zip`, upload it as in step 5, then on the server:

```bash
unzip -o roughcutlab-deploy.zip -d roughcutlab && cd roughcutlab && sudo bash oracle-setup.sh studio.roughcutlabs.co.in
```

Settings and data are kept.

## Backups

The server saves a copy of the database every night at 03:15 and keeps 14 days, in
`/var/lib/roughcutlab/backups`. To download today's data to your Mac:

```bash
ssh -i ~/Downloads/ssh-key-2026-11-18.key ubuntu@140.238.12.34 "sudo sqlite3 /var/lib/roughcutlab/studio.db '.backup /tmp/studio-backup.db' && sudo chmod 644 /tmp/studio-backup.db"
```

```bash
scp -i ~/Downloads/ssh-key-2026-11-18.key ubuntu@140.238.12.34:/tmp/studio-backup.db ~/Downloads/
```

## Good to know

- **Idle servers.** Oracle may reclaim Always Free servers that sit almost unused for a week.
  To avoid that, upgrade the account to **Pay As You Go** (Billing → Upgrade). Always Free
  resources stay free; set a **budget alert** of ₹100 so you hear about any charge at all.
- **Keep the setup phrase.** Never change `RESET_WORKSPACE` to a new value later: a new
  phrase wipes all data. Leaving it as is, or empty, is safe.
- **The key file is the server's front door.** Keep it private and backed up; without it you
  cannot log in to the server.
