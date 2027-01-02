import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from "node:crypto"
import { beforeEach, expect, it, vi } from "vitest"
import { api } from "../server/api"
import { keepPhone, lock, tick, type Wish } from "../server/push"
import type { Env, User } from "../server/types"
import type { Group, Line } from "../lib/types"
import { fakeD1 } from "./d1"

const SITE = "https://galla.test", GOOGLE = "https://fcm.googleapis.com/fcm/send/"
const b = (s: string) => Buffer.from(s, "base64url")
/** A phone's browser: its keys, and how it opens a message. */
function browser(name: string, service = GOOGLE) {
  const ec = createECDH("prime256v1"), auth = randomBytes(16)
  ec.generateKeys()
  return {
    sub: { endpoint: service + name, keys: { p256dh: ec.getPublicKey().toString("base64url"), auth: auth.toString("base64url") } },
    open(body: Uint8Array) {
      const x = Buffer.from(body), salt = x.subarray(0, 16), from = x.subarray(21, 86), sealed = x.subarray(86)
      const seed = Buffer.from(hkdfSync("sha256", ec.computeSecret(from), auth, Buffer.concat([Buffer.from("WebPush: info\0"), ec.getPublicKey(), from]), 32))
      const d = createDecipheriv("aes-128-gcm", Buffer.from(hkdfSync("sha256", seed, salt, "Content-Encoding: aes128gcm\0", 16)), Buffer.from(hkdfSync("sha256", seed, salt, "Content-Encoding: nonce\0", 12)))
      d.setAuthTag(sealed.subarray(-16))
      const out = Buffer.concat([d.update(sealed.subarray(0, -16)), d.final()])
      expect(out.at(-1)).toBe(2)
      return JSON.parse(out.subarray(0, -1).toString()) as { title: string; body: string; url: string; tag: string }
    },
  }
}
const server = createECDH("prime256v1")
server.generateKeys()
let env: Env, sent: { to: string; headers: Record<string, string>; body: Uint8Array }[], answer: (to: string) => number
const db = () => env.DB!
beforeEach(() => {
  env = { DB: fakeD1(), GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "s", VAPID_PUBLIC: server.getPublicKey().toString("base64url"), VAPID_PRIVATE: server.getPrivateKey().toString("base64url").padStart(43, "A"), TICK_KEY: "knock" }
  sent = []
  answer = () => 201
  vi.stubGlobal("fetch", vi.fn(async (to: string, o: { headers: Record<string, string>; body: Uint8Array }) => {
    sent.push({ to, headers: o.headers, body: o.body })
    return new Response(null, { status: answer(to) })
  }))
  vi.spyOn(console, "error").mockImplementation(() => {})
})
const person = async (id: string) => {
  const hash = Buffer.from(await crypto.subtle.digest("SHA-256", Buffer.from(id))).toString("base64url")
  await db().prepare("INSERT INTO users (id, google, name, at) VALUES (?, ?, ?, 1)").bind(id, id, id).run()
  await db().prepare("INSERT INTO sessions (hash, user, until) VALUES (?, ?, ?)").bind(hash, id, Date.now() + 1e6).run()
  return { id, name: id } as User
}
const call = async (who: string, method: string, path: string, body?: unknown, headers: Record<string, string> = { "x-galla": "1" }) => {
  const work: Promise<unknown>[] = []
  const r = await api(new Request(`${SITE}/api/${path}`, { method, headers: { cookie: `__Host-galla=${who}`, ...headers }, body: body ? JSON.stringify(body) : undefined }), env, (p) => work.push(p))
  await Promise.all(work)
  return { status: r.status, body: await r.json() }
}
const mine = (user: string, store: string, data: { id: string; [k: string]: unknown }) => db().prepare("INSERT INTO mine (user, store, id, data, v) VALUES (?, ?, ?, ?, 1)").bind(user, store, data.id, JSON.stringify(data)).run()
const want = (o: Partial<Wish>): Wish => ({ lang: "en", tz: "Asia/Kolkata", bills: false, groups: false, nudge: null, ...o })
const india = (s: string) => Date.parse(`${s}:00+05:30`)
const rent = { id: "rent", name: "Rent", amount: 600000, every: "month", day: 20, from: "2027-01-01" }

// lock() also gave the exact bytes of the example in RFC 8291, appendix A, on 2027-01-01. That example holds a
// private key, which secret scanners report, so here Node's own cryptography opens what lock() made instead.
it("locks a message that only the right phone can open, differently each time", async () => {
  const phone = browser("a"), other = browser("b"), words = JSON.stringify({ title: "किराया", body: "₹6,000" })
  const one = await lock(words, phone.sub.keys), two = await lock(words, phone.sub.keys)
  expect(phone.open(one)).toEqual(JSON.parse(words))
  expect(phone.open(two)).toEqual(JSON.parse(words))
  expect(Buffer.from(one).equals(Buffer.from(two))).toBe(false)
  expect([...one.subarray(16, 21)]).toEqual([0, 0, 16, 0, 65]) // record size 4096, then a 65 byte key
  expect(() => other.open(one)).toThrow()
  one[one.length - 1] ^= 1
  expect(() => phone.open(one)).toThrow()
})
it("signs each message so the push service knows Galla", async () => {
  await person("dev")
  const phone = browser("dev")
  await call("dev", "POST", "push", want({ bills: true, sub: phone.sub }))
  expect((await call("dev", "POST", "push/try", { endpoint: phone.sub.endpoint })).status).toBe(200)
  expect(phone.open(sent[0].body).title).toBe("Reminders work")
  const [, token, k] = sent[0].headers.authorization.match(/^vapid t=(.+), k=(.+)$/)!
  const [h, c, s] = token.split("."), pub = b(k)
  const key = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") } })
  expect(verify("sha256", Buffer.from(`${h}.${c}`), { key, dsaEncoding: "ieee-p1363" }, b(s))).toBe(true)
  const claim = JSON.parse(b(c).toString())
  expect([claim.aud, claim.sub, claim.exp > Date.now() / 1000 && claim.exp < Date.now() / 1000 + 86400]).toEqual(["https://fcm.googleapis.com", SITE, true])
})
it("sends only to real push services, and only for the signed-in person", async () => {
  await person("dev"); await person("thief")
  const phone = browser("dev")
  for (const endpoint of ["https://evil.test/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.test/x", "https://fcm.googleapis.com@evil.test/", "https://127.0.0.1/", "https://fcm.googleapis.com:8443/x"])
    expect((await call("dev", "POST", "push", want({ sub: { ...phone.sub, endpoint } }))).status).toBe(400)
  expect((await call("dev", "POST", "push", want({ sub: phone.sub, tz: "Mars/Base" }))).status).toBe(400)
  expect((await call("dev", "POST", "push", want({ sub: phone.sub, nudge: 24 }))).status).toBe(400)
  expect((await call("nobody", "POST", "push", want({ sub: phone.sub }))).status).toBe(401)
  await call("dev", "POST", "push", want({ sub: phone.sub, bills: true }))
  expect((await call("thief", "POST", "push/try", { endpoint: phone.sub.endpoint })).status).toBe(502)
  await call("thief", "DELETE", "push", { endpoint: phone.sub.endpoint })
  expect((await call("dev", "POST", "push/try", { endpoint: phone.sub.endpoint })).status).toBe(200)
  expect(sent.length).toBe(1)
})
it("tells about a bill the day before, once, after 9 in the morning there", async () => {
  const dev = await person("dev"), phone = browser("dev"), at = (s: string) => tick(db(), env, SITE, india(s))
  await keepPhone(db(), dev, want({ bills: true, sub: phone.sub }))
  await mine("dev", "bills", rent)
  await at("2027-01-18T12:00"); await at("2027-01-19T08:45")
  expect(sent.length).toBe(0)
  await Promise.all([at("2027-01-19T09:00"), at("2027-01-19T09:00")]); await at("2027-01-19T09:15")
  expect(sent.map((s) => phone.open(s.body))).toEqual([{ title: "Rent", body: "₹6,000 is due tomorrow", url: "/#bills", tag: "bills" }])
  await at("2027-02-19T10:00")
  expect(sent.length).toBe(2)
})
it("joins several bills, and keeps amounts off the screen for people who hide them", async () => {
  const dev = await person("dev"), phone = browser("dev")
  await keepPhone(db(), dev, want({ bills: true, lang: "hi", sub: phone.sub }))
  await mine("dev", "bills", rent)
  await mine("dev", "bills", { ...rent, id: "emi", name: "EMI", amount: 200000 })
  await mine("dev", "kv", { id: "settings", hide: true })
  await tick(db(), env, SITE, india("2027-01-19T10:00"))
  expect(phone.open(sent[0].body)).toMatchObject({ title: "कल 2 बिल हैं", body: "Rent, EMI" })
})
it("asks in the evening only when nothing was added", async () => {
  const dev = await person("dev"), phone = browser("dev"), at = (s: string) => tick(db(), env, SITE, india(s))
  await keepPhone(db(), dev, want({ nudge: 21, sub: phone.sub }))
  await mine("dev", "entries", { id: "a", date: "2027-01-10" })
  await at("2027-01-10T21:00"); await at("2027-01-11T20:45")
  expect(sent.length).toBe(0)
  await at("2027-01-11T21:00"); await at("2027-01-11T21:15")
  expect(sent.map((s) => phone.open(s.body).tag)).toEqual(["nudge"])
})
it("tries again after a hiccup and forgets a phone that is gone", async () => {
  const dev = await person("dev"), phone = browser("dev"), at = (s: string) => tick(db(), env, SITE, india(s))
  await keepPhone(db(), dev, want({ bills: true, sub: phone.sub }))
  await mine("dev", "bills", rent)
  answer = () => 503
  await at("2027-01-19T09:00")
  answer = () => 410
  await at("2027-01-19T09:15")
  answer = () => 201
  expect(await at("2027-02-19T09:00")).toEqual({ phones: 0, sent: 0 })
  expect(sent.length).toBe(2)
})
it("never says sent when it was refused", async () => {
  await person("dev")
  const phone = browser("dev"), ask = () => call("dev", "POST", "push/try", { endpoint: phone.sub.endpoint })
  await call("dev", "POST", "push", want({ sub: phone.sub, bills: true }))
  for (const [status, said] of [[403, 502], [201, 200], [410, 502], [201, 502]]) {
    answer = () => status
    expect((await ask()).status).toBe(said)
  }
})
it("only the timer may knock", async () => {
  expect((await call("", "POST", "tick", undefined, {})).status).toBe(403)
  expect((await call("", "POST", "tick", undefined, { authorization: "Bearer undefined" })).status).toBe(403)
  expect((await call("", "POST", "tick", undefined, { authorization: "Bearer knock" })).body).toEqual({ phones: 0, sent: 0 })
  delete env.TICK_KEY
  expect((await call("", "POST", "tick", undefined, { authorization: "Bearer undefined" })).status).toBe(403)
})

const puja: Group = { id: "puja", name: "Durga Puja", type: "fest", people: ["dev", "mama", "mummy"].map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1) })), holder: "dev", repeats: [], monthly: 50000, from: "2027-01", to: "2027-10", at: 1 }
const line = (id: string, o: Partial<Line> = {}): Line => ({ id, gid: "puja", date: "2027-01-10", at: 1, kind: "spend", amount: 60000, what: "Bananas", by: "mama", ...o })
const add = (who: string, ...lines: Line[]) => call(who, "POST", "sync", { groups: [{ id: "puja", since: 0, lines: lines.map((l) => ({ id: l.id, data: l, base: 0 })) }] })
async function family(approve = false) {
  const phones: Record<string, ReturnType<typeof browser>> = {}
  for (const id of ["dev", "mama", "mummy"]) {
    await keepPhone(db(), await person(id), want({ groups: id !== "mummy", bills: true, sub: (phones[id] = browser(id)).sub }))
  }
  await call("dev", "POST", "groups", { group: puja, lines: [], pid: "dev" })
  const { invite } = (await call("dev", "POST", "groups/puja/invite", { on: true, approve })).body
  for (const id of ["mama", "mummy"]) await call(id, "POST", `join/${invite}`, { pid: id })
  return phones
}
it("tells the others in a group, never the person who added it or someone who did not ask", async () => {
  const phones = await family()
  await add("mama", line("a"))
  expect(sent.map((s) => s.to)).toEqual([phones.dev.sub.endpoint])
  expect(phones.dev.open(sent[0].body)).toEqual({ title: "Durga Puja", body: "Mama paid ₹600 for Bananas", url: "/#group-puja", tag: "a" })
  await add("mama", line("a")) // the same again, as after a lost answer
  await add("mama", { ...line("a"), amount: 70000 }) // a change is not news
  expect(sent.length).toBe(1)
  await add("dev", line("b", { kind: "pay", by: "fund", to: "mama", what: "Repaid" }))
  expect(phones.mama.open(sent[1].body).body).toBe("Mama was repaid ₹600")
  await add("dev", line("c", { kind: "give", by: "mummy", month: "2027-01" }), line("d"))
  expect(phones.mama.open(sent[2].body).body).toBe("2 new entries from Dev")
})
it("tells only managers that someone is waiting, and nothing to the one who waits", async () => {
  const phones = await family(true)
  expect(sent.map((s) => phones.dev.open(s.body).body.split(".")[0])).toEqual(["Mama asks to join", "Mummy asks to join"])
  await add("dev", line("x", { by: "dev" }))
  expect(sent.length).toBe(2)
})
it("does not ask someone who already added to a group that day", async () => {
  await family()
  await db().prepare("UPDATE push SET nudge = 21, bills = 0").run()
  await add("mama", line("n", { date: "2027-01-11" }))
  sent = []
  expect((await tick(db(), env, SITE, india("2027-01-11T21:00"))).sent).toBe(2)
})
it("leaves no address behind when an account is deleted", async () => {
  await person("dev")
  await call("dev", "POST", "push", want({ sub: browser("dev").sub, bills: true }))
  await call("dev", "DELETE", "me")
  expect((await db().prepare("SELECT * FROM push").all()).results).toEqual([])
})
it("stays hidden without its keys", async () => {
  await person("dev")
  expect((await call("dev", "GET", "me")).body.push).toBe(env.VAPID_PUBLIC)
  delete env.VAPID_PRIVATE
  expect((await call("dev", "GET", "me")).body).toEqual({ ready: true, user: { id: "dev", name: "dev" } })
  expect((await call("dev", "POST", "push", want({ sub: browser("dev").sub }))).status).toBe(404)
  expect((await call("", "POST", "tick", undefined, { authorization: "Bearer knock" })).status).not.toBe(200)
})
