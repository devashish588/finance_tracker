# Galla

A free money app for your phone. It shows what you can spend today, and the day your money runs out.

- No sign-up, no ads. Everything stays on your device.
- Works offline and installs to the home screen.
- Bills, loans and yearly costs are set aside before your daily number.
- A month plan that starts from how you really spend.
- Goal pots you fill and then break.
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
- `lib/store.ts`, `lib/backup.ts`: saving on the device, backup files, data from the old app
- `components/`: screens
- `docs/superpowers/`: the agreed design and build plan

Next: shared ledgers for trips, flats and festivals (version 2).
