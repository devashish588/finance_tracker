import { beforeEach, describe, expect, it, vi } from "vitest"
import { api } from "../server/api"
import { emptyTrash } from "../server/groups"
import type { Env } from "../server/types"
import type { Group, Line } from "../lib/types"
import { fakeD1 } from "./d1"

const SITE = "https://galla.test"
let env: Env
beforeEach(() => {
  vi.unstubAllGlobals()
  env = { DB: fakeD1(), GOOGLE_CLIENT_ID: "galla-id", GOOGLE_CLIENT_SECRET: "s" }
})

const call = async (cookie: string, method: string, path: string, body?: unknown, headers: Record<string, string> = { "x-galla": "1" }) => {
  const r = await api(new Request(`${SITE}/api/${path}`, { method, headers: { cookie, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env)
  return { status: r.status, body: r.headers.get("content-type") === "application/json" ? await r.json() : null, headers: r.headers }
}
const jar = (h: Headers) => h.getSetCookie().map((c) => c.split(";")[0]).filter((c) => !c.endsWith("=")).join("; ")

/** Signs in through the real flow, with Google played by a stub. */
async function signIn(google: string, name: string, claim: Record<string, unknown> = {}, to = "/", tamper?: (u: URL) => void) {
  const a = await call("", "GET", `auth/start?to=${encodeURIComponent(to)}`)
  const ask = new URL(a.headers.get("location")!)
  const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString("base64url")
  const claims = { iss: "https://accounts.google.com", aud: "galla-id", exp: Date.now() / 1000 + 60, nonce: ask.searchParams.get("nonce"), sub: google, name, ...claim }
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ id_token: `h.${b64(claims)}.s` })))
  const back = new URL(`${SITE}/api/auth/callback?code=c&state=${ask.searchParams.get("state")}`)
  tamper?.(back)
  const b = await call(jar(a.headers), "GET", back.pathname.slice(5) + back.search)
  return { cookie: jar(b.headers), location: b.headers.get("location"), ask }
}

const R = 100
let n = 0
const line = (by: string, rupees: number, o: Partial<Line> = {}): Line => ({ id: `l${n++}`, gid: "puja", date: "2027-01-10", at: 1, kind: "spend", amount: rupees * R, what: "Bananas", by, ...o })
const puja = (o: Partial<Group> = {}): Group => ({ id: "puja", name: "Durga Puja", type: "fest", people: ["dev", "mama", "mummy"].map((id) => ({ id, name: id })), holder: "dev", repeats: [], monthly: 500 * R, from: "2027-01", to: "2027-10", at: 1, ...o })
const put = (l: Line, base = 0) => ({ groups: [{ id: "puja", since: 0, lines: [{ id: l.id, data: l, base }] }] })

/** Devashish manages; Mama has joined as a member. */
async function family(group = puja(), lines: Line[] = []) {
  const dev = (await signIn("1", "Devashish")).cookie, mama = (await signIn("2", "Mama")).cookie, stranger = (await signIn("3", "Stranger")).cookie
  expect((await call(dev, "POST", "groups", { group, lines, pid: "dev" })).status).toBe(200)
  const { invite } = (await call(dev, "POST", "groups/puja/invite", { on: true, approve: false })).body
  expect((await call(mama, "POST", `join/${invite}`, { pid: "mama" })).body).toEqual({ id: "puja", role: "member" })
  return { dev, mama, stranger, invite }
}
const seen = async (cookie: string, since = 0) => (await call(cookie, "POST", "sync", { groups: [{ id: "puja", since }] })).body.groups[0]

describe("signing in", () => {
  it("is off until the database and key exist", async () => {
    env = {}
    expect((await call("", "GET", "me")).status).toBe(503)
  })
  it("keeps one account per Google account, without an email address", async () => {
    const a = await signIn("1", "Devashish"), b = await signIn("1", "Devashish")
    expect(a.ask.searchParams.get("scope")).toBe("openid profile")
    const [x, y] = [await call(a.cookie, "GET", "me"), await call(b.cookie, "GET", "me")]
    expect(x.body.user).toMatchObject({ name: "Devashish" })
    expect(x.body.user.id).toBe(y.body.user.id)
  })
  it("protects the cookie", async () => {
    const a = await call("", "GET", "auth/start")
    expect(a.headers.getSetCookie()[0]).toMatch(/^__Host-.*HttpOnly; Secure; SameSite=Lax/)
  })
  it.each([
    ["another app's token", { aud: "other" }],
    ["an old token", { exp: 1 }],
    ["a replayed token", { nonce: "x" }],
    ["another issuer", { iss: "https://evil.test" }],
  ])("refuses %s", async (_, claim) => {
    const a = await signIn("1", "D", claim)
    expect(a.location).toBe("/?signin=failed")
    expect((await call(a.cookie, "GET", "me")).body.user).toBe(null)
  })
  it("refuses an answer this phone did not ask for", async () => {
    expect((await signIn("1", "D", {}, "/", (u) => u.searchParams.set("state", "x"))).location).toBe("/?signin=expired")
  })
  it("only returns to pages inside Galla", async () => {
    expect((await signIn("1", "D", {}, "/#join-abc")).location).toBe("/#join-abc")
    for (const to of ["https://evil.test", "//evil.test", "/\\evil.test", "javascript:alert(1)"]) expect((await signIn("1", "D", {}, to)).location).toBe("/")
  })
  it("signs out for good", async () => {
    const { cookie } = await signIn("1", "D")
    await call(cookie, "POST", "auth/out")
    expect((await call(cookie, "GET", "me")).body.user).toBe(null)
  })
  it("ignores requests made by other sites", async () => {
    const { cookie } = await signIn("1", "D")
    expect((await call(cookie, "POST", "sync", {}, {})).status).toBe(403)
    expect((await call(cookie, "POST", "sync", {}, { "x-galla": "1", origin: "https://evil.test" })).status).toBe(403)
  })
})

describe("my own data", () => {
  const entry = { store: "entries", id: "a", data: { id: "a", amount: 5 }, base: 0 }
  it("follows me to a second phone, including deletions", async () => {
    const one = (await signIn("1", "D")).cookie, two = (await signIn("1", "D")).cookie
    const first = (await call(one, "POST", "sync", { mine: [entry] })).body
    expect((await call(two, "POST", "sync", {})).body.mine).toMatchObject([{ store: "entries", id: "a", data: { amount: 5 } }])
    await call(two, "POST", "sync", { mine: [{ ...entry, data: null }] })
    expect((await call(one, "POST", "sync", { since: first.until })).body.mine).toMatchObject([{ id: "a", data: null }])
  })
  it("sends only what is new", async () => {
    const { cookie } = await signIn("1", "D")
    const { until } = (await call(cookie, "POST", "sync", { mine: [entry] })).body
    expect((await call(cookie, "POST", "sync", { since: until })).body.mine).toEqual([])
  })
  it("is invisible to everyone else", async () => {
    await call((await signIn("1", "D")).cookie, "POST", "sync", { mine: [entry] })
    expect((await call((await signIn("2", "M")).cookie, "POST", "sync", {})).body).toMatchObject({ mine: [], groups: [] })
    expect((await call("", "POST", "sync", {})).status).toBe(401)
  })
  it("refuses unknown kinds of record", async () => {
    expect((await call((await signIn("1", "D")).cookie, "POST", "sync", { mine: [{ ...entry, store: "users" }] })).status).toBe(400)
  })
})

describe("a shared group", () => {
  it("shows one person's entry to the others", async () => {
    const { dev, mama } = await family()
    await call(mama, "POST", "sync", put(line("mama", 600)))
    const g = await seen(dev)
    expect(g.lines).toMatchObject([{ data: { what: "Bananas", amount: 60000, by: "mama" }, mine: false }])
    expect((await seen(mama)).lines[0].mine).toBe(true)
    expect((await seen(dev, g.until)).lines).toEqual([])
  })
  it("is closed to strangers in every way", async () => {
    const { stranger, dev } = await family()
    await call(stranger, "POST", "sync", put(line("mama", 1)))
    expect((await seen(dev)).lines).toEqual([])
    expect((await call(stranger, "POST", "sync", { groups: [{ id: "puja", since: 0 }] })).body.groups).toEqual([])
    expect((await call(stranger, "GET", "groups/puja/history")).status).toBe(404)
    expect((await call(stranger, "POST", "groups/puja/invite", { on: true })).status).toBe(404)
    expect((await call(stranger, "POST", "groups/puja/members", { pid: "mama", to: "remove" })).status).toBe(404)
    expect((await call(stranger, "DELETE", "groups/puja")).status).toBe(404)
    expect((await call(stranger, "POST", "groups", { group: puja(), lines: [], pid: "dev" })).status).toBe(409)
  })
  it("lets members add what they paid, but not move the fund's money", async () => {
    const { mama } = await family()
    const tries = [line("mama", 500, { kind: "give", month: "2027-01" }), line("fund", 9000, { kind: "pay", to: "mama" }), line("fund", 100)]
    for (const l of tries) expect((await call(mama, "POST", "sync", put(l))).body.groups[0].refused).toMatchObject([{ id: l.id }])
    expect((await seen(mama)).lines).toEqual([])
  })
  it("lets people change only their own lines; managers can change any", async () => {
    const mine = line("dev", 100)
    const { dev, mama } = await family(puja(), [mine])
    expect((await call(mama, "POST", "sync", put({ ...mine, amount: 1 }))).body.groups[0].refused).toHaveLength(1)
    expect((await call(mama, "POST", "sync", { groups: [{ id: "puja", since: 0, lines: [{ id: mine.id, data: null, base: 9 }] }] })).body.groups[0].refused).toHaveLength(1)
    const his = line("mama", 600)
    await call(mama, "POST", "sync", put(his))
    expect((await call(dev, "POST", "sync", put({ ...his, amount: 50000 }, 99))).body.groups[0].refused).toEqual([])
    expect((await seen(mama)).lines.find((l: { id: string }) => l.id === his.id).data.amount).toBe(50000)
  })
  it("refuses a line that would break the sums, and keeps the good ones", async () => {
    const { mama } = await family()
    const good = line("mama", 5)
    const bad = [line("ghost", 5), { ...line("mama", 5), amount: 1.5 }, { ...line("mama", 5), gid: "other" }]
    const r = (await call(mama, "POST", "sync", { groups: [{ id: "puja", since: 0, lines: [good, ...bad].map((l) => ({ id: l.id, data: l, base: 0 })) }] })).body.groups[0]
    expect(r.refused).toHaveLength(3)
    expect(r.lines.map((l: { id: string }) => l.id)).toEqual([good.id])
  })
  it("keeps both versions when two people change one line, and says so", async () => {
    const { dev, mama } = await family()
    const l = line("mama", 600)
    const { v } = (await call(mama, "POST", "sync", put(l))).body.groups[0].lines[0]
    await call(dev, "POST", "sync", put({ ...l, amount: 65000 }, v))
    expect((await call(mama, "POST", "sync", put({ ...l, amount: 70000 }, v))).body.groups[0].clashed).toEqual([l.id])
    expect((await seen(dev)).lines[0].data.amount).toBe(70000)
    const { history } = (await call(mama, "GET", "groups/puja/history")).body
    expect(history.slice(0, 3).map((h: { who: string; what: string; after: Line }) => [h.who, h.what, h.after.amount])).toEqual([["Mama", "changed", 70000], ["Devashish", "changed", 65000], ["Mama", "added", 60000]])
  })
  it("does not write the same thing twice", async () => {
    const { mama } = await family()
    const l = line("mama", 600)
    const a = (await call(mama, "POST", "sync", put(l))).body.groups[0].until
    expect((await call(mama, "POST", "sync", put(l, 0))).body.groups[0]).toMatchObject({ until: a, clashed: [] })
  })
  it("leaves settings to managers, and never drops a name that is in use", async () => {
    const { dev, mama } = await family(puja(), [line("mummy", 5)])
    const set = (c: string, settings: Group) => call(c, "POST", "sync", { groups: [{ id: "puja", since: 0, settings }] })
    expect((await set(mama, puja({ name: "Mine" }))).body.groups[0].refused).toHaveLength(1)
    for (const gone of ["mama", "mummy"]) expect((await set(dev, puja({ people: puja().people.filter((p) => p.id !== gone) }))).body.groups[0].refused).toHaveLength(1)
    expect((await set(dev, puja({ name: "Puja 2027" }))).body.groups[0]).toMatchObject({ refused: [], group: { name: "Puja 2027" } })
  })
})

describe("the invite link", () => {
  it("offers only names nobody has taken", async () => {
    const { stranger, invite } = await family()
    expect((await call(stranger, "GET", `join/${invite}`)).body.free.map((p: { id: string }) => p.id)).toEqual(["mummy"])
    expect((await call(stranger, "POST", `join/${invite}`, { pid: "mama" })).status).toBe(409)
    expect((await call(stranger, "POST", "sync", {})).body.groups).toEqual([])
  })
  it("adds a new name, but not a copy of an old one", async () => {
    const { dev, stranger, invite } = await family()
    expect((await call(stranger, "POST", `join/${invite}`, { name: "Mummy" })).status).toBe(409)
    expect((await call(stranger, "POST", `join/${invite}`, { name: "Kaku" })).status).toBe(200)
    expect((await seen(dev)).group.people.at(-1).name).toBe("Kaku")
  })
  it("stops working when turned off or renewed", async () => {
    const { dev, stranger, invite } = await family()
    const next = (await call(dev, "POST", "groups/puja/invite", { on: true, approve: false, renew: true })).body.invite
    expect((await call(stranger, "GET", `join/${invite}`)).status).toBe(404)
    await call(dev, "POST", "groups/puja/invite", { on: false, approve: false })
    expect((await call(stranger, "POST", `join/${next}`, { pid: "mummy" })).status).toBe(404)
    expect((await call(stranger, "GET", "join/null")).status).toBe(404)
  })
  it("shows nothing to someone waiting for approval", async () => {
    const { dev, stranger } = await family()
    const { invite } = (await call(dev, "POST", "groups/puja/invite", { on: true, approve: true })).body
    expect((await call(stranger, "POST", `join/${invite}`, { pid: "mummy" })).body.role).toBe("waiting")
    await call(stranger, "POST", "sync", put(line("mummy", 1)))
    expect((await call(stranger, "POST", "sync", { groups: [{ id: "puja", since: 0 }] })).body).toMatchObject({ groups: [], waiting: ["puja"] })
    expect((await call(stranger, "GET", "groups/puja/history")).status).toBe(404)
    expect((await call(stranger, "POST", "groups/puja/members", { pid: "mummy", to: "member" })).status).toBe(404)
    await call(dev, "POST", "groups/puja/members", { pid: "mummy", to: "member" })
    expect((await seen(stranger)).lines).toEqual([])
  })
  it("is only shown to managers", async () => {
    const { dev, mama, invite } = await family()
    expect((await seen(dev)).invite).toBe(invite)
    expect(await seen(mama)).not.toHaveProperty("invite")
  })
})

describe("people in a group", () => {
  const set = (c: string, pid: string, to: string) => call(c, "POST", "groups/puja/members", { pid, to })
  it("frees a name that was picked by mistake, and keeps its lines", async () => {
    const { dev, mama } = await family()
    await call(mama, "POST", "sync", put(line("mama", 600)))
    expect((await set(dev, "mama", "remove")).status).toBe(200)
    expect((await call(mama, "POST", "sync", {})).body.groups).toEqual([])
    expect((await seen(dev)).lines).toHaveLength(1)
  })
  it("does not let members promote themselves", async () => {
    const { mama } = await family()
    expect((await set(mama, "mama", "manager")).status).toBe(403)
    expect((await set(mama, "dev", "remove")).status).toBe(403)
  })
  it("always keeps a manager", async () => {
    const { dev, mama } = await family()
    expect((await set(dev, "dev", "remove")).status).toBe(409)
    expect((await set(dev, "dev", "member")).status).toBe(409)
    await set(dev, "mama", "manager")
    expect((await set(dev, "dev", "remove")).status).toBe(200)
    expect((await seen(mama)).role).toBe("manager")
  })
  it("survives its manager deleting their account", async () => {
    const { dev, mama } = await family(puja(), [line("dev", 100)])
    await call(dev, "POST", "sync", { mine: [{ store: "entries", id: "a", data: { id: "a" }, base: 0 }] })
    expect((await call(dev, "DELETE", "me")).status).toBe(200)
    expect((await call(dev, "GET", "me")).body.user).toBe(null)
    expect(await seen(mama)).toMatchObject({ role: "manager", lines: [{ data: { by: "dev" } }] })
    expect((await call((await signIn("1", "Devashish")).cookie, "POST", "sync", {})).body).toMatchObject({ mine: [], groups: [] })
  })
  it("goes when the last person leaves, and can be brought back", async () => {
    const { cookie } = await signIn("9", "Solo")
    await call(cookie, "POST", "groups", { group: puja(), lines: [line("dev", 5)], pid: "dev" })
    await set(cookie, "dev", "remove")
    expect((await call(cookie, "POST", "sync", {})).body.groups).toEqual([])
    expect((await call(cookie, "POST", "trash/puja")).status).toBe(200)
    expect((await seen(cookie)).lines).toHaveLength(1)
  })
})

describe("a deleted group", () => {
  it("closes for everyone, and only its managers can bring it back, with everything in it", async () => {
    const { dev, mama, stranger, invite } = await family(puja(), [line("dev", 100)])
    expect((await call(mama, "DELETE", "groups/puja")).status).toBe(403)
    await call(dev, "DELETE", "groups/puja")
    for (const who of [dev, mama]) expect((await call(who, "POST", "sync", {})).body.groups).toEqual([])
    expect((await call(stranger, "GET", `join/${invite}`)).status).toBe(404)
    expect((await call(mama, "GET", "trash")).body).toEqual({ trash: [] })
    for (const who of [mama, stranger]) expect((await call(who, "POST", "trash/puja")).status).toBe(404)
    expect((await call(dev, "GET", "trash")).body.trash).toMatchObject([{ gid: "puja", name: "Durga Puja" }])
    expect((await call(dev, "POST", "trash/puja")).status).toBe(200)
    expect(await seen(mama)).toMatchObject({ role: "member", pid: "mama", lines: [{ data: { amount: 100 * R } }] })
    expect((await call(dev, "GET", "trash")).body).toEqual({ trash: [] })
  })
  it("is gone for good after 30 days", async () => {
    const { dev } = await family(puja(), [line("dev", 100)])
    await call(dev, "DELETE", "groups/puja")
    const count = async () => (await env.DB!.prepare("SELECT (SELECT COUNT(*) FROM lines) + (SELECT COUNT(*) FROM groups) + (SELECT COUNT(*) FROM history) + (SELECT COUNT(*) FROM trash) AS n").first<{ n: number }>())!.n
    await emptyTrash(env.DB!, Date.now() + 29 * 864e5)
    expect(await count()).toBeGreaterThan(3)
    await emptyTrash(env.DB!, Date.now() + 31 * 864e5)
    expect(await count()).toBe(0)
  })
  it("keeps nothing that points to a deleted account", async () => {
    const { dev, mama } = await family(puja(), [line("dev", 100)])
    await call(dev, "DELETE", "groups/puja")
    await call(dev, "DELETE", "me")
    expect((await call(mama, "GET", "trash")).body.trash).toHaveLength(1)
    await call(mama, "DELETE", "me")
    expect((await env.DB!.prepare("SELECT * FROM groups").all()).results).toEqual([])
  })
})
it("gives the group a new link when someone is removed, so the old one does not let them back in", async () => {
  const { dev, mama, invite } = await family()
  await call(dev, "POST", "groups/puja/members", { pid: "mama", to: "remove" })
  expect((await call(mama, "POST", `join/${invite}`, { pid: "mama" })).status).toBe(404)
  expect((await seen(dev)).invite).toMatch(/^[\w-]{20,}$/)
})

it("shows an invite before signing in, with names and nothing else, and joins only after", async () => {
  const { invite } = await family(puja(), [line("dev", 100)])
  const r = await call("", "GET", `join/${invite}`)
  expect(r.body).toEqual({ id: "puja", name: "Durga Puja", type: "fest", approve: false, joined: null, free: [{ id: "mummy", name: "mummy" }] })
  expect((await call("", "GET", "join/wrong")).status).toBe(404)
  expect((await call("", "POST", `join/${invite}`, { pid: "mummy" })).status).toBe(401)
})
