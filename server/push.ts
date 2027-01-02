import { addDays, dueDates, inr } from "../lib/galla"
import { hi } from "../lib/hi"
import { type Bill, FUND, type Group, type Line } from "../lib/types"
import { type Database, type Env, Refused, type User } from "./types"

type Phone = { endpoint: string; user: string; p256dh: string; auth: string; lang: string; tz: string; bills: number; groups: number; nudge: number | null; billed: string | null; nudged: string | null }
type Words = { title: string; body: string; url: string; tag: string }
/** What happened in a group, for the others in it. */
export type News = { gid: string; lines: Line[]; asks?: string }

const text = (s: string) => new TextEncoder().encode(s)
const to64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "")
const from64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))
const join = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0))
  parts.reduce((at, p) => (out.set(p, at), at + p.length), 0)
  return out
}
const say = (lang: string, phrase: string, parts: (string | number)[] = []) => ((lang === "hi" && hi[phrase]) || phrase).replace(/\{(\d)\}/g, (_, i) => String(parts[i]))

const CURVE = { name: "ECDH", namedCurve: "P-256" }
/** Locks a message so that only one browser can read it (RFC 8291). */
export async function lock(message: string, phone: { p256dh: string; auth: string }) {
  const theirs = from64(phone.p256dh)
  const mine = (await crypto.subtle.generateKey(CURVE, true, ["deriveBits"])) as CryptoKeyPair
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const open = new Uint8Array((await crypto.subtle.exportKey("raw", mine.publicKey)) as ArrayBuffer)
  const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", theirs as BufferSource, CURVE, false, []) }, mine.privateKey, 256)
  const stretch = async (key: BufferSource, with_: Uint8Array, info: Uint8Array, bytes: number) =>
    new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: with_ as BufferSource, info: info as BufferSource }, await crypto.subtle.importKey("raw", key, "HKDF", false, ["deriveBits"]), bytes * 8))
  const seed = (await stretch(shared, from64(phone.auth), join(text("WebPush: info\0"), theirs, open), 32)) as BufferSource
  const key = await stretch(seed, salt, text("Content-Encoding: aes128gcm\0"), 16)
  const iv = await stretch(seed, salt, text("Content-Encoding: nonce\0"), 12)
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, await crypto.subtle.importKey("raw", key as BufferSource, "AES-GCM", false, ["encrypt"]), join(text(message), new Uint8Array([2])) as BufferSource)
  return join(salt, new Uint8Array([0, 0, 16, 0, open.length]), open, new Uint8Array(sealed))
}

/** Proves to the push service that the message comes from Galla (RFC 8292). */
async function stamp(env: Env, endpoint: string, site: string) {
  const open = from64(env.VAPID_PUBLIC!)
  const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: to64(open.slice(1, 33)), y: to64(open.slice(33)), d: env.VAPID_PRIVATE! }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"])
  const part = (x: unknown) => to64(text(JSON.stringify(x)))
  const claim = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: site })}`
  const sign = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, text(claim) as BufferSource)
  return `vapid t=${claim}.${to64(new Uint8Array(sign))}, k=${env.VAPID_PUBLIC}`
}

/** "sent", "no" when it never will be, "later" when it is worth another try. A phone that is gone is forgotten. */
async function send(db: Database, env: Env, site: string, p: Phone, w: Words) {
  try {
    const r = await fetch(p.endpoint, {
      method: "POST", redirect: "manual",
      headers: { ttl: "43200", urgency: "normal", "content-encoding": "aes128gcm", "content-type": "application/octet-stream", authorization: await stamp(env, p.endpoint, site) },
      body: (await lock(JSON.stringify({ ...w, title: w.title.slice(0, 120), body: w.body.slice(0, 300) }), p)) as BodyInit,
    })
    if (r.status === 404 || r.status === 410) await db.prepare("DELETE FROM push WHERE endpoint = ?").bind(p.endpoint).run()
    else if (!r.ok) console.error("push", r.status, (await r.text()).slice(0, 200))
    return r.ok ? "sent" : r.status < 500 && r.status !== 429 ? "no" : "later"
  } catch (e) {
    console.error("push", e)
    return "later"
  }
}

/** Galla only ever sends to the push services of the browsers, never to an address someone made up. */
const service = (u: string) => {
  try {
    const x = new URL(u)
    return x.protocol === "https:" && !x.port && !x.username && /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(x.hostname)
  } catch {
    return false
  }
}
const clock = (tz: string, at: number) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(at).map((x) => [x.type, x.value]))
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) }
}

export type Wish = { sub?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }; lang?: string; tz?: string; bills?: boolean; groups?: boolean; nudge?: number | null }
export async function keepPhone(db: Database, user: User, w: Wish) {
  const no = new Refused(400, "This phone could not be set up for reminders.")
  const endpoint = w.sub?.endpoint, { p256dh, auth } = w.sub?.keys ?? {}
  const nudge = w.nudge ?? null
  if (typeof endpoint !== "string" || endpoint.length > 1000 || !service(endpoint) || typeof p256dh !== "string" || typeof auth !== "string" || (nudge !== null && !(Number.isInteger(nudge) && nudge >= 0 && nudge <= 23))) throw no
  try {
    if (from64(p256dh).length !== 65 || from64(auth).length !== 16) throw no
    clock(String(w.tz), Date.now())
  } catch {
    throw no
  }
  await db.batch([
    // One phone belongs to whoever signed in last. Changing a choice does not repeat what today already had.
    db.prepare(`INSERT INTO push (endpoint, user, p256dh, auth, lang, tz, bills, groups, nudge, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (endpoint) DO UPDATE SET user = excluded.user, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang, tz = excluded.tz, bills = excluded.bills, groups = excluded.groups, nudge = excluded.nudge, at = excluded.at`)
      .bind(endpoint, user.id, p256dh, auth, w.lang === "hi" ? "hi" : "en", String(w.tz), w.bills ? 1 : 0, w.groups ? 1 : 0, nudge, Date.now()),
    db.prepare("DELETE FROM push WHERE user = ? AND endpoint NOT IN (SELECT endpoint FROM push WHERE user = ? ORDER BY at DESC LIMIT 10)").bind(user.id, user.id),
  ])
  return { ok: true }
}
export async function dropPhone(db: Database, user: User, endpoint: unknown) {
  await db.prepare("DELETE FROM push WHERE endpoint = ? AND user = ?").bind(String(endpoint), user.id).run()
  return { ok: true }
}
export async function tryPhone(db: Database, env: Env, site: string, user: User, endpoint: unknown) {
  const p = await db.prepare("SELECT * FROM push WHERE endpoint = ? AND user = ?").bind(String(endpoint), user.id).first<Phone>()
  if (!p || (await send(db, env, site, p, { title: say(p.lang, "Reminders work"), body: say(p.lang, "They will look like this."), url: "/#you", tag: "try" })) !== "sent") throw new Refused(502, "The reminder could not be sent. Try again in a minute.")
  return { ok: true }
}

/** People who hide amounts in Galla do not want them on a locked screen either. */
async function hides(db: Database, user: string) {
  const s = await db.prepare("SELECT data FROM mine WHERE user = ? AND store = 'kv' AND id = 'settings'").bind(user).first<{ data: string | null }>()
  return !!(s?.data && JSON.parse(s.data).hide)
}

function lineWords(l: Line, name: (id: string) => string, lang: string, hide: boolean) {
  const m = inr(l.amount), by = name(l.by)
  if (l.kind === "give") return hide ? say(lang, "{0} gave money", [by]) : say(lang, "{0} gave {1}", [by, m])
  if (l.kind === "pay") return l.by === FUND
    ? (hide ? say(lang, "{0} was repaid", [name(l.to!)]) : say(lang, "{0} was repaid {1}", [name(l.to!), m]))
    : (hide ? say(lang, "{0} gave money to {1}", [by, name(l.to!)]) : say(lang, "{0} gave {1} to {2}", [by, m, name(l.to!)]))
  if (l.by === FUND) return hide ? say(lang, "{0}, from the shared money", [l.what]) : say(lang, "{0} for {1}, from the shared money", [m, l.what])
  return hide ? say(lang, "{0} paid for {1}", [by, l.what]) : say(lang, "{0} paid {1} for {2}", [by, m, l.what])
}

/** Tells the others in a group. Runs after the answer has gone out, so nobody waits for it. */
export async function tellGroup(db: Database, env: Env, site: string, from: User, news: News[]) {
  let left = 40
  for (const n of news) {
    const g = await db.prepare("SELECT data FROM groups WHERE id = ?").bind(n.gid).first<{ data: string }>()
    const phones = (await db.prepare(`SELECT p.*, m.role FROM members m JOIN push p ON p.user = m.user WHERE m.gid = ? AND m.user <> ? AND m.role <> 'waiting' AND p.groups = 1`).bind(n.gid, from.id).all<Phone & { role: string }>()).results
    if (!g || !phones.length) continue
    const group = JSON.parse(g.data) as Group
    const name = (id: string) => group.people.find((p) => p.id === id)?.name ?? "?"
    const adder = await db.prepare("SELECT pid FROM members WHERE gid = ? AND user = ?").bind(n.gid, from.id).first<{ pid: string }>()
    const shy = new Map<string, boolean>()
    for (const u of new Set(phones.map((p) => p.user))) shy.set(u, await hides(db, u))
    const list = phones.filter((p) => !n.asks || p.role === "manager").slice(0, left)
    left -= list.length
    await Promise.all(list.map((p) => send(db, env, site, p, {
      title: group.name, url: `/#group-${n.gid}`, tag: n.lines[0]?.id ?? `ask-${n.gid}`,
      body: n.asks ? say(p.lang, "{0} asks to join. Open the group’s settings to let them in", [n.asks]) : n.lines.length > 1 ? say(p.lang, "{0} new entries from {1}", [n.lines.length, adder ? name(adder.pid) : from.name]) : lineWords(n.lines[0], name, p.lang, shy.get(p.user)!),
    })))
  }
}

/** Bills due tomorrow, from 9 in the morning, and the daily question. Called every 15 minutes; each happens once a day per phone. */
export async function tick(db: Database, env: Env, site: string, now = Date.now()) {
  const phones = (await db.prepare("SELECT * FROM push WHERE bills = 1 OR nudge IS NOT NULL").all<Phone>()).results
  let sent = 0, looked = 0
  for (const p of phones) {
    if (sent >= 40 || looked >= 300) break // the rest wait for the next knock
    const { day, hour } = clock(p.tz, now)
    const jobs: ["billed" | "nudged", () => Promise<Words | null>][] = []
    if (p.bills && hour >= 9 && hour < 21 && p.billed !== day) jobs.push(["billed", async () => {
      const tomorrow = addDays(day, 1)
      const due = (await db.prepare("SELECT data FROM mine WHERE user = ? AND store = 'bills' AND data IS NOT NULL").bind(p.user).all<{ data: string }>()).results.map((r) => JSON.parse(r.data) as Bill).filter((b) => dueDates(b, tomorrow, tomorrow).length).sort((a, b) => b.amount - a.amount)
      if (!due.length) return null
      const hide = await hides(db, p.user), total = inr(due.reduce((a, b) => a + b.amount, 0))
      return { url: "/#bills", tag: "bills", title: due.length === 1 ? due[0].name : say(p.lang, "{0} bills tomorrow", [due.length]), body: due.length > 1 ? `${due.map((b) => b.name).join(", ")}${hide ? "" : `. ${total}`}` : hide ? say(p.lang, "Due tomorrow") : say(p.lang, "{0} is due tomorrow", [total]) }
    }])
    if (p.nudge !== null && hour >= p.nudge && hour < p.nudge + 3 && p.nudged !== day) jobs.push(["nudged", async () => {
      const some = await db.prepare("SELECT 1 AS x FROM mine WHERE user = ? AND store = 'entries' AND data IS NOT NULL AND json_extract(data, '$.date') = ? UNION ALL SELECT 1 FROM lines WHERE gid IN (SELECT gid FROM members WHERE user = ?) AND author = ? AND data IS NOT NULL AND json_extract(data, '$.date') = ? LIMIT 1").bind(p.user, day, p.user, p.user, day).first()
      return some ? null : { url: "/#home", tag: "nudge", title: say(p.lang, "Anything to add today?"), body: say(p.lang, "It takes a few seconds, and keeps your daily number right.") }
    }])
    for (const [mark, words] of jobs) {
      looked++
      // Marked first, and only once, so two knocks at the same moment cannot both send.
      const mine = await db.prepare(`UPDATE push SET ${mark} = ? WHERE endpoint = ? AND ${mark} IS NOT ? RETURNING 1 AS x`).bind(day, p.endpoint, day).first()
      if (!mine) continue
      const w = await words()
      if (!w) continue
      sent++
      if ((await send(db, env, site, p, w)) === "later") await db.prepare(`UPDATE push SET ${mark} = ? WHERE endpoint = ?`).bind(p[mark], p.endpoint).run()
    }
  }
  return { phones: phones.length, sent }
}
