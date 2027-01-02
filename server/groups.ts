import { soundGroups } from "../lib/backup"
import { FUND, type Group, type Line } from "../lib/types"
import { secret } from "./auth"
import { mergeSettings } from "./merge"
import type { News } from "./push"
import { type Database, Refused, type Role, type Statement, type User } from "./types"

export interface Member { gid: string; user: string; pid: string; role: Role; at: number }
type Row = { id: string; data: string; v: number; invite: string | null; approve: number }

export const tick = (db: Database, scope: string) => db.prepare("INSERT INTO clock (scope, n) VALUES (?, 1) ON CONFLICT (scope) DO UPDATE SET n = n + 1").bind(scope)
const NOW = "(SELECT n FROM clock WHERE scope = ?)"

export const memberOf = (db: Database, gid: string, user: string) => db.prepare("SELECT * FROM members WHERE gid = ? AND user = ?").bind(gid, user).first<Member>()
const row = (db: Database, gid: string) => db.prepare("SELECT * FROM groups WHERE id = ?").bind(gid).first<Row>()

async function must(db: Database, gid: string, user: User, manager = false) {
  const m = await memberOf(db, gid, user.id)
  if (!m || m.role === "waiting") throw new Refused(404, "This group is not open to you.")
  if (manager && m.role !== "manager") throw new Refused(403, "Only a manager can do this.")
  return m
}
const note = (db: Database, gid: string, who: string, what: string, after: string | null = null, before: string | null = null) =>
  db.prepare("INSERT INTO history (gid, at, who, what, before, after) VALUES (?, ?, ?, ?, ?, ?)").bind(gid, Date.now(), who, what, before, after)

/** Puts a group from someone's phone online, with its link, in one step: all of it happens, or nothing. Ids are already shared ones: nobody is "me". */
export async function share(db: Database, user: User, body: { group: Group; lines: Line[]; pid: string }) {
  const { group: g, lines, pid } = body ?? {}
  if (!Array.isArray(lines) || lines.length > 5000 || !soundGroups([g], lines, false) || !g.people.some((p) => p.id === pid && !p.left) || g.people.length > 200 || g.people.some((p) => p.id === "me"))
    throw new Refused(400, "This group could not be read.")
  if (await row(db, g.id)) throw new Refused(409, "This group is already shared.")
  const many = await db.prepare("SELECT COUNT(*) AS n FROM members WHERE user = ?").bind(user.id).first<{ n: number }>()
  if (many!.n >= 50) throw new Refused(400, "You are in 50 groups already. Leave one first.")
  const invite = secret(16)
  const put: Statement[] = [
    tick(db, g.id), tick(db, user.id),
    db.prepare(`INSERT INTO groups (id, data, v, invite) VALUES (?, ?, ${NOW}, ?)`).bind(g.id, JSON.stringify(g), g.id, invite),
    // From now on it belongs to the group, not to the person's own records.
    db.prepare(`UPDATE mine SET data = NULL, v = ${NOW} WHERE user = ? AND data IS NOT NULL AND ((store = 'groups' AND id = ?) OR (store = 'lines' AND json_extract(data, '$.gid') = ?))`).bind(user.id, user.id, g.id, g.id),
    db.prepare("INSERT INTO members (gid, user, pid, role, at) VALUES (?, ?, ?, 'manager', ?)").bind(g.id, user.id, pid, Date.now()),
    ...lines.map((l) => db.prepare(`INSERT INTO lines (gid, id, data, author, v) VALUES (?, ?, ?, ?, ${NOW})`).bind(g.id, l.id, JSON.stringify(l), user.id, g.id)),
    note(db, g.id, user.name, "shared"),
  ]
  await db.batch(put)
  return { ok: true, invite }
}

/** auto: a monthly bill that a phone added by itself, so it never replaces one that is there. */
export type Change = { id: string; data: Line | null; base: number; auto?: boolean }

/** Applies changes to one group. Each is accepted or refused by itself; refused ones carry the reason. */
export async function change(db: Database, user: User, gid: string, changes: Change[], sent?: Group, news: News[] = [], was?: Group) {
  const me = await must(db, gid, user)
  const boss = me.role === "manager"
  const g = JSON.parse((await row(db, gid))!.data) as Group
  const put: Statement[] = []
  const refused: { id: string; why: string }[] = []
  const clashed: string[] = []
  const added: Line[] = []
  let now = g
  let settings = sent
  if (sent && was?.id === gid && soundGroups([was], [], false) && soundGroups([sent], [], false)) settings = mergeSettings(was, sent, g)
  if (settings && JSON.stringify(settings) !== JSON.stringify(g)) {
    const ids = new Set(settings.people?.map?.((p) => p.id))
    const used = new Set((await db.prepare("SELECT pid FROM members WHERE gid = ?").bind(gid).all<{ pid: string }>()).results.map((m) => m.pid))
    for (const { data } of (await db.prepare("SELECT data FROM lines WHERE gid = ? AND data IS NOT NULL").bind(gid).all<{ data: string }>()).results) {
      const l = JSON.parse(data) as Line
      for (const x of [l.by, l.to, ...Object.keys(l.split ?? {})]) if (x && x !== FUND) used.add(x)
    }
    if (!boss) refused.push({ id: gid, why: "Only a manager can change the settings." })
    else if (settings.id !== gid || settings.type !== g.type || !soundGroups([settings], [], false) || settings.people.length > 200 || ids.has("me") || JSON.stringify(settings).length > 65536) refused.push({ id: gid, why: "These settings could not be read." })
    else if ([...used].some((x) => !ids.has(x))) refused.push({ id: gid, why: "Someone in this group has entries or an account, so the name has to stay." })
    else {
      now = settings
      put.push(db.prepare(`UPDATE groups SET data = ?, v = ${NOW} WHERE id = ?`).bind(JSON.stringify(settings), gid, gid), note(db, gid, user.name, "settings", JSON.stringify(settings), JSON.stringify(g)))
    }
  }
  for (const c of changes) {
    const no = (why: string) => refused.push({ id: String(c?.id), why })
    if (typeof c?.id !== "string" || !c.id || c.id.length > 100) { no("This entry could not be read."); continue }
    const old = await db.prepare("SELECT data, author, v FROM lines WHERE gid = ? AND id = ?").bind(gid, c.id).first<{ data: string | null; author: string | null; v: number }>()
    const before = old?.data ? (JSON.parse(old.data) as Line) : null
    if (c.auto && old) continue
    if (!boss && old && old.author !== user.id) { no("Only the person who added this, or a manager, can change it."); continue }
    if (c.data === null) {
      if (!before) continue
      put.push(
        db.prepare("INSERT INTO history (gid, at, who, what, line, before) SELECT gid, ?, ?, 'deleted', id, data FROM lines WHERE gid = ? AND id = ?").bind(Date.now(), user.name, gid, c.id),
        db.prepare(`UPDATE lines SET data = NULL, v = ${NOW} WHERE gid = ? AND id = ?`).bind(gid, gid, c.id),
      )
      continue
    }
    const l = c.data, text = JSON.stringify(l)
    if (l.id !== c.id || l.gid !== gid || text.length > 16384 || !soundGroups([now], [l], false)) { no("This entry could not be read."); continue }
    if (!boss && now.type === "fest" && (l.kind !== "spend" || l.by === FUND)) { no("Only a manager can record money going in or out of the fund."); continue }
    if (old?.data === text) continue
    // Someone else changed it since this phone last looked. The later one stands and the other stays in the history.
    if (before && c.base < old!.v) clashed.push(c.id)
    if (!old) added.push(l)
    put.push(
      db.prepare("INSERT INTO history (gid, at, who, what, line, before, after) VALUES (?, ?, ?, ?, ?, (SELECT data FROM lines WHERE gid = ? AND id = ?), ?)").bind(gid, Date.now(), user.name, before ? "changed" : "added", c.id, gid, c.id, text),
      db.prepare(`INSERT INTO lines (gid, id, data, author, v) VALUES (?, ?, ?, ?, ${NOW}) ON CONFLICT (gid, id) DO UPDATE SET data = excluded.data, v = excluded.v`).bind(gid, c.id, text, user.id, gid),
    )
  }
  if (put.length) await db.batch([tick(db, gid), ...put])
  if (added.length) news.push({ gid, lines: added })
  return { refused, clashed }
}

/** Everything in a group that changed after `since`. */
export async function changes(db: Database, m: Member, since: number) {
  const g = (await row(db, m.gid))!
  const [lines, members, clock] = await Promise.all([
    db.prepare("SELECT id, data, author, v FROM lines WHERE gid = ? AND v > ?").bind(m.gid, since).all<{ id: string; data: string | null; author: string | null; v: number }>(),
    db.prepare("SELECT m.pid, m.role, m.user, u.name FROM members m LEFT JOIN users u ON u.id = m.user WHERE m.gid = ? ORDER BY m.at").bind(m.gid).all<{ pid: string; role: Role; user: string; name: string }>(),
    db.prepare("SELECT n FROM clock WHERE scope = ?").bind(m.gid).first<{ n: number }>(),
  ])
  const boss = m.role === "manager"
  // Never past a line that another write may have added while these were being read.
  const until = lines.results.reduce((a, l) => Math.max(a, l.v), Math.max(since, Math.min(g.v, clock!.n)))
  return {
    id: m.gid, pid: m.pid, role: m.role, until, group: JSON.parse(g.data) as Group,
    members: members.results.filter((x) => boss || x.role !== "waiting").map((x) => ({ pid: x.pid, role: x.role, name: x.name })),
    lines: lines.results.map((l) => ({ id: l.id, data: l.data ? (JSON.parse(l.data) as Line) : null, mine: l.author === m.user, v: l.v })),
    ...(boss && { invite: g.invite, approve: !!g.approve }),
  }
}

export async function setInvite(db: Database, user: User, gid: string, body: { on: boolean; approve: boolean; renew?: boolean }) {
  await must(db, gid, user, true)
  const old = (await row(db, gid))!
  const invite = body.on ? (old.invite && !body.renew ? old.invite : secret(16)) : null
  await db.batch([tick(db, gid), db.prepare(`UPDATE groups SET invite = ?, approve = ?, v = ${NOW} WHERE id = ?`).bind(invite, body.approve ? 1 : 0, gid, gid), note(db, gid, user.name, body.on ? "link on" : "link off")])
  return { invite, approve: !!body.approve }
}

async function byInvite(db: Database, token: string) {
  const g = token ? await db.prepare("SELECT * FROM groups WHERE invite = ?").bind(token).first<Row>() : null
  if (!g) throw new Refused(404, "This link no longer works. Ask for a new one.")
  return { g, group: JSON.parse(g.data) as Group }
}
/** What an invite shows. Works before signing in, because the link itself is the key. */
export async function lookInvite(db: Database, user: User | null, token: string) {
  const { g, group } = await byInvite(db, token)
  const taken = new Set((await db.prepare("SELECT pid FROM members WHERE gid = ?").bind(g.id).all<{ pid: string }>()).results.map((m) => m.pid))
  const mine = user && (await memberOf(db, g.id, user.id))
  return { id: g.id, name: group.name, type: group.type, approve: !!g.approve, joined: mine?.role ?? null, free: group.people.filter((p) => !p.left && !taken.has(p.id)) }
}
export async function join(db: Database, user: User, token: string, body: { pid?: string; name?: string }, news: News[] = []) {
  const { g, group } = await byInvite(db, token)
  const mine = await memberOf(db, g.id, user.id)
  if (mine) return { id: g.id, role: mine.role }
  const role: Role = g.approve ? "waiting" : "member"
  const put: Statement[] = []
  let pid = body.pid
  if (pid) {
    if (!group.people.some((p) => p.id === pid && !p.left)) throw new Refused(400, "That name is not in this group.")
  } else {
    const name = String(body.name ?? "").trim().slice(0, 40)
    if (!name) throw new Refused(400, "Choose who you are.")
    if (group.people.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new Refused(409, "That name is already in the group. Pick it from the list, or add your surname.")
    if (group.people.length >= 200) throw new Refused(400, "This group is full.")
    pid = crypto.randomUUID()
    put.push(db.prepare("UPDATE groups SET data = json_insert(data, '$.people[#]', json(?)) WHERE id = ?").bind(JSON.stringify({ id: pid, name }), g.id))
  }
  try {
    // First, so that a name someone just took stops everything.
    await db.batch([db.prepare("INSERT INTO members (gid, user, pid, role, at) VALUES (?, ?, ?, ?, ?)").bind(g.id, user.id, pid, role, Date.now()), tick(db, g.id), ...put, db.prepare(`UPDATE groups SET v = ${NOW} WHERE id = ?`).bind(g.id, g.id), note(db, g.id, user.name, role === "waiting" ? "asked to join" : "joined", pid)])
  } catch (e) {
    if (/UNIQUE/i.test(String(e))) throw new Refused(409, "Someone else just took that name. Pick another.")
    throw e
  }
  if (role === "waiting") news.push({ gid: g.id, lines: [], asks: group.people.find((p) => p.id === pid)?.name ?? user.name })
  return { id: g.id, role }
}

/** approve, member, manager, or remove. Lines and the name always stay. */
export async function setMember(db: Database, user: User, gid: string, pid: string, to: "member" | "manager" | "remove") {
  const me = await must(db, gid, user)
  const them = await db.prepare("SELECT * FROM members WHERE gid = ? AND pid = ?").bind(gid, pid).first<Member>()
  if (!them) throw new Refused(404, "This person has no account in the group.")
  const leaving = them.user === user.id && to === "remove"
  if (me.role !== "manager" && !leaving) throw new Refused(403, "Only a manager can do this.")
  if (!["member", "manager", "remove"].includes(to)) throw new Refused(400, "That is not possible.")
  // Checked inside the write, so two managers stepping down together cannot leave the group without one.
  const others = "EXISTS (SELECT 1 FROM members x WHERE x.gid = ? AND x.role = 'manager' AND x.pid <> ?)"
  const alone = (await db.prepare("SELECT COUNT(*) AS n FROM members WHERE gid = ? AND role <> 'waiting'").bind(gid).first<{ n: number }>())!.n === 1
  if (leaving && alone) {
    await bin(db, gid)
    return { ok: true }
  }
  const keep = them.role === "manager" && to !== "manager"
  const act = to === "remove"
    ? db.prepare(`DELETE FROM members WHERE gid = ? AND pid = ?${keep ? ` AND ${others}` : ""}`).bind(gid, pid, ...(keep ? [gid, pid] : []))
    : db.prepare(`UPDATE members SET role = ? WHERE gid = ? AND pid = ?${keep ? ` AND ${others}` : ""}`).bind(to, gid, pid, ...(keep ? [gid, pid] : []))
  await db.batch([act, tick(db, gid), db.prepare(`UPDATE groups SET v = ${NOW} WHERE id = ?`).bind(gid, gid)])
  const after = await db.prepare("SELECT role FROM members WHERE gid = ? AND pid = ?").bind(gid, pid).first<{ role: Role }>()
  if ((after?.role ?? "remove") !== to) throw new Refused(409, "A group needs a manager. Make someone else a manager first.")
  // The old link would let them straight back in.
  if (to === "remove" && !leaving) await db.prepare("UPDATE groups SET invite = ? WHERE id = ? AND invite IS NOT NULL").bind(secret(16), gid).run()
  await note(db, gid, user.name, leaving ? "left" : to === "remove" ? "removed" : them.role === "waiting" ? "approved" : `made ${to}`, pid).run()
  return { ok: true }
}

const wipe = (db: Database, gid: string) => ["lines", "history", "members", "trash"].map((t) => db.prepare(`DELETE FROM ${t} WHERE gid = ?`).bind(gid)).concat(db.prepare("DELETE FROM groups WHERE id = ?").bind(gid), db.prepare("DELETE FROM clock WHERE scope = ?").bind(gid))

export async function removeGroup(db: Database, user: User, gid: string) {
  await must(db, gid, user, true)
  await bin(db, gid)
  return { ok: true }
}

const MONTH = 30 * 864e5
type Gone = { gid: string; at: number; name: string; members: string }
type Was = Pick<Member, "user" | "pid" | "role" | "at">
/** Closes a group to everyone. Its managers can bring it back for 30 days. */
async function bin(db: Database, gid: string) {
  const g = (await row(db, gid))!
  const members = (await db.prepare("SELECT user, pid, role, at FROM members WHERE gid = ?").bind(gid).all<Was>()).results
  await db.batch([
    db.prepare("INSERT OR REPLACE INTO trash (gid, at, name, members) VALUES (?, ?, ?, ?)").bind(gid, Date.now(), (JSON.parse(g.data) as Group).name, JSON.stringify(members)),
    db.prepare("DELETE FROM members WHERE gid = ?").bind(gid),
    db.prepare("UPDATE groups SET invite = NULL WHERE id = ?").bind(gid),
  ])
}
const binned = async (db: Database, user: User) =>
  (await db.prepare("SELECT * FROM trash WHERE at > ? AND instr(members, ?) > 0 ORDER BY at DESC").bind(Date.now() - MONTH, JSON.stringify(user.id)).all<Gone>()).results.map((g) => ({ ...g, members: JSON.parse(g.members) as Was[] }))
export const trash = async (db: Database, user: User) => ({ trash: (await binned(db, user)).filter((g) => g.members.some((m) => m.user === user.id && m.role === "manager")).map(({ gid, at, name }) => ({ gid, at, name })) })
export async function bringBack(db: Database, user: User, gid: string) {
  const g = (await binned(db, user)).find((x) => x.gid === gid && x.members.some((m) => m.user === user.id && m.role === "manager"))
  if (!g) throw new Refused(404, "This group can no longer be brought back.")
  await db.batch([
    ...g.members.map((m) => db.prepare("INSERT INTO members (gid, user, pid, role, at) VALUES (?, ?, ?, ?, ?)").bind(gid, m.user, m.pid, m.role, m.at)),
    db.prepare("DELETE FROM trash WHERE gid = ?").bind(gid), tick(db, gid), db.prepare(`UPDATE groups SET v = ${NOW} WHERE id = ?`).bind(gid, gid), note(db, gid, user.name, "restored"),
  ])
  return { ok: true }
}
/** Called by the clock. */
export async function emptyTrash(db: Database, now = Date.now()) {
  for (const { gid } of (await db.prepare("SELECT gid FROM trash WHERE at < ? LIMIT 20").bind(now - MONTH).all<{ gid: string }>()).results) await db.batch(wipe(db, gid))
}

export async function history(db: Database, user: User, gid: string, before: number) {
  await must(db, gid, user)
  const { results } = await db.prepare("SELECT n, at, who, what, line, before, after FROM history WHERE gid = ? AND n < ? ORDER BY n DESC LIMIT 50").bind(gid, before || 9e15).all<{ n: number; at: number; who: string; what: string; line: string | null; before: string | null; after: string | null }>()
  const open = (s: string | null) => { try { return s ? JSON.parse(s) : null } catch { return s } }
  return { history: results.map((h) => ({ ...h, before: open(h.before), after: open(h.after) })) }
}

/** Removes a person and their own data. Groups keep going: someone else becomes manager if needed. */
export async function removeUser(db: Database, user: User) {
  const mine = (await db.prepare("SELECT * FROM members WHERE user = ?").bind(user.id).all<Member>()).results
  const put: Statement[] = []
  for (const m of mine) {
    const rest = (await db.prepare("SELECT * FROM members WHERE gid = ? AND user <> ? AND role <> 'waiting' ORDER BY at").bind(m.gid, user.id).all<Member>()).results
    if (!rest.length && m.role !== "waiting") { put.push(...wipe(db, m.gid)); continue }
    if (m.role === "manager" && !rest.some((x) => x.role === "manager")) put.push(db.prepare("UPDATE members SET role = 'manager' WHERE gid = ? AND user = ?").bind(m.gid, rest[0].user))
    put.push(tick(db, m.gid), db.prepare(`UPDATE groups SET v = ${NOW} WHERE id = ?`).bind(m.gid, m.gid), db.prepare("UPDATE lines SET author = NULL WHERE gid = ? AND author = ?").bind(m.gid, user.id), note(db, m.gid, user.name, "left", m.pid))
  }
  for (const g of await binned(db, user)) {
    const rest = g.members.filter((m) => m.user !== user.id)
    if (!rest.length) { put.push(...wipe(db, g.gid)); continue }
    if (!rest.some((m) => m.role === "manager")) rest[0].role = "manager"
    put.push(db.prepare("UPDATE trash SET members = ? WHERE gid = ?").bind(JSON.stringify(rest), g.gid), db.prepare("UPDATE lines SET author = NULL WHERE gid = ? AND author = ?").bind(g.gid, user.id))
  }
  for (const t of ["members", "mine", "sessions", "push"]) put.push(db.prepare(`DELETE FROM ${t} WHERE user = ?`).bind(user.id))
  put.push(db.prepare("DELETE FROM clock WHERE scope = ?").bind(user.id), db.prepare("DELETE FROM users WHERE id = ?").bind(user.id))
  await db.batch(put)
}
