import "fake-indexeddb/auto"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { parseBackup, toBackup, toCsv } from "../lib/backup"
import { eraseAll, importOld, load, replaceAll, write } from "../lib/store"
import type { Data } from "../lib/types"

const sample: Data = {
  entries: [{ id: "a", date: "2027-01-02", kind: "out", amount: 12050, cat: "Food", note: '=SUM("x")', at: 1 }],
  bills: [{ id: "b", name: "Rent", amount: 100, every: "month", day: 31, from: "2027-01-01" }],
  goals: [{ id: "g", name: "Goa", target: 300, start: 0 }],
  groups: [{ id: "t", name: "Flat", type: "flat", people: [{ id: "me", name: "You" }, { id: "r", name: "Ram" }], repeats: [], at: 1 }],
  lines: [{ id: "l", gid: "t", date: "2027-01-02", at: 1, kind: "spend", amount: 500, what: "Milk", by: "r", split: { me: 1, r: 1 } }],
  settings: { payday: 1, income: 5, save: 1, wall: "#f7b500", cats: ["Food"], hide: false, cycle: "2027-01-01" },
}

beforeEach(async () => {
  vi.stubGlobal("localStorage", { removeItem: vi.fn() })
  await eraseAll()
})

describe("store", () => {
  it("is empty at first, then returns what was saved", async () => {
    expect(await load()).toBe(null)
    await replaceAll(sample)
    expect(await load()).toEqual(sample)
  })
  it("writes single records without touching others", async () => {
    await replaceAll(sample)
    await write({ put: [["entries", { ...sample.entries[0], id: "c" }]], del: [["goals", "g"]] })
    const d = await load()
    expect(d!.entries.map((e) => e.id)).toEqual(["a", "c"])
    expect(d!.goals).toEqual([])
  })
})

describe("backup", () => {
  it("survives a round trip", () => expect(parseBackup(toBackup(sample))).toEqual(sample))
  it.each([
    ["not JSON", "hello"],
    ["null", "null"],
    ["another app", '{"app":"x"}'],
    ["cut short", toBackup(sample).slice(0, -20)],
    ["fractional paise", toBackup(sample).replace("12050", "120.5")],
    ["a bad date", toBackup(sample).replace("2027-01-02", "soon")],
    ["a bad colour", toBackup(sample).replace("#f7b500", "url(x)")],
    ["a line by an unknown person", toBackup(sample).replace('"by":"r"', '"by":"ghost"')],
    ["a share for an unknown person", toBackup(sample).replace('"split":{"me":1', '"split":{"ghost":1')],
    ["a line of a missing group", toBackup(sample).replace('"gid":"t"', '"gid":"x"')],
    ["repeated ids", toBackup({ ...sample, entries: [sample.entries[0], sample.entries[0]] })],
  ])("rejects %s", (_, file) => expect(() => parseBackup(file)).toThrow("nothing was changed"))
  it("still reads version 1 backups", () => {
    const { groups: _, lines: __, ...one } = sample
    expect(parseBackup(JSON.stringify({ app: "galla", version: 1, ...one }))).toEqual({ ...one, groups: [], lines: [] })
  })
  it("keeps spreadsheet formulas from running", () => {
    expect(toCsv(sample.entries).split("\r\n")[1]).toBe(`2027-01-02,Spent,"Food","'=SUM(""x"")",120.50`)
  })
})

describe("data from the old app", () => {
  it("is empty when there was none, and creates nothing", async () => {
    expect(await importOld()).toEqual({ entries: [], goals: [] })
    expect((await indexedDB.databases()).map((d) => d.name)).not.toContain("finance-tracker-db")
  })
  it("converts transactions and goals, and erases passwords", async () => {
    await new Promise<void>((ok) => {
      const r = indexedDB.open("finance-tracker-db", 5)
      r.onupgradeneeded = () => ["users", "transactions", "goals"].forEach((s) => r.result.createObjectStore(s, { keyPath: "id" }))
      r.onsuccess = () => {
        const tx = r.result.transaction(["users", "transactions", "goals"], "readwrite")
        tx.objectStore("users").add({ id: "1", password: "secret" })
        tx.objectStore("transactions").add({ id: 1, type: "expense", amount: 99.9, category: "transportation", description: "Uber", date: "2026-12-01" })
        tx.objectStore("transactions").add({ id: 2, type: "expense", amount: "oops", date: "2026-12-01" })
        tx.objectStore("goals").add({ id: 1, name: "Goa", targetAmount: 30000, currentAmount: 12000 })
        tx.oncomplete = () => (r.result.close(), ok())
      }
    })
    const old = await importOld()
    expect(old.entries).toEqual([{ id: "old-1", date: "2026-12-01", kind: "out", amount: 9990, cat: "Travel", note: "Uber", at: 0 }])
    expect(old.goals).toEqual([{ id: "old-1", name: "Goa", target: 3000000, start: 1200000 }])
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("finance-tracker-db"); r.onsuccess = () => ok(r.result) })
    const users = await new Promise((ok) => { const r = db.transaction("users").objectStore("users").getAll(); r.onsuccess = () => ok(r.result) })
    expect(users).toEqual([])
    db.close()
  })
})
