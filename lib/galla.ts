import type { Bill, Data, Entry, Settings } from "./types"

const pad = (n: number) => String(n).padStart(2, "0")
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
const utc = (s: string) => Date.parse(`${s}T00:00:00Z`)
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

export const todayStr = (d = new Date()) => ymd(d.getFullYear(), d.getMonth() + 1, d.getDate())
export const addDays = (s: string, n: number) => new Date(utc(s) + n * 864e5).toISOString().slice(0, 10)
export const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 864e5)
export const newId = () => crypto.randomUUID()

/** Date for `day` in a month, where month may run past 1-12. */
export function onDay(y: number, m: number, day: number) {
  const first = new Date(Date.UTC(y, m - 1, 1))
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return ymd(first.getUTCFullYear(), first.getUTCMonth() + 1, Math.min(day, last))
}

export function cycle(today: string, payday: number) {
  const [y, m] = today.split("-").map(Number)
  const back = onDay(y, m, payday) > today ? 1 : 0
  const start = onDay(y, m - back, payday)
  const next = onDay(y, m - back + 1, payday)
  return { start, end: addDays(next, -1), next, days: daysBetween(start, next), left: daysBetween(today, next) }
}

export function dueDates(b: Bill, start: string, end: string) {
  const out: string[] = []
  let [y, m] = start.split("-").map(Number)
  for (let d = ymd(y, m, 1); d <= end; m++, d = onDay(y, m, 1)) {
    const due = onDay(y, m, b.day)
    const month = Number(due.slice(5, 7))
    if (due >= start && due <= end && due >= b.from && (!b.until || due <= b.until) && (b.every === "month" || month === b.month)) out.push(due)
  }
  return out
}

/** Start of the cycle an entry belongs to. A salary up to 7 days early counts for the next one. */
function home(e: Entry, payday: number) {
  const c = cycle(e.date, payday)
  return e.kind === "in" && e.cat === "Salary" && c.left <= 7 && c.start !== e.date ? c.next : c.start
}

/** A yearly bill saved up evenly: from the payment before it, or the day it was added, until it is due. */
export function yearlyShare(b: Bill, payday: number, start: string) {
  const due = dueDates(b, start, addDays(start, 366))[0]
  if (!due || b.from > cycle(start, payday).end) return { each: 0, soFar: 0, due: null }
  const last = dueDates(b, b.from, addDays(start, -1)).pop()
  let n = 0, k = 0
  for (let c = last ? cycle(last, payday).next : cycle(b.from, payday).start; c <= due; c = cycle(c, payday).next) {
    n++
    if (c <= start) k++
  }
  const each = Math.round(b.amount / Math.max(1, n))
  return { each, soFar: each * k, due }
}

function setAside(d: Data, start: string, end: string) {
  const monthly = d.bills.filter((b) => b.every === "month").flatMap((bill) => dueDates(bill, start, end).map((date) => ({ bill, date })))
  const yearly = d.bills.filter((b) => b.every === "year").map((bill) => ({ bill, ...yearlyShare(bill, d.settings.payday, start) }))
  return { monthly, yearly: sum(yearly.map((y) => y.each)), years: yearly }
}

export function summary(d: Data, today: string) {
  const s = d.settings
  const c = cycle(today, s.payday)
  const mine = d.entries.filter((e) => e.date <= today && home(e, s.payday) === c.start)
  const total = (f: (e: Entry) => boolean) => sum(mine.filter(f).map((e) => e.amount))
  const salary = total((e) => e.kind === "in" && e.cat === "Salary")
  const { monthly, yearly, years } = setAside(d, c.start, c.end)
  const bills = sum(monthly.map((x) => x.bill.amount))
  const saved = total((e) => e.kind === "save")
  const savings = Math.max(s.save, saved)
  const spent = total((e) => e.kind === "out")
  const spentToday = total((e) => e.kind === "out" && e.date === today)
  const pool = (salary || (s.counted === c.start ? 0 : s.income)) + total((e) => (e.kind === "in" && e.cat !== "Salary") || e.kind === "adjust") - bills - yearly - savings
  const left = pool - spent
  const perDay = Math.floor((left + spentToday) / c.left)
  const ahead = monthly.filter((x) => x.date > today)
  const soon = years.filter((y) => y.due && y.due > today && y.due <= c.end).map((y) => ({ bill: y.bill, date: y.due! }))
  return {
    cycle: c, left, perDay, safe: perDay - spentToday, spent, spentToday, bills, yearly, savings, saved,
    upcoming: [...ahead, ...soon].sort((a, b) => a.date.localeCompare(b.date)),
    upcomingTotal: sum(ahead.map((x) => x.bill.amount)),
    /** In the bank, but not for this month: yearly bills saved so far, and a salary that came early. */
    kept: sum(years.filter((y) => y.due && y.due > today).map((y) => y.soFar)) + sum(d.entries.filter((e) => e.date <= today && e.kind === "in" && e.cat === "Salary" && home(e, s.payday) === c.next).map((e) => e.amount)),
    salaryIn: salary > 0,
    /** Share of this cycle's spending money still there, 0-1. */
    level: pool > 0 ? Math.max(0, Math.min(1, left / pool)) : 0,
  }
}

export function pace(d: Data, today: string) {
  const outs = d.entries.filter((e) => e.kind === "out" && e.date < today)
  const first = outs.reduce((a, e) => (e.date < a ? e.date : a), today)
  const n = Math.min(30, daysBetween(first, today))
  const days: number[] = Array(n).fill(0)
  for (const e of outs) {
    const ago = daysBetween(e.date, today)
    if (ago <= n) days[n - ago] += e.amount
  }
  return { days, perDay: n ? Math.round(sum(days) / n) : 0, ready: n >= 7 }
}

const HORIZON = 366
export function forecast(left: number, perDay: number, days: number[], today: string) {
  const at = (n: number) => (n > HORIZON ? null : addDays(today, n))
  if (left <= 0) return { zero: today, early: today, late: today }
  if (perDay <= 0) return { zero: null, early: null, late: null }
  const mean = sum(days) / days.length
  const scale = mean > 0 ? perDay / mean : 0
  let z = 7 // fixed seed: the same data always gives the same dates
  const rnd = () => (z = (z * 16807) % 2147483647) / 2147483647
  const runs = Array.from({ length: 400 }, () => {
    let b = left, n = 0
    while (b >= 0 && n <= HORIZON) {
      b -= scale ? scale * days[Math.floor(rnd() * days.length)] : perDay
      n++
    }
    return n
  }).sort((a, b) => a - b)
  return { zero: at(Math.floor(left / perDay) + 1), early: at(runs[40]), late: at(runs[360]) }
}

/** The cycle a new plan applies to: this one if it has just begun or was just paid, else the next. */
export function planCycle(d: Data, today: string) {
  const c = cycle(today, d.settings.payday)
  const early = d.entries.some((e) => e.cat === "Salary" && e.kind === "in" && home(e, d.settings.payday) === c.next)
  const now = !early && (summary(d, today).salaryIn || c.days - c.left < 5)
  return now ? { start: c.start, end: c.end, days: c.days, now } : { start: c.next, end: cycle(c.next, d.settings.payday).end, days: cycle(c.next, d.settings.payday).days, now }
}

export function plan(d: Data, today: string, income: number) {
  const c = planCycle(d, today)
  const { monthly, yearly } = setAside(d, c.start, c.end)
  const bills = sum(monthly.map((x) => x.bill.amount)) + yearly
  const free = Math.max(0, income - bills)
  const p = pace(d, today)
  const round = (x: number) => Math.max(0, Math.floor(x / 1e4) * 1e4)
  const options = (p.ready ? [1, 0.9, 0.75].map((f) => free - p.perDay * f * c.days) : [0.1, 0.2, 0.3].map((f) => free * f)).map(round)
  return { ...c, bills, free, options, pace: p }
}

const adjust = (date: string, amount: number, cat: string): Entry => ({ id: newId(), date, kind: "adjust", amount, cat, at: Date.now() })

/** Called when the app opens. Null when nothing changed. */
export function rollover(d: Data, today: string): { settings: Settings; entry?: Entry } | null {
  const s = d.settings
  const c = cycle(today, s.payday)
  if (c.start <= s.cycle) return null
  const settings: Settings = { ...s, cycle: c.start }
  if (s.next && s.next.from <= c.start) Object.assign(settings, { income: s.next.income, save: s.next.save, next: undefined })
  if (cycle(s.cycle, s.payday).next !== c.start) return { settings: { ...settings, ask: true } }
  const old = summary(d, addDays(c.start, -1))
  // One id for the month, so that two phones or two tabs write the same entry and not two.
  return { settings, entry: { ...adjust(c.start, old.left, LEFT[old.left < 0 ? 1 : 0]), id: `carry-${c.start}`, then: { from: s.cycle, payday: s.payday, income: s.counted === s.cycle ? 0 : s.income, save: s.save, aside: old.bills + old.yearly } } }
}
const LEFT = ["Left from last month", "Overspent last month"]

/** Works out again what each month left over, so a forgotten, changed or deleted entry from before still counts. */
export function carried(entries: Entry[]): Entry[] {
  const out = new Map(entries.map((e) => [e.id, e]))
  for (const e of entries.filter((x) => x.then).sort((a, b) => a.date.localeCompare(b.date))) {
    const { from, payday, income, save, aside } = e.then!
    const mine = [...out.values()].filter((x) => x.id !== e.id && x.date < e.date && home(x, payday) === from)
    const total = (f: (x: Entry) => boolean) => sum(mine.filter(f).map((x) => x.amount))
    const amount = (total((x) => x.kind === "in" && x.cat === "Salary") || income) + total((x) => (x.kind === "in" && x.cat !== "Salary") || x.kind === "adjust") - total((x) => x.kind === "out") - Math.max(save, total((x) => x.kind === "save")) - aside
    out.set(e.id, { ...e, amount, cat: LEFT[amount < 0 ? 1 : 0] })
  }
  return [...out.values()]
}

/** The last day this month a monthly bill was already counted as paid, if any. */
export const paidOn = (b: Bill, payday: number, today: string) => (b.every === "month" ? dueDates(b, cycle(today, payday).start, today).pop() : undefined)

/** Changes that make Galla agree with the money the user really has, excluding savings. */
export function catchUp(d: Data, today: string, actual: number): { entries: Entry[]; settings: Partial<Settings> } {
  let s = summary(d, today)
  let diff = actual - s.left - s.upcomingTotal - s.kept
  // Far less than expected with no salary entered means it has not come yet, not that it was spent.
  const unpaid = !s.salaryIn && d.settings.counted !== s.cycle.start && (d.settings.ask || (diff < 0 && -diff >= d.settings.income / 2))
  const settings: Partial<Settings> = { ask: false, ...(unpaid && { counted: s.cycle.start }) }
  if (unpaid) {
    s = summary({ ...d, settings: { ...d.settings, ...settings } }, today)
    diff = actual - s.left - s.upcomingTotal - s.kept
  }
  if (!diff) return { entries: [], settings }
  if (diff > 0 || d.settings.ask || unpaid) return { entries: [adjust(today, diff, "Correction")], settings }
  const last = d.entries.reduce((a, e) => (e.kind === "out" && e.date > a && e.date <= today ? e.date : a), "")
  let from = addDays(last || today, last ? 1 : 0)
  if (from < s.cycle.start) from = s.cycle.start
  const n = Math.max(1, daysBetween(from, today))
  if (from > today) from = today
  const each = Math.floor(-diff / n)
  const entries = Array.from({ length: n }, (_, i) => ({
    id: newId(), date: addDays(from, i), kind: "out" as const, amount: i ? each : -diff - each * (n - 1), cat: "Not recorded", at: Date.now(),
  }))
  return { entries, settings }
}

/** A correction that keeps "left" the same after a settings change such as a new payday. */
export function keepLeft(before: Data, after: Data, today: string): Entry | null {
  const diff = summary(before, today).left - summary(after, today).left
  return diff ? adjust(today, diff, "Correction") : null
}

export function inr(paise: number) {
  const v = Math.abs(paise) / 100
  return (paise < 0 ? "−" : "") + "₹" + v.toLocaleString("en-IN", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })
}
/** Whole rupees, for big numbers and estimates. */
export const inr0 = (paise: number) => inr(Math.trunc(paise / 100) * 100)

/** Keeps what someone types a number: digits, commas, and one point with two places. */
export const typed = (text: string) => {
  const [a, ...b] = text.replace(/[^\d.,]/g, "").split(".")
  return (b.length ? `${a}.${b.join("").replace(/,/g, "").slice(0, 2)}` : a).slice(0, 12)
}
export function toPaise(text: string) {
  const v = Number(text.replace(/[,\s₹]/g, ""))
  return Number.isFinite(v) && v > 0 ? Math.round(v * 100) : 0
}

/** The example month on the first screen: the same money spent blindly, then a day's share at a time. */
export const STORY = { money: 21000_00, days: 30, daily: 700_00, careless: 1000_00, gone: 22 }
/** What the story shows at a scroll position from 0 to 1. */
export function storyAt(p: number) {
  if (p < 0.08) return { act: 0, day: 1, left: STORY.money, level: 1 }
  const act = p < 0.56 ? 1 : 2
  const k = act === 1 ? (p - 0.12) / 0.34 : (p - 0.62) / 0.3
  const last = act === 1 ? STORY.gone : STORY.days
  const day = 1 + Math.round(Math.max(0, Math.min(1, k)) * (last - 1))
  const left = Math.max(0, STORY.money - (day - 1) * (act === 1 ? STORY.careless : STORY.daily))
  return { act, day, left, level: left / STORY.money }
}
