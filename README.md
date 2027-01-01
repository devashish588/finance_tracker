# Galla

A free money app for your phone. It shows what you can spend today, and the day your money runs out.

- No ads. Works without an account, with everything on your device.
- With an account (Google sign-in): open it on any phone, and share groups live by invite link, with managers and a history of changes.
- Works offline, and an Install button puts it on the home screen.
- Bills, loans and yearly costs are set aside before your daily number.
- A month plan that starts from how you really spend.
- Goal pots you fill and then break.
- Shared ledgers for trips, flats and festivals: who paid, who owes whom, who still has to give. One person keeps them, and sends a summary picture.
- English and Hindi, switched at any time.
- Backup, restore, and export for Excel.

## Run it

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Money rules, storage and backup tests |
| `npm run typecheck` | Type check |
| `npm run build` | Builds the site into `out/`, with its offline file list |

`out/` is a plain static site. To host it free on Cloudflare Pages: build command `npm run build`, output folder `out`.
The offline mode only works in a build, not in `npm run dev`.

## Where things are

- `lib/galla.ts`: every money rule, as plain functions
- `lib/groups.ts`: every rule for shared ledgers
- `lib/sync.ts`, `lib/shared.ts`: syncing with the server
- `server/`, `functions/api/`: accounts and shared groups, on Cloudflare Pages Functions with a D1 database
- `lib/hi.ts`: the Hindi text, keyed by the English. A test fails when a phrase is missing
- `lib/store.ts`, `lib/backup.ts`: saving on the device, backup files, data from the old app
- `components/`: screens
- `docs/superpowers/`: the agreed design and build plan

## Switching accounts on

Accounts stay hidden until all three exist on the Cloudflare Pages project:

1. A D1 database bound as `DB`, created from `server/schema.sql`
2. `GOOGLE_CLIENT_ID` (secret)
3. `GOOGLE_CLIENT_SECRET` (secret), with the redirect address `https://<your address>/api/auth/callback`

## Switching reminders on

Reminders stay hidden until the site has its keys. Accounts must be on first.

1. Run `server/schema.sql` on the database again. It only adds the `push` table.
2. Make a VAPID key pair (P-256). Save it on the Pages project as the secrets `VAPID_PUBLIC` (65 bytes, base64url) and `VAPID_PRIVATE` (32 bytes, base64url). Changing the pair later means every phone has to switch reminders on again.
3. Save a long random `TICK_KEY` on the Pages project, and the same one on a Worker called `galla-clock`, made from `worker/clock.js`, with `SITE` set to the address of Galla and the cron `*/15 * * * *`.
4. Deploy the Pages project again.

Group news goes out when an entry arrives. Bills (from 9 in the morning, the day before) and the daily question go out when the clock knocks. The text is encrypted for the phone it goes to.
