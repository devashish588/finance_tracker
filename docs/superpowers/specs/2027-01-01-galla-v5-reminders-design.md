# Galla v5: reminders

**Why:** an app like this fails when people forget to open it.

- **What:** bills the day before, news from shared groups (and people asking to join, for managers), and a question at an hour you choose if nothing was added that day. Each is off until switched on, per phone. Needs an account.
- **How:** standard Web Push, written with the browser's own cryptography, so no package is added. `server/push.ts` does all of it. Text is made on the server in the phone's language.
- **Once only:** a phone is marked for the day before anything is sent. The mark comes off if the push service has a hiccup, until the window closes (9 at night for bills, three hours for the question).
- **Private:** amounts are left out for people who hide them in Galla. Signing out drops the phone's address. Only the four known push services can be written to.
- **Limits:** at most 40 messages per knock or per group change, to stay inside Cloudflare's free plan.
- **Not done:** changes and deletions in a group are not announced, and nothing repeats or nags.
