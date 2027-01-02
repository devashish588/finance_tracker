import { change, type Change, changes, type Member, tick } from "./groups"
import type { News } from "./push"
import { type Group } from "../lib/types"
import { type Database, Refused, type Statement, type User } from "./types"

const STORES = ["entries", "bills", "goals", "groups", "lines", "kv"]
type Mine = { store: string; id: string; data: unknown; base: number }
export type Ask = { as?: string; since?: number; mine?: Mine[]; groups?: { id: string; since: number; lines?: Change[]; settings?: Group; was?: Group }[] }

/** One round trip: takes this phone's changes, answers with everyone else's. */
export async function sync(db: Database, user: User, ask: Ask, news: News[] = []) {
  // The phone says whose records it holds. Someone else may have signed in on it since.
  if (ask.as && ask.as !== user.id) throw new Refused(401, "Please sign in.")
  const since = Number(ask.since) || 0, mine = ask.mine ?? [], groups = ask.groups ?? []
  if (!Array.isArray(mine) || !Array.isArray(groups) || mine.length > 500 || groups.length > 60 || groups.reduce((a, g) => a + (g.lines?.length ?? 0), 0) > 200) throw new Refused(413, "Too much at once.")
  const put: Statement[] = []
  for (const r of mine) {
    const text = r.data === null ? null : JSON.stringify(r.data)
    if (!STORES.includes(r.store) || typeof r.id !== "string" || !r.id || r.id.length > 100 || (text !== null && (text.length > 65536 || (r.data as { id?: string }).id !== r.id))) throw new Refused(400, "One of your records could not be read.")
    put.push(db.prepare("INSERT INTO mine (user, store, id, data, v) VALUES (?, ?, ?, ?, (SELECT n FROM clock WHERE scope = ?)) ON CONFLICT (user, store, id) DO UPDATE SET data = excluded.data, v = excluded.v").bind(user.id, r.store, r.id, text, user.id))
  }
  if (put.length) await db.batch([tick(db, user.id), ...put])

  const members = (await db.prepare("SELECT * FROM members WHERE user = ?").bind(user.id).all<Member>()).results
  const results: Record<string, { refused: { id: string; why: string }[]; clashed: string[] }> = {}
  for (const g of groups) {
    if ((g.lines?.length || g.settings) && members.some((m) => m.gid === g.id && m.role !== "waiting")) results[g.id] = await change(db, user, g.id, g.lines ?? [], g.settings, news, g.was)
  }
  const rows = (await db.prepare("SELECT store, id, data, v FROM mine WHERE user = ? AND v > ? ORDER BY v").bind(user.id, since).all<{ store: string; id: string; data: string | null; v: number }>()).results
  return {
    until: rows.length ? rows[rows.length - 1].v : since,
    mine: rows.map((r) => ({ ...r, data: r.data ? JSON.parse(r.data) : null })),
    groups: await Promise.all(members.filter((m) => m.role !== "waiting").map(async (m) => ({ ...(await changes(db, m, groups.find((g) => g.id === m.gid)?.since ?? 0)), ...results[m.gid] }))),
    waiting: members.filter((m) => m.role === "waiting").map((m) => m.gid),
  }
}
