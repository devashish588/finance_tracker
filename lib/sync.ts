import { groupHere, groupOnline, lineHere, lineOnline } from "./shared"
import { keptEntries } from "./groups"
import { adopt, receive, snapshot, write, type Account, type Change, type Mark } from "./store"
import type { Group, Line, Settings } from "./types"

export type User = { id: string; name: string }
type Online = {
  id: string; pid: string; role: "manager" | "member"; until: number; group: Group; members: NonNullable<Group["shared"]>["members"]; invite?: string | null; approve?: boolean
  lines: { id: string; data: Line | null; mine: boolean; v: number }[]; refused?: { id: string; why: string }[]; clashed?: string[]
}
type Answer = { until: number; mine: { store: Mark["store"]; id: string; data: { id: string } | null }[]; groups: Online[]; waiting: string[] }

/** The server said no, or could not be reached (status 0). */
export class Problem extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}
export type Call = <T>(method: string, path: string, body?: unknown) => Promise<T>
export const call: Call = async (method, path, body) => {
  let r: Response
  try {
    r = await fetch(`/api/${path}`, { method, headers: { "x-galla": "1", ...(body !== undefined && { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new Problem(0, "No connection. Galla will try again.")
  }
  const data = await r.json().catch(() => null)
  if (!r.ok || !data) throw new Problem(data ? r.status : 503, data?.error ?? "Something went wrong. Your data on this phone is safe.")
  return data
}

export type Result = { left: number; refused: string[]; clashed: number; gone: string[]; waiting: string[] }

/** Sends what changed here and fetches what changed elsewhere, until both sides agree. */
export async function sync(ask: Call = call): Promise<Result | null> {
  const all: Result = { left: 0, refused: [], clashed: 0, gone: [], waiting: [] }
  for (let round = 0; round < 40; round++) {
    const now = await snapshot()
    const account = now.account
    if (!account) return null
    const shared = new Map(now.groups.filter((g) => g.shared).map((g) => [g.id, g]))
    const rows = { entries: now.entries, bills: now.bills, goals: now.goals, groups: now.groups, lines: now.lines, kv: now.settings ? [{ id: "settings", ...now.settings }] : [] }
    const index = new Map<string, { id: string }>(Object.entries(rows).flatMap(([s, list]) => list.map((r) => [`${s}/${r.id}`, r] as const)))
    const mine: unknown[] = [], sent: Mark[] = []
    const groups = new Map([...shared.keys()].map((id) => [id, { id, since: account.groups[id] ?? 0, lines: [] as unknown[], settings: undefined as Group | undefined, was: undefined as Group | undefined }]))
    let lines = 0
    for (const m of now.outbox) {
      const row = index.get(m.id)
      const g = m.store === "groups" ? shared.get(m.rid) : m.gid ? shared.get(m.gid) : undefined
      if (g) {
        const to = groups.get(g.id)!
        if (m.store === "groups") {
          to.settings = groupOnline(row as Group, g.shared!.pid)
          to.was = g.shared!.was
        }
        else {
          if (lines >= 150) continue
          lines++
          const l = row as Line | undefined
          to.lines.push({ id: m.rid, data: l ? lineOnline(l, g.shared!.pid) : null, base: l?.v ?? 0, ...(l?.auto && { auto: true }) })
        }
      } else {
        if (mine.length >= 400) continue
        mine.push({ store: m.store, id: m.rid, data: row ?? null, base: 0 })
      }
      sent.push(m)
    }
    const answer = await ask<Answer>("POST", "sync", { since: account.since, mine, groups: [...groups.values()] })

    const put: NonNullable<Change["put"]> = [], del: NonNullable<Change["del"]> = []
    // A group that went online lives there now, so leftovers of it among my own records are ignored.
    const moved = new Set([...shared.keys(), ...answer.groups.map((g) => g.id)])
    const movedLines = new Set([...now.lines.filter((l) => moved.has(l.gid)).map((l) => l.id), ...answer.groups.flatMap((g) => g.lines.map((l) => l.id))])
    for (const r of answer.mine) {
      if ((r.store === "groups" && moved.has(r.id)) || (r.store === "lines" && (movedLines.has(r.id) || moved.has((r.data as Line | null)?.gid ?? "")))) continue
      if (r.data) put.push([r.store, r.data as never])
      else del.push([r.store, r.id])
    }
    const until: Account["groups"] = {}
    for (const g of answer.groups) {
      const old = shared.get(g.id)
      const here: Group = { ...groupHere(g.group, g.pid), shared: { pid: g.pid, role: g.role, members: g.members, was: g.group, ...(g.role === "manager" && { invite: g.invite, approve: g.approve }) } }
      if (JSON.stringify(old) !== JSON.stringify(here)) put.push(["groups", here])
      for (const l of g.lines) l.data ? put.push(["lines", { ...lineHere(l.data, g.pid), mine: l.mine, v: l.v }]) : del.push(["lines", l.id])
      for (const no of g.refused ?? []) {
        all.refused.push(no.why)
        if (no.id !== g.id) del.push(["lines", no.id])
      }
      all.clashed += g.clashed?.length ?? 0
      // After a refusal, fetch the group afresh so this phone shows what the others see.
      until[g.id] = g.refused?.length ? 0 : g.until
    }
    const open = new Set(answer.groups.map((g) => g.id))
    const kept: ReturnType<typeof keptEntries> = []
    for (const g of shared.values()) {
      if (open.has(g.id)) continue
      all.gone.push(g.name)
      kept.push(...keptEntries(g, now.lines))
      del.push(["groups", g.id], ...now.lines.filter((l) => l.gid === g.id).map((l) => ["lines", l.id] as ["lines", string]))
    }
    // Before the group itself goes, so that the sums never jump. They belong to me, so they go online as mine.
    if (kept.length) await write({ put: kept.map((e) => ["entries", e] as ["entries", typeof e]) })
    const back = new Set(answer.groups.filter((g) => !shared.has(g.id)).flatMap((g) => g.lines.map((l) => `kept-${l.id}`)))
    const again = back.size ? now.entries.filter((e) => back.has(e.id)) : []
    if (again.length) await write({ del: again.map((e) => ["entries", e.id] as ["entries", string]) })
    await receive({ put, del }, sent, { ...account, since: answer.until, groups: until, synced: Date.now() })
    all.waiting = answer.waiting
    all.left = (await snapshot()).outbox.length
    if (!all.left && !answer.groups.some((g) => g.refused?.length)) return all
  }
  return all
}

/** What to ask after signing in on a phone. "both" means each side has its own data. */
export async function compare(user: User, ask: Call = call) {
  const here = await snapshot()
  if (here.account?.user.id === user.id) return "same" as const
  const there = (await ask<Answer>("POST", "sync", {})).mine.some((r) => r.store === "kv" && r.data)
  const used = !!here.settings && !here.account
  return there ? (used ? ("both" as const) : ("there" as const)) : used ? ("here" as const) : ("new" as const)
}
export const enter = (user: User, push: "all" | "records" | "none") => adopt({ id: "account", user, since: 0, groups: {} }, push)

/** Puts a group from this phone online. I become its manager. */
export async function shareGroup(g: Group, lines: Line[], user: User, ask: Call = call) {
  const pid = crypto.randomUUID()
  const named = { ...g, people: g.people.map((p) => (p.id === "me" ? { ...p, name: user.name } : p)) }
  const mine = lines.filter((l) => l.gid === g.id)
  await ask("POST", "groups", { group: groupOnline(named, pid), lines: mine.map((l) => lineOnline(l, pid)), pid })
  // From now on it belongs to the group, not to my own records.
  const { account, outbox } = await snapshot()
  await receive({ put: [["groups", { ...named, shared: { pid, role: "manager", members: [{ pid, role: "manager", name: user.name }] } }]] }, outbox.filter((m) => m.rid === g.id || m.gid === g.id), account)
  const old = [{ store: "groups", id: g.id }, ...mine.map((l) => ({ store: "lines", id: l.id }))]
  for (let i = 0; i < old.length; i += 400) await ask("POST", "sync", { since: 1e15, mine: old.slice(i, i + 400).map((r) => ({ ...r, data: null, base: 0 })) })
  return sync(ask)
}

/** Settings for someone who came for a group and has not set up their own money. */
export const visitor = (today: string, cats: string[], wall: string): Settings => ({ payday: 1, income: 0, save: 0, wall, cats, hide: false, cycle: `${today.slice(0, 7)}-01`, unset: true })
