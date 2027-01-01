import { ME, type Group, type Line } from "./types"

// On the phone the owner is always ME and comes first. Online everyone has a plain id.
const swap = (from: string, to: string) => (id: string) => (id === from ? to : id)
/** Keeps the order, because odd paise go to the first people. */
const keys = (split: Record<string, number>, f: (id: string) => string) => Object.fromEntries(Object.entries(split).map(([id, v]) => [f(id), v]))

function mapGroup(g: Group, f: (id: string) => string): Group {
  return { ...g, people: g.people.map((p) => ({ ...p, id: f(p.id) })), ...(g.holder && { holder: f(g.holder) }), repeats: g.repeats.map((r) => ({ ...r, by: f(r.by), split: keys(r.split, f) })) }
}
const mapLine = (l: Line, f: (id: string) => string): Line => ({ ...l, by: f(l.by), ...(l.to && { to: f(l.to) }), ...(l.split && { split: keys(l.split, f) }) })

export function groupOnline(g: Group, pid: string): Group {
  const { shared: _, ...plain } = mapGroup(g, swap(ME, pid))
  return plain
}
export function lineOnline(l: Line, pid: string): Line {
  const { v: _, mine: __, auto: ___, ...plain } = mapLine(l, swap(ME, pid))
  return plain
}
export function groupHere(g: Group, pid: string): Group {
  const here = mapGroup(g, swap(pid, ME))
  return { ...here, people: [...here.people.filter((p) => p.id === ME), ...here.people.filter((p) => p.id !== ME)] }
}
export const lineHere = (l: Line, pid: string) => mapLine(l, swap(pid, ME))

/** What I may do in a group. Everything, when it is only on my phone. */
export const canManage = (g: Group) => !g.shared || g.shared.role === "manager"
export const canEdit = (g: Group, l: Line) => canManage(g) || l.mine !== false
