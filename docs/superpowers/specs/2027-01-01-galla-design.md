# Galla design

Approved 2027-01-01 ("Lock trimmed plan"). Prototype: https://claude.ai/artifact/2U2qDHy4dAooFfVjdxgox2

## Intent
A free money app for one person in India first, and for the groups they share money with second.
It answers "what can I spend today?" and "when will I hit zero?", not "here are your charts".
Success: the owner still adds expenses daily after 30 days.

## Versions
1. **You**: daily number, quick add, bills, salary plan, zero-money date, goals, backup. No account.
2. **Groups on one phone**: one ledger with Trip, Flat and Festival presets; own-pocket repayments; summary picture.
3. **Everyone in sync**: Google sign-in, invite links, offline entries, two managers, family's language. Needed well before October 2027 (Durga Puja).
4. **Less typing**: statement import, then the later list.

Later: receipt reading, semester planner, weekend/festival patterns, automatic categories, pay-from-Galla,
cash/bank/card balances, lent and borrowed, app lock.

Removed: card payment form, fake bank link, fake sign-in, group chat, QR/join tokens, voice notes,
multiple currencies, report builder, separate student mode.

## Approaches considered
- Phone only: free forever, but no sharing.
- **Phone first, optional cloud (picked)**: works with no account; few users touch the server, so free tiers last.
- Cloud first: every user costs something and nothing works until sign-up.

## Rules
- Free to use and free to run: no ads, no paid APIs, static hosting (Cloudflare Pages).
- All data stays on the device in version 1.
- Money is stored as whole paise.
- Never ask for UPI PIN, OTP or bank passwords.
- One flat "painted wall" colour: 12 presets plus any custom colour, text contrast at least 4.5:1. Default Haldi `#f7b500`.
- Anek Latin; the daily number narrows as money gets tight.
- Spending is never red; red means a limit was passed.
- 3D (the pot) loads after the number and falls back to a flat drawing. Reduced motion is honoured.
- Touch targets 44px. Works at 360px wide. Installable and usable offline.

## Money rules (version 1)
- A cycle runs from payday to the day before the next payday. Payday 31 means the last day of short months.
- Income for a cycle is the salary entered, or the usual salary until one is entered. Usual salary 0 means irregular income.
- A salary entered up to 7 days before payday belongs to the next cycle.
- Left = income + other money in + corrections - bills in cycle - yearly bills / 12 - max(savings target, saved) - spending.
- Bills count only when due on or after the day they were added. A bill can end (loans).
- Safe today = (left before today's spending) / days left including today - spent today.
- Money left at the end of a cycle carries over, also when negative. If more than one cycle was missed, ask instead.
- Catch-up: the user types what they really have; a shortfall is spread over the days since the last entry.
- Pace = average daily spending over up to 30 past days, without bills. Needs 7 days; before that, say so.
- Range = 10th to 90th percentile of 400 replays of those days.
