import { onDay } from "./galla"
import { FUND, ME, type Entry, type Group, type Line } from "./types"

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

/** Divides an amount by weight. Leftover paise go to the first people, so it always adds up. */
export function shares(amount: number, split: Record<string, number>): Record<string, number> {
  const who = Object.entries(split).filter(([, w]) => w > 0)
  const total = sum(who.map(([, w]) => w))
  if (!total) return {}
  const out = Object.fromEntries(who.map(([id, w]) => [id, Math.floor((amount * w) / total)]))
  let rest = amount - sum(Object.values(out))
  for (const [id] of who) if (rest-- > 0) out[id]++
  return out
}

export function ledger(g: Group, all: Line[]) {
  const lines = all.filter((l) => l.gid === g.id)
  const zero = () => Object.fromEntries(g.people.map((p) => [p.id, 0])) as Record<string, number>
  const gave = zero(), paid = zero(), share = zero(), sent = zero(), got = zero()
  let account = 0
  for (const l of lines) {
    if (l.kind === "give") {
      gave[l.by] += l.amount
      account += l.amount
    } else if (l.kind === "pay") {
      if (l.by === FUND) account -= l.amount
      else sent[l.by] += l.amount
      if (l.to === FUND) account += l.amount
      else got[l.to!] += l.amount
    } else {
      if (l.by === FUND) account -= l.amount
      else paid[l.by] += l.amount
      if (g.type !== "fest") for (const [id, v] of Object.entries(shares(l.amount, l.split ?? {}))) share[id] += v
    }
  }
  const each = (f: (id: string) => number) => Object.fromEntries(g.people.map((p) => [p.id, f(p.id)])) as Record<string, number>
  const spent = sum(lines.filter((l) => l.kind === "spend").map((l) => l.amount))

  // Festival: what the fund owes each person. Negative means they hold the fund's money.
  const owed = each((id) => paid[id] + sent[id] - got[id])
  const toRepay = sum(Object.values(owed).filter((v) => v > 0))
  const holding = -sum(Object.values(owed).filter((v) => v < 0))

  const balance = each((id) => gave[id] + paid[id] + sent[id] - got[id] - share[id] - (id === (g.holder ?? ME) ? account : 0))
  const pays: { from: string; to: string; amount: number }[] = []
  if (g.type !== "fest") {
    const b = { ...balance }
    const ids = Object.keys(b)
    for (;;) {
      const to = ids.reduce((a, x) => (b[x] > b[a] ? x : a)), from = ids.reduce((a, x) => (b[x] < b[a] ? x : a))
      const amount = Math.min(b[to], -b[from])
      if (amount <= 0) break
      pays.push({ from, to, amount })
      b[to] -= amount
      b[from] += amount
    }
  }
  return { lines, gave, paid, share, spent, account, owed, toRepay, holding, left: account - toRepay + holding, balance, pays, collected: sum(Object.values(gave)) }
}

/** The owner's part of shared spending, as budget entries. Derived each time, never saved. */
export function myEntries(groups: Group[], lines: Line[]): Entry[] {
  const byId = new Map(groups.map((g) => [g.id, g]))
  return lines.flatMap((l) => {
    const g = byId.get(l.gid)
    if (!g) return []
    const amount = g.type === "fest" ? (l.kind === "give" && l.by === ME ? l.amount : 0) : l.kind === "spend" ? (shares(l.amount, l.split ?? {})[ME] ?? 0) : 0
    return amount ? [{ id: `g-${l.id}`, groupId: g.id, date: l.date, kind: "out" as const, amount, cat: g.name, note: l.what, at: l.at }] : []
  })
}

/** Money others will give back to the owner. Negative when the owner owes. */
export const owedToMe = (groups: Group[], lines: Line[]) =>
  sum(groups.map((g) => {
    const k = ledger(g, lines)
    return g.type === "fest" ? k.owed[ME] - (g.holder === ME ? k.account : 0) : k.balance[ME]
  }))

/** The same, as entries of my own, for when a group goes away: what I spent stays spent. */
export const keptEntries = (g: Group, lines: Line[]): Entry[] => myEntries([g], lines).map(({ groupId: _, ...e }) => ({ ...e, id: `kept-${e.id.slice(2)}` }))

/** The limit an expense counts towards: "Pandal advance" belongs to "Pandal". The longest name that fits wins. */
export const limitFor = (g: Group, what: string) =>
  (g.budgets ?? []).filter((b) => what.toLowerCase().includes(b.item.toLowerCase())).sort((a, b) => b.item.length - a.item.length)[0]

/** Someone leaves, or comes back. Monthly bills stop counting them, and stop when they were the one paying. */
export function setLeft(g: Group, id: string, left: boolean): Partial<Group> {
  const people = g.people.map((p) => (p.id === id ? { ...p, left: left || undefined } : p))
  if (!left) return { people }
  const repeats = g.repeats.filter((r) => r.by !== id).map((r) => ({ ...r, split: Object.fromEntries(Object.entries(r.split).filter(([x]) => x !== id)) })).filter((r) => Object.keys(r.split).length)
  return { people, repeats }
}

export const addMonths = (m: string, n: number) => onDay(Number(m.slice(0, 4)), Number(m.slice(5)) + n, 1).slice(0, 7)

export function dueRepeats(g: Group, today: string): { group: Group; lines: Line[] } | null {
  // In a shared flat only managers add them, so that phones do not add the same bill twice.
  if (g.closed || g.shared?.role === "member") return null
  const lines: Line[] = []
  const repeats = g.repeats.map((r) => {
    let next = r.next
    for (;;) {
      const date = onDay(Number(next.slice(0, 4)), Number(next.slice(5)), r.day)
      if (date > today) break
      lines.push({ id: `${r.id}-${next}`, gid: g.id, date, at: Date.parse(date), kind: "spend", amount: r.amount, what: r.what, by: r.by, split: r.split, auto: true })
      next = addMonths(next, 1)
    }
    return { ...r, next }
  })
  return lines.length ? { group: { ...g, repeats }, lines } : null
}
