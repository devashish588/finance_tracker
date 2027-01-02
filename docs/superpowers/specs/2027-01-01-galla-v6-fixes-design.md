# Galla v6: right sums, safe groups, simpler screens

An independent check found 20 bugs and 15 design problems. What changed in how Galla works:

- **Left from last month is worked out, not frozen.** The entry `carry-<month start>` keeps the rules that month had (`then`), and `carried()` recalculates the amount from that month's entries. Late, changed and deleted entries count, and two phones write one entry.
- **"My money does not match"** knows about yearly savings and a salary that came early (`summary().kept`).
- **Yearly bills** are saved up over the months there really are until they are due.
- **A paid bill stays paid.** Changing or deleting it asks about that one payment.
- **Deleted shared groups** wait 30 days in `trash`. A manager brings them back under You. My own share stays in my spending when a group goes (`kept-` entries), and is not counted twice if it returns.
- **Backups never touch a group that is online.** A group that is no longer online comes back as one of this phone.
- **Two managers** both keep their settings changes (`server/merge.ts`). A bill that adds itself never replaces a corrected or deleted one. Removing someone renews the link.
- **Simpler:** one list instead of the wide trip table, date and note hidden until wanted, rare settings folded away, the plus button adds to the open group, "Invite people" on the group page, and a relative who joins sees the group first.
