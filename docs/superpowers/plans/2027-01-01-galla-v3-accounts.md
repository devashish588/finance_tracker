# Galla version 3 Implementation Plan

> **For agentic workers:** use superpowers:executing-plans.

**Goal:** Everyone has an account; groups are shared live by invite link.
**Architecture:** `functions/api` hands every request to `server/api.ts`; D1 holds the data; the app syncs from its own on-phone database.
**Spec:** docs/superpowers/specs/2027-01-01-galla-v3-accounts-design.md

## Review Focus
1. A stranger, or someone waiting, reading or writing a group. 2. Two people changing one line. 3. Shared phone: signing out leaves nothing behind.
4. Losing signal halfway through a sync. 5. First sign-in on a phone that already has data, and on a second phone that has different data.

- [x] Task 1: Server: sign-in, private sync, sharing, invites, roles, history, deletion; `tests/server.test.ts`
- [x] Task 2: App sync: outbox, ids ("me" on the phone, a shared id online), first sign-in, sign-out wipe
- [x] Task 3: Screens in English and Hindi: account, invite, join ("Which one are you?"), people and roles, history, privacy page
- [ ] Task 4: Create the database, connect the Google key, trial with two real accounts, practise a restore
