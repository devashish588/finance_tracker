import { IDBFactory } from "fake-indexeddb"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { api } from "../server/api"
import type { Env } from "../server/types"
import type { Entry, Group, Line } from "../lib/types"
import { dueRepeats, ledger, myEntries } from "../lib/groups"
import { parseBackup, toBackup } from "../lib/backup"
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
    ...store, ...lib, user, ask, sync: () => lib.sync(ask), syncWith: (other: typeof ask) => lib.sync(other), compare: () => lib.compare(user, ask), enter: (p: "all" | "records" | "none") => lib.enter(user, p),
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

describe("a group that goes away", () => {
  const mine = async (p: Awaited<ReturnType<typeof phone>>) => { const d = (await p.load())!; return [...d.entries, ...myEntries(d.groups, d.lines)].reduce((a, e) => a + e.amount, 0) }
  it("leaves my own share in my spending, on every phone, and does not count it twice when it comes back", async () => {
    const { dev, mama } = await two()
    const before = await mine(mama)
    expect(before).toBeGreaterThan(0)
    await dev.ask("DELETE", "groups/puja")
    await mama.sync()
    expect([(await mama.group()).g, await mine(mama)]).toEqual([undefined, before])
    const other = await phone("2", "Mama")
    await other.enter("none"); await other.sync()
    expect(await mine(other)).toBe(before)
    await dev.ask("POST", "trash/puja")
    await mama.sync(); await other.sync(); await mama.sync()
    expect([await mine(mama), await mine(other), (await mama.load())!.entries]).toEqual([before, before, []])
  })
})
describe("restoring a backup", () => {
  it("leaves a group that is online as it is for everyone", async () => {
    const { dev, mama } = await two()
    const file = toBackup((await dev.load())!)
    await dev.write({ put: [["lines", { ...(await dev.group()).lines[0], amount: 950 }]] })
    await dev.sync()
    await dev.replaceAll(parseBackup(file))
    await dev.sync(); await mama.sync()
    for (const p of [dev, mama]) expect((await p.group()).lines.map((l) => l.amount)).toEqual([950])
  })
  it("brings back a group that is no longer online, as one of this phone, once", async () => {
    const { dev } = await two()
    const file = toBackup((await dev.load())!)
    await dev.ask("DELETE", "groups/puja")
    await dev.sync()
    for (let i = 0; i < 2; i++) { await dev.replaceAll(parseBackup(file)); await dev.sync() }
    const d = (await dev.load())!
    expect(d.groups).toHaveLength(1)
    expect(d.groups[0].shared).toBeUndefined()
    // Its own ids, so that bringing the first one back from the trash cannot mix the two.
    expect([d.groups[0].id, d.lines[0].id]).not.toEqual(expect.arrayContaining(["puja"]))
    expect(d.lines[0].id).not.toBe("a")
    expect(d.lines.map((l) => [l.gid, l.amount])).toEqual([[d.groups[0].id, 1000]])
    expect(d.entries).toEqual([])
  })
})
describe("two managers", () => {
  const flat = async () => {
    const p = await two()
    await p.dev.ask("POST", "groups/puja/members", { pid: "mama", to: "manager" })
    await p.dev.sync(); await p.mama.sync()
    return p
  }
  it("both keep their change to the settings", async () => {
    const { dev, mama } = await flat()
    const d = (await dev.group()).g!, m = (await mama.group()).g!
    await dev.write({ put: [["groups", { ...d, people: [...d.people, { id: "didi", name: "Didi" }], budgets: [{ item: "Pandal", amount: 5 }] }]] })
    await dev.sync()
    await mama.write({ put: [["groups", { ...m, name: "Puja 2027", people: m.people, budgets: [{ item: "Food", amount: 7 }] }]] })
    await mama.sync(); await dev.sync()
    for (const p of [dev, mama]) {
      const g = (await p.group()).g!
      expect([g.name, g.people.map((x: { name: string }) => x.name).sort(), g.budgets!.map((b: { item: string }) => b.item)]).toEqual(["Puja 2027", ["Anu", "Devashish", "Didi", "Mama"], ["Pandal", "Food"]])
    }
  })
  it("a bill that adds itself never replaces the one someone corrected or deleted", async () => {
    const { dev, mama } = await flat()
    const g = (await dev.group()).g!
    const r = (id: string) => ({ id, what: id, amount: 1500, by: "me", split: { me: 1, mama: 1 }, day: 1, next: "2027-03" })
    await dev.write({ put: [["groups", { ...g, repeats: [r("rent"), r("wifi")] }]] })
    await dev.sync(); await mama.sync()
    const add = async (p: typeof dev) => { const x = dueRepeats((await p.group()).g!, "2027-03-02")!; await p.write({ put: [["groups", x.group], ...x.lines.map((l) => ["lines", l] as ["lines", Line])] }) }
    await add(dev); await dev.sync()
    const rent = (await dev.group()).lines.find((l) => l.id === "rent-2027-03")!
    await dev.write({ put: [["lines", { ...rent, amount: 1550, auto: undefined }]], del: [["lines", "wifi-2027-03"]] }); await dev.sync()
    await add(mama); await mama.sync(); await dev.sync()
    for (const p of [dev, mama]) expect((await p.group()).lines.filter((l) => l.id !== "a").map((l) => [l.id, l.amount])).toEqual([["rent-2027-03", 1550]])
  })
  it("undoing a deletion is not called a clash", async () => {
    const { dev } = await two()
    const l = (await dev.group()).lines[0]
    await dev.write({ del: [["lines", l.id]] }); await dev.sync()
    await dev.write({ put: [["lines", l]] })
    expect((await dev.sync())!.clashed).toBe(0)
  })
})

describe("putting a group online", () => {
  it("has its link at once, even when the signal goes right after", async () => {
    const dev = await start("1", "Devashish", { groups: [puja], lines: [line("a", "me", { split: { me: 1 } })] })
    let calls = 0
    const flaky = (async (m: string, path: string, body?: unknown) => { if (calls++) throw new dev.Problem(0, "offline"); return dev.ask(m, path, body) }) as typeof dev.ask
    await dev.shareGroup(puja, (await dev.snapshot()).lines, dev.user, flaky)
    const { invite } = (await dev.group()).g!.shared!
    expect(invite).toMatch(/^[\w-]{20,}$/)
    const mama = await start("2", "Mama")
    await mama.ask("POST", `join/${invite}`, { pid: "mama" })
    await mama.sync()
    expect((await mama.group()).lines).toHaveLength(1)
    await dev.sync()
    expect((await dev.group()).g!.shared!.invite).toBe(invite)
  })
  it("leaves no second copy among my own records", async () => {
    const dev = await start("1", "Devashish", { groups: [puja], lines: [line("a", "me", { split: { me: 1 } })], entries: [entry("e")] })
    await dev.share(puja)
    await dev.ask("DELETE", "groups/puja")
    const fresh = await phone("1", "Devashish")
    await fresh.enter("none"); await fresh.sync()
    const d = (await fresh.load())!
    expect([d.groups, d.lines, d.entries.map((e) => e.id)]).toEqual([[], [], ["e"]])
  })
})

it("never puts one person's records into the account of someone who signed in on their phone", async () => {
  const mama = await start("1", "Mama", { entries: [entry("a")] })
  const anu = await start("2", "Anu")
  await mama.write({ put: [["entries", entry("secret")]] })
  // Mama's phone, but the browser now carries Anu's sign-in.
  await expect(mama.syncWith(anu.ask)).rejects.toMatchObject({ status: 401 })
  const fresh = await phone("2", "Anu")
  await fresh.enter("none"); await fresh.sync()
  expect((await fresh.load())!.entries).toEqual([])
  expect((await mama.snapshot()).outbox).toHaveLength(1)
})
