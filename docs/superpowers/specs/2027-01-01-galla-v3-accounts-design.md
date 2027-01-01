# Galla version 3: accounts, sync and shared groups

Approved in conversation 2027-01-01 ("go ahead"). Order: server, then sync in the app, then invites and roles on screen, then real Google sign-in.

## Approach
Cloudflare Pages Functions with a D1 database, in the same project as the site. Considered Supabase (pauses after a quiet week, second account) and Durable Objects with live sockets (instant, but more to run; can be added later). The app keeps working from the phone's own database and syncs in the background.

## Rules
- Sign in with Google. Galla stores the Google account number and the person's name, not their email address.
- Trying Galla without signing in still works. Sharing a group needs an account.
- A person can only read and write their own rows. Group rows are open only to that group's members.
- Group roles: manager and member. Festival: only managers record contributions, repayments and payments from the fund; members add what they paid themselves. Trip and flat: members add any line. Everyone edits or deletes only lines they added; managers can change all.
- Only managers change settings, people, roles and the invite link.
- Invite link: can be turned off, renewed, or set to need approval. The person picks who they are from the names nobody has taken, or adds a new name.
- One account per name. A manager can detach a wrong pick; the lines stay.
- When two people change the same line, the later one stands, and the earlier version stays in the history. The person is told.
- A group always has a manager. If the only one deletes their account, the longest-standing member takes over. An empty group is deleted.
- Deleting an account deletes its personal data. In groups, the name and lines stay so the sums stay right.
- Signing out removes that account's data from the phone once it has synced.
- The API answers "not ready" until the database and the Google key are set up.
