# Other People's Tuesdays

A multilingual archive of ordinary Tuesdays.

## Local development

Needs Node 23.4 or newer.

    npm install
    cp .env.example .env      # set ADMIN_PASSWORD
    npm run seed              # optional: fictional test diaries
    npm run dev               # http://localhost:3000, admin at /admin
    npm test

## Where things are

| What | Where |
| --- | --- |
| Interface words, including the homepage headline | `locales/<code>.json` |
| About, privacy, legal and consent text | `content/<code>/*.md` |
| Original sketch / cut-out artwork | `artwork/`, `public/art/` (`npm run artwork`) |
| Database schema | `migrations/` (applied on start, or `npm run migrate`) |
| Database access / photo storage | `src/submissions.js`, `src/storage.js` |
| Pages / routes | `src/views/`, `src/routes/` |

Restart the server after editing locale files.

**Add a language:** copy `locales/en.json` to `locales/<code>.json`, translate it, set `name` and `dir` (`rtl` for Arabic and similar), and add `content/<code>/`. Missing text falls back to English. Check the layout in a right-to-left language before launch.

**Translations of diaries** are entered by hand in the admin and labelled human or machine. No diary text is sent to a translation service.

## Notifications

Set `SMTP_URL`, `NOTIFY_EMAIL` and `BASE_URL` to get an email for each new submission and removal request. The email holds only a link to the admin, no diary content. If sending fails, the submission is still saved and the error is logged. Some hosts block mail ports 25 and 465; use 587.

## Deployment

For a Hetzner server with HTTPS, follow [HETZNER.md](HETZNER.md).

Run the Docker image (or `npm start` with `NODE_ENV=production`) behind HTTPS, with one instance and a persistent volume at `/data`.

    docker build -t tuesdays .
    docker run -p 3000:3000 -v tuesdays:/data --env-file .env tuesdays

Set `TRUST_PROXY=1` behind a reverse proxy, and allow request bodies of 80 MB. Photos can go to a private S3-compatible bucket with `STORAGE=s3`.

**Backups:** copy the whole data volume while the app is stopped, or use `sqlite3 tuesdays.db ".backup copy.db"` plus `photos/`. The admin JSON export contains no image files. Deleted diaries remain in older backups, so limit how long you keep them.

## Render

`render.yaml` sets up one web service in Frankfurt with a 1 GB disk at `/var/data`. Put this folder in its own private Git repository, then in Render choose New → Blueprint. Enter `ADMIN_PASSWORD`, `BASE_URL` and `CONTACT_EMAIL` when asked. A disk means a short downtime on each deploy and a single instance.

After the first deploy, log in and open `/admin/ip`. It should show your own public address. If not, adjust `TRUST_PROXY`, otherwise all visitors share one rate limit.

## Scheduled backups to a Mac

Create `.env.backup` (never committed):

    BACKUP_URL=https://your-site.onrender.com
    BACKUP_PASSWORD=your-admin-password

Run `npm run backup` once to check it, then `npm run backup:schedule` for a daily copy. Copies go to `~/TuesdayBackups` (change with `BACKUP_DIR`), and the latest 8 are kept (`BACKUP_KEEP`). They contain unpublished diaries, so keep the disk encrypted. To view one: `DATA_DIR=~/TuesdayBackups/<folder> npm start`. Run the schedule command again if you move the project or change Node versions.

## Before launch

- Fill in the placeholders in `content/*/privacy.md` and `legal.md`, and have them and the consent wording reviewed.
- Set `CONTACT_EMAIL`, `AUTHOR_LINKS`, a strong `ADMIN_PASSWORD` and `SESSION_SECRET`.
- Have the German, Russian, Arabic and Turkish texts checked.
