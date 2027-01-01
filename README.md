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
