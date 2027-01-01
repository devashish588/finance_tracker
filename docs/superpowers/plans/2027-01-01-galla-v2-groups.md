# Galla version 2 Implementation Plan

> **For agentic workers:** use superpowers:executing-plans.

**Goal:** A shared ledger for trips, flats and festivals on one phone.
**Architecture:** Pure rules in `lib/groups.ts`; two new stores; the owner's share is derived into the budget, never copied.
**Tech Stack:** as version 1, no new dependencies.
**Spec:** docs/superpowers/specs/2027-01-01-galla-v2-groups-design.md

## Global Constraints
- Version 1 data and backups keep working. Money is whole paise. 20 people and 12 months stay usable at 320px.

## Review Focus
1. Shares that do not divide evenly (Task 1). 2. Repeating bill deleted, or months away (Task 1).
3. Version 1 database and backup (Task 2). 4. Budget counts my share only (Task 1). 5. Backup pointing at a missing person (Task 2).

- [x] Task 1: `lib/groups.ts` with `shares`, `ledger`, `myEntries`, `owedToMe`, `dueRepeats`; `tests/groups.test.ts`
- [x] Task 2: stores, backup version 2, migration tests
- [x] Task 3: screens: new group, group page, add line, collection grid, people, summary picture
- [x] Task 4: browser run of all three types; README; pull request when asked
