import type { Data, Entry } from "./types"

export const DEFAULT_CATS = ["Food", "Travel", "Shopping", "Bills", "Fun", "Health", "Other"]

export const toBackup = (d: Data) => JSON.stringify({ app: "galla", version: 1, ...d })

const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const text = (x: unknown, max = 200) => typeof x === "string" && x.length <= max
const id = (x: unknown) => text(x, 100) && x !== ""
const date = (x: unknown) => typeof x === "string" && DATE.test(x)
const money = (x: unknown) => Number.isSafeInteger(x)
const positive = (x: unknown) => money(x) && (x as number) >= 0
const between = (x: unknown, a: number, b: number) => Number.isInteger(x) && (x as number) >= a && (x as number) <= b
const maybe = (x: unknown, f: (x: unknown) => boolean) => x === undefined || f(x)
type Row = Record<string, unknown>
const list = (x: unknown, ok: (r: Row) => boolean) =>
  Array.isArray(x) && x.every((r) => r && typeof r === "object" && id(r.id) && ok(r)) && new Set(x.map((r) => r.id)).size === x.length

/** Reads a backup file. Throws, without side effects, unless every record is sound. */
export function parseBackup(file: string): Data {
  const bad = () => new Error("This is not a complete Galla backup, so nothing was changed.")
  let d
  try {
    d = JSON.parse(file)
  } catch {
    throw bad()
  }
  const s = d?.settings
  const sound =
    d?.app === "galla" && d.version === 1 && s && typeof s === "object" &&
    list(d.entries, (e) => date(e.date) && ["out", "in", "save", "adjust"].includes(e.kind as string) && (e.kind === "adjust" ? money(e.amount) : positive(e.amount)) && text(e.cat) && maybe(e.note, text) && maybe(e.goalId, id) && positive(e.at)) &&
    list(d.bills, (b) => text(b.name) && positive(b.amount) && between(b.day, 1, 31) && date(b.from) && maybe(b.until, date) && (b.every === "month" || (b.every === "year" && between(b.month, 1, 12)))) &&
    list(d.goals, (g) => text(g.name) && positive(g.target) && positive(g.start) && maybe(g.done, (x) => typeof x === "boolean")) &&
    between(s.payday, 1, 31) && positive(s.income) && positive(s.save) && /^#[0-9a-f]{6}$/i.test(s.wall) &&
    Array.isArray(s.cats) && s.cats.every((c: unknown) => text(c, 40)) && typeof s.hide === "boolean" && date(s.cycle) &&
    maybe(s.ask, (x) => typeof x === "boolean") && maybe(s.backupAt, positive) && maybe(s.counted, date) &&
    maybe(s.next, (n) => !!n && date((n as Row).from) && positive((n as Row).income) && positive((n as Row).save))
  if (!sound) throw bad()
  return { entries: d.entries, bills: d.bills, goals: d.goals, settings: s }
}

const KIND = { out: "Spent", in: "Received", save: "Saved", adjust: "Correction" }
export function toCsv(entries: Entry[]) {
  // A leading = + - @ would run as a formula in a spreadsheet.
  const cell = (s: string) => `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`
  const rows = [...entries].sort((a, b) => a.date.localeCompare(b.date)).map((e) => [e.date, KIND[e.kind], cell(e.cat), cell(e.note ?? ""), (e.amount / 100).toFixed(2)].join(","))
  return ["Date,Type,Category,Note,Amount", ...rows].join("\r\n")
}

const OLD_CATS: Record<string, string> = {
  food: "Food", transportation: "Travel", travel: "Travel", housing: "Bills", entertainment: "Fun", shopping: "Shopping",
  healthcare: "Health", education: "Other", personal: "Other", salary: "Salary", investment: "Other", gift: "Gift", other: "Other",
}
const paise = (x: unknown) => (Number.isFinite(Number(x)) && Number(x) > 0 ? Math.round(Number(x) * 100) : 0)

/** Converts records from the app that came before Galla. Unusable rows are skipped. */
export function convertOld(transactions: Row[], goals: Row[]): Pick<Data, "entries" | "goals"> {
  return {
    entries: transactions
      .filter((t) => paise(t.amount) && date(String(t.date).slice(0, 10)))
      .map((t) => ({
        id: `old-${t.id}`, date: String(t.date).slice(0, 10), kind: t.type === "income" ? "in" : "out", amount: paise(t.amount),
        cat: OLD_CATS[String(t.category)] ?? "Other", note: String(t.description ?? "").slice(0, 200) || undefined, at: 0,
      })),
    goals: goals
      .filter((g) => g.name && paise(g.targetAmount))
      .map((g) => ({ id: `old-${g.id}`, name: String(g.name).slice(0, 200), target: paise(g.targetAmount), start: paise(g.currentAmount) })),
  }
}
