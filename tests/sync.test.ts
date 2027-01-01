import { IDBFactory } from "fake-indexeddb"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { api } from "../server/api"
import type { Env } from "../server/types"
import type { Entry, Group, Line } from "../lib/types"
import { ledger } from "../lib/groups"
import { fakeD1 } from "./d1"

let env: Env
beforeEach(() => {
  env = { DB: fakeD1(), GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "s" }
  vi.stubGlobal("localStorage", { removeItem() {} })
})

/** A phone: its own storage, and its own sign-in to the same server. */
async function phone(google: string, name: string) {
  vi.resetModules()
  vi.stubGlobal("indexedDB", new IDBFactory())
  const store = await import("../lib/store")
  const lib = await import("../lib/sync")
  await store.load() // binds this copy to this phone's storage
  const id = `u${google}`
  const db = env.DB!
  const hash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`t-${google}`))).toString("base64url")
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO users VALUES (?, ?, ?, 1)").bind(id, google, name),
    db.prepare("INSERT OR IGNORE INTO sessions VALUES (?, ?, ?)").bind(hash, id, Date.now() + 1e6),
  ])
  let online = true, drop = false
  const ask = (async (method: string, path: string, body?: unknown) => {
    if (!online) throw new lib.Problem(0, "offline")
    const r = await api(new Request(`https://g.test/api/${path}`, { method, headers: { cookie: `__Host-galla=t-${google}`, "x-galla": "1" }, body: body === undefined ? undefined : JSON.stringify(body) }), env)
    if (drop) throw new lib.Problem(0, "lost")
    const data = await r.json()
    if (!r.ok) throw new lib.Problem(r.status, data.error)
    return data
  }) as import("../lib/sync").Call
  const user = { id, name }
  return {
    ...store, ...lib, user, ask, sync: () => lib.sync(ask), compare: () => lib.compare(user, ask), enter: (p: "all" | "records" | "none") => lib.enter(user, p),
    share: async (g: Group) => lib.shareGroup(g, (await store.snapshot()).lines, user, ask),
    offline: (x: boolean) => (online = !x), loseAnswers: (x: boolean) => (drop = x),
    group: async (gid = "puja") => { const d = await store.snapshot(); return { g: d.groups.find((g) => g.id === gid), lines: d.lines.filter((l) => l.gid === gid) } },
  }
}
const settings = { payday: 1, income: 0, save: 0, wall: "#f7b500", cats: ["Food"], hide: false, cycle: "2027-01-01" }
const entry = (id: string, amount = 100): Entry => ({ id, date: "2027-01-02", kind: "out", amount, cat: "Food", at: 1 })
const line = (id: string, by: string, o: Partial<Line> = {}): Line => ({ id, gid: "puja", date: "2027-01-10", at: 1, kind: "spend", amount: 1000, what: "Bananas", by, ...o })
const puja: Group = { id: "puja", name: "Puja", type: "trip", people: [{ id: "me", name: "You" }, { id: "mama", name: "Mama" }, { id: "anu", name: "Anu" }], repeats: [], at: 1 }
const data = (o = {}) => ({ entries: [], bills: [], goals: [], groups: [], lines: [], settings, ...o })

const start = async (google: string, name: string, d: object = {}) => {
  const p = await phone(google, name)
  await p.replaceAll(data(d))
  await p.enter("all")
  await p.sync()
  return p
}
/** Devashish shares the group; Mama joins by link. */
async function two() {
  const dev = await start("1", "Devashish", { groups: [puja], lines: [line("a", "me", { amount: 1000, split: { me: 1, mama: 1, anu: 1 } })] })
  await dev.share(puja)
  const { invite } = await dev.ask<{ invite: string }>("POST", "groups/puja/invite", { on: true, approve: false })
  const mama = await start("2", "Mama")
  await mama.ask("POST", `join/${invite}`, { pid: "mama" })
  await mama.sync()
  return { dev, mama }
}

describe("my own data on two phones", () => {
  it("arrives on the second phone, and both stay equal", async () => {
    const one = await start("1", "D", { entries: [entry("a"), entry("b")] })
    const two = await phone("1", "D")
    expect(await two.compare()).toBe("there")
    await two.enter("none")
    await two.sync()
    expect((await two.load())!.entries.map((e) => e.id)).toEqual(["a", "b"])
    await two.write({ put: [["entries", entry("c")]], del: [["entries", "a"]] })
    await two.sync()
    await one.sync()
    expect((await one.load())!.entries.map((e) => e.id)).toEqual(["b", "c"])
  })
  it("keeps changes made without signal, and sends them later", async () => {
    const one = await start("1", "D")
    one.offline(true)
    await one.write({ put: [["entries", entry("a")]] })
    await expect(one.sync()).rejects.toThrow("offline")
    expect((await one.snapshot()).outbox).toHaveLength(1)
    one.offline(false)
    expect((await one.sync())!.left).toBe(0)
  })
  it("survives losing signal after the server saved", async () => {
    const one = await start("1", "D")
    await one.write({ put: [["entries", entry("a")]] })
    one.loseAnswers(true)
    await expect(one.sync()).rejects.toThrow("lost")
    one.loseAnswers(false)
    await one.sync()
    expect((await one.load())!.entries).toHaveLength(1)
  })
  it("does not lose an edit made while a sync is running", async () => {
    const one = await start("1", "D", { entries: [entry("a", 1)] })
    await one.write({ put: [["entries", entry("a", 2)]] })
    const running = one.sync()
    await one.write({ put: [["entries", entry("a", 3)]] })
    await running
    await one.sync()
    expect((await one.load())!.entries[0].amount).toBe(3)
    const two = await phone("1", "D")
    await two.enter("none")
    await two.sync()
    expect((await two.load())!.entries[0].amount).toBe(3)
  })
  it("sends a year of entries in pieces", async () => {
    await start("1", "D", { entries: Array.from({ length: 1100 }, (_, i) => entry(`e${i}`)) })
    const two = await phone("1", "D")
    await two.enter("none")
    await two.sync()
    expect((await two.load())!.entries).toHaveLength(1100)
  })
  it("asks when both the phone and the account have data, and can add them together", async () => {
    await start("1", "D", { entries: [entry("a")] })
    const two = await phone("1", "D")
    await two.replaceAll(data({ entries: [entry("x"), { ...entry("start"), kind: "adjust" }], settings: { ...settings, wall: "#000000" } }))
    expect(await two.compare()).toBe("both")
    await two.enter("records")
    await two.sync()
    const d = (await two.load())!
    expect(d.entries.map((e) => e.id)).toEqual(["a", "x"])
    expect(d.settings.wall).toBe("#f7b500")
  })
})

describe("a shared group on two phones", () => {
  it("shows each person as themselves, with the same sums", async () => {
    const { dev, mama } = await two()
    const [d, m] = [await dev.group(), await mama.group()]
    expect(d.g!.people.map((p: { name: string }) => p.name)).toEqual(["Devashish", "Mama", "Anu"])
    expect(m.g!.people[0]).toMatchObject({ id: "me", name: "Mama" })
    const dk = ledger(d.g!, d.lines), mk = ledger(m.g!, m.lines)
    expect(dk.balance.mama).toBe(mk.balance.me)
    expect(dk.balance.me).toBe(mk.balance[d.g!.shared!.pid])
    expect(dk.balance.anu).toBe(mk.balance.anu)
  })
  it("carries an entry from Mama's phone to mine, and my change back", async () => {
    const { dev, mama } = await two()
    await mama.write({ put: [["lines", line("m", "me", { split: { me: 1, anu: 1 } })]] })
    await mama.sync()
    await dev.sync()
    const got = (await dev.group()).lines.find((l) => l.id === "m")!
    expect(got).toMatchObject({ by: "mama", split: { mama: 1, anu: 1 }, mine: false })
    await dev.write({ put: [["lines", { ...got, amount: 5 }]] })
    await dev.sync()
    await mama.sync()
    expect((await mama.group()).lines.find((l) => l.id === "m")).toMatchObject({ amount: 5, by: "me", mine: true })
  })
  it("puts things back when a change is not allowed", async () => {
    const { mama } = await two()
    const his = (await mama.group()).lines[0]
    await mama.write({ put: [["lines", { ...his, amount: 1 }]] })
    const r = (await mama.sync())!
    expect(r.refused).toHaveLength(1)
    expect((await mama.group()).lines).toMatchObject([{ id: "a", amount: 1000 }])
    expect((await mama.snapshot()).outbox).toEqual([])
  })
  it("says when two people changed the same entry", async () => {
    const { dev, mama } = await two()
    await mama.write({ put: [["lines", line("m", "me")]] })
    await mama.sync()
    await dev.sync()
    const d = (await dev.group()).lines.find((l) => l.id === "m")!, m = (await mama.group()).lines.find((l) => l.id === "m")!
    await dev.write({ put: [["lines", { ...d, amount: 7 }]] })
    await dev.sync()
    await mama.write({ put: [["lines", { ...m, amount: 9 }]] })
    expect((await mama.sync())!.clashed).toBe(1)
    await dev.sync()
    expect((await dev.group()).lines.find((l) => l.id === "m")!.amount).toBe(9)
  })
  it("leaves the phone when the person is removed", async () => {
    const { dev, mama } = await two()
    await dev.ask("POST", "groups/puja/members", { pid: "mama", to: "remove" })
    expect((await mama.sync())!.gone).toEqual(["Puja"])
    expect(await mama.group()).toEqual({ g: undefined, lines: [] })
  })
  it("reaches my own second phone once, not twice", async () => {
    await two()
    const other = await phone("1", "Devashish")
    await other.enter("none")
    await other.sync()
    const d = await other.snapshot()
    expect(d.groups).toHaveLength(1)
    expect(d.groups[0].shared!.role).toBe("manager")
    expect(d.lines).toHaveLength(1)
  })
  it("shares a long ledger completely", async () => {
    const long = Array.from({ length: 900 }, (_, i) => line(`l${i}`, "me", { split: { me: 1 } }))
    const dev = await start("1", "Devashish", { groups: [puja], lines: long })
    await dev.share(puja)
    const other = await phone("1", "Devashish")
    await other.enter("none")
    await other.sync()
    const d = await other.snapshot()
    expect(d.lines).toHaveLength(900)
    expect(d.lines.every((l) => l.v)).toBe(true)
  })
  it("never sends my personal entries to the group", async () => {
    const { dev, mama } = await two()
    await dev.write({ put: [["entries", entry("secret")]] })
    await dev.sync()
    await mama.sync()
    expect((await mama.snapshot()).entries).toEqual([])
  })
})

describe("a shared phone", () => {
  it("is empty after signing out", async () => {
    const one = await start("1", "D", { entries: [entry("a")] })
    await one.eraseAll()
    const s = await one.snapshot()
    expect([s.entries, s.groups, s.lines, s.outbox, s.settings, s.account]).toEqual([[], [], [], [], null, null])
  })
})
