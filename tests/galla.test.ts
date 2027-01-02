import { describe, expect, it } from "vitest"
import { addDays, carried, catchUp, cycle, dueDates, forecast, inr, pace, plan, rollover, summary, toPaise, typed } from "../lib/galla"
import type { Bill, Data, Entry } from "../lib/types"

const R = 100
let n = 0
const e = (date: string, kind: Entry["kind"], rupees: number, cat = "Food"): Entry => ({ id: `e${n++}`, date, kind, amount: rupees * R, cat, at: n })
const bill = (o: Partial<Bill>): Bill => ({ id: `b${n++}`, name: "Bill", amount: 1000 * R, every: "month", day: 5, from: "2026-01-01", ...o })
const data = (o: Omit<Partial<Data>, "settings"> & { settings?: Partial<Data["settings"]> } = {}): Data => ({
  entries: o.entries ?? [], bills: o.bills ?? [], goals: o.goals ?? [], groups: [], lines: [],
  settings: { payday: 1, income: 31000 * R, save: 0, wall: "#f7b500", cats: [], hide: false, cycle: "2027-01-01", ...o.settings },
})

describe("cycle", () => {
  it("runs payday to the day before the next", () => {
    expect(cycle("2027-01-16", 1)).toEqual({ start: "2027-01-01", end: "2027-01-31", next: "2027-02-01", days: 31, left: 16 })
    expect(cycle("2027-01-16", 28)).toMatchObject({ start: "2026-12-28", end: "2027-01-27", left: 12 })
  })
  it("uses the last day of short months for payday 31", () => {
    expect(cycle("2027-02-28", 31)).toMatchObject({ start: "2027-02-28", end: "2027-03-30" })
    expect(cycle("2027-02-27", 31)).toMatchObject({ start: "2027-01-31", end: "2027-02-27", left: 1 })
  })
})

describe("summary", () => {
  it("gives an even share of what is left, less today's spending", () => {
    const s = summary(data({ entries: [e("2027-01-02", "out", 15000), e("2027-01-16", "out", 400)] }), "2027-01-16")
    expect(s.left).toBe(15600 * R)
    expect(s.perDay).toBe(1000 * R)
    expect(s.safe).toBe(600 * R)
  })
  it("goes negative after overspending", () => {
    expect(summary(data({ entries: [e("2027-01-31", "out", 31500)] }), "2027-01-31").safe).toBe(-500 * R)
  })
  it("sets aside bills, a twelfth of yearly bills, and savings", () => {
    const d = data({ bills: [bill({}), bill({ every: "year", month: 8, amount: 12000 * R })], settings: { save: 5000 * R } })
    expect(summary(d, "2027-01-10").left).toBe((31000 - 1000 - 1000 - 5000) * R)
  })
  it("counts money put in goals inside the savings target, and only the excess on top", () => {
    const d = (x: number) => data({ entries: [e("2027-01-03", "save", x)], settings: { save: 5000 * R } })
    expect(summary(d(2000), "2027-01-10").left).toBe(26000 * R)
    expect(summary(d(7000), "2027-01-10").left).toBe(24000 * R)
  })
  it("replaces the usual salary with the real one, and adds other money in", () => {
    const d = data({ entries: [e("2027-01-02", "in", 40000, "Salary"), e("2027-01-05", "in", 500, "Gift")] })
    expect(summary(d, "2027-01-10").left).toBe(40500 * R)
  })
  it("supports irregular income", () => {
    const d = data({ entries: [e("2027-01-09", "in", 9000, "Freelance")], settings: { income: 0 } })
    expect(summary(d, "2027-01-08").left).toBe(0)
    expect(summary(d, "2027-01-10").left).toBe(9000 * R)
  })
  it("counts a salary that lands a few days early in the next cycle", () => {
    const d = data({ entries: [e("2027-01-28", "in", 50000, "Salary")] })
    expect(summary(d, "2027-01-29").left).toBe(31000 * R)
    expect(summary(d, "2027-02-01").left).toBe(50000 * R)
  })
  it("skips bills that were due before they were added, and finished loans", () => {
    expect(summary(data({ bills: [bill({ from: "2027-01-10" })] }), "2027-01-10").bills).toBe(0)
    expect(summary(data({ bills: [bill({ until: "2026-12-31" })] }), "2027-01-10").bills).toBe(0)
  })
  it("knows which bills are still to come", () => {
    const s = summary(data({ bills: [bill({}), bill({ day: 20, name: "Rent" })] }), "2027-01-10")
    expect(s.upcoming.map((u) => [u.bill.name, u.date])).toEqual([["Rent", "2027-01-20"]])
  })
})

it("dueDates handles the 31st across a cycle that spans months", () => {
  expect(dueDates(bill({ day: 31 }), "2027-02-10", "2027-04-09")).toEqual(["2027-02-28", "2027-03-31"])
})

describe("pace and forecast", () => {
  const days = (k: number, rupees = 700) => Array.from({ length: k }, (_, i) => e(addDays("2027-01-16", -i - 1), "out", rupees))
  it("needs seven days", () => {
    expect(pace(data({ entries: days(6) }), "2027-01-16").ready).toBe(false)
    expect(pace(data({ entries: days(7) }), "2027-01-16")).toMatchObject({ ready: true, perDay: 700 * R })
  })
  it("counts days with no spending, and ignores today", () => {
    const p = pace(data({ entries: [e("2027-01-06", "out", 1000), e("2027-01-16", "out", 9999)] }), "2027-01-16")
    expect(p.perDay).toBe(100 * R)
  })
  it("finds the zero date and a range around it", () => {
    const f = forecast(9670 * R, 684 * R, [200, 684, 1168].map((x) => x * R), "2027-01-16")
    expect(f.zero).toBe("2027-01-31")
    expect(f.early! <= f.zero! && f.zero! <= f.late!).toBe(true)
  })
  it("does not call it zero when the money lasts exactly to payday", () => {
    expect(forecast(15000, 1000, [1000], "2027-01-16")).toEqual({ zero: "2027-02-01", early: "2027-02-01", late: "2027-02-01" })
  })
  it("copes with no money and no spending", () => {
    expect(forecast(0, 500, [500], "2027-01-16").zero).toBe("2027-01-16")
    expect(forecast(1000, 0, [0], "2027-01-16").zero).toBe(null)
  })
})

describe("plan", () => {
  it("suggests savings from real habits", () => {
    const entries = Array.from({ length: 10 }, (_, i) => e(addDays("2027-01-16", -i - 1), "out", 600))
    const p = plan(data({ entries, bills: [bill({ amount: 10000 * R })] }), "2027-01-16", 50000 * R)
    expect(p.free).toBe(40000 * R)
    expect(p).toMatchObject({ start: "2027-02-01", days: 28, now: false })
    expect(p.options).toEqual([23200 * R, 24800 * R, 27400 * R])
  })
  it("never suggests negative savings", () => {
    expect(plan(data({ bills: [bill({ amount: 90000 * R })] }), "2027-01-16", 50000 * R)).toMatchObject({ free: 0, options: [0, 0, 0] })
  })
})

describe("rollover", () => {
  it("does nothing within a cycle", () => expect(rollover(data(), "2027-01-20")).toBe(null))
  it("carries over what was left, even below zero", () => {
    const r = rollover(data({ entries: [e("2027-01-09", "out", 32000)] }), "2027-02-01")!
    expect(r.entry).toMatchObject({ kind: "adjust", amount: -1000 * R, date: "2027-02-01" })
    expect(r.settings.cycle).toBe("2027-02-01")
  })
  it("starts a waiting plan", () => {
    const r = rollover(data({ settings: { next: { from: "2027-02-01", income: 5, save: 2 } } }), "2027-02-03")!
    expect(r.settings).toMatchObject({ income: 5, save: 2, next: undefined })
  })
  it("asks instead of guessing after months away", () => {
    const r = rollover(data(), "2027-04-10")!
    expect(r.entry).toBeUndefined()
    expect(r.settings.ask).toBe(true)
  })
  it("ignores a clock that went backwards", () => expect(rollover(data(), "2026-12-20")).toBe(null))
})

describe("catchUp", () => {
  const check = (d: Data, actual: number) => {
    const fix = catchUp(d, "2027-01-16", actual)
    const after = { ...d, entries: [...d.entries, ...fix.entries], settings: { ...d.settings, ...fix.settings } }
    const s = summary(after, "2027-01-16")
    expect(s.left + s.upcomingTotal).toBe(actual)
    const paid = summary({ ...after, entries: [...after.entries, e("2027-01-16", "in", 20000, "Salary")] }, "2027-01-16")
    return { add: fix.entries, gain: paid.left - s.left }
  }
  it("spreads missing money over the days since the last entry", () => {
    const { add } = check(data({ entries: [e("2027-01-12", "out", 1000)], bills: [bill({ day: 20 })] }), 29000 * R + 1)
    expect(add.map((x) => x.date)).toEqual(["2027-01-13", "2027-01-14", "2027-01-15"])
    expect(add.every((x) => x.kind === "out")).toBe(true)
  })
  it("adds extra money as a correction", () => expect(check(data(), 40000 * R).add[0].kind).toBe("adjust"))
  it("returns nothing when it already matches", () => expect(catchUp(data(), "2027-01-16", 31000 * R).entries).toEqual([]))
  it("treats a long gap as a correction, not spending", () => {
    expect(check(data({ settings: { ask: true } }), 500 * R).add[0].kind).toBe("adjust")
  })
  it("adds a salary that arrives after the count, on first use or when it is late", () => {
    expect(check(data({ settings: { ask: true } }), 12000 * R).gain).toBe(20000 * R)
    expect(check(data(), 500 * R)).toMatchObject({ gain: 20000 * R, add: [{ kind: "adjust" }] })
  })
})

it("formats and reads rupees exactly", () => {
  expect(inr(123456700)).toBe("₹12,34,567")
  expect(inr(-1050)).toBe("−₹10.50")
  expect(toPaise("0.1") + toPaise("0.2")).toBe(30)
  expect(toPaise("1,234.5")).toBe(123450)
  expect(toPaise("abc")).toBe(0)
})

describe("a new month", () => {
  const feb = "2027-02-01"
  const turn = (d: Data, today = feb) => {
    const r = rollover(d, today)!
    return { ...d, entries: [...d.entries, r.entry!], settings: { ...d.settings, ...r.settings } }
  }
  const left = (d: Data, today = feb) => summary({ ...d, entries: carried(d.entries) }, today).left / R
  const jan = () => data({ entries: [e("2027-01-09", "out", 21000)] })
  it("writes the same entry from two phones, even when one had not heard of a late expense", () => {
    const d = jan(), late = e("2027-01-30", "out", 1000)
    const one = turn(d), two = turn({ ...d, entries: [...d.entries, late] })
    const ids = [one, two].map((x) => x.entries.at(-1)!)
    expect(ids[0].id).toBe(ids[1].id)
    for (const carry of ids) expect(left({ ...one, entries: [...d.entries, late, carry] })).toBe(31000 + 9000)
  })
  it("follows entries from last month that are added, changed or deleted later, through several months", () => {
    let d = turn(jan())
    expect(left(d)).toBe(41000)
    d = { ...d, entries: [...d.entries, e("2027-01-31", "out", 5000)] }
    expect(left(d)).toBe(36000)
    d = turn({ ...d, entries: carried(d.entries) }, "2027-03-01")
    expect(left(d, "2027-03-01")).toBe(67000)
    d = { ...d, entries: d.entries.filter((x) => x.amount !== 21000 * R) }
    expect(left(d, "2027-03-01")).toBe(88000)
  })
  it("takes a salary entered late for last month instead of the usual one, not on top", () => {
    const d = turn(jan())
    expect(left({ ...d, entries: [...d.entries, e("2027-01-05", "in", 33000, "Salary")] })).toBe(43000)
  })
  it("is not changed by a later plan, or by a bill that is stopped", () => {
    const rent = bill({ amount: 9000 * R })
    const d = turn({ ...jan(), bills: [rent] })
    expect(left(d)).toBe(31000 - 9000 + 1000)
    expect(left({ ...d, bills: [], settings: { ...d.settings, income: 50000 * R, save: 1000 * R } })).toBe(50000 - 1000 + 1000)
  })
})
describe("counting what is really there", () => {
  const diff = (d: Data, today: string, have: number) => catchUp(d, today, have * R).entries.map((x) => x.amount / R)
  it("knows a salary that came early for next month", () => {
    const d = data({ entries: [e("2027-01-05", "out", 30000), e("2027-01-30", "in", 42000, "Salary")] })
    expect(diff(d, "2027-01-30", 43000)).toEqual([])
  })
  it("leaves money saved for a yearly bill alone", () => {
    const d = data({ bills: [bill({ every: "year", month: 12, day: 20, amount: 12000 * R, from: "2027-01-10" })] })
    expect(diff(d, "2027-01-16", 31000)).toEqual([])
    expect(summary(d, "2027-01-16").left).toBe(30000 * R)
    expect(summary(d, "2027-05-16").kept).toBe(5000 * R)
  })
})
it("saves up a yearly bill in the months there are", () => {
  const d = data({ bills: [bill({ every: "year", month: 3, day: 10, amount: 12000 * R, from: "2027-01-10" })] })
  expect(["2027-01-16", "2027-02-16", "2027-03-05", "2027-04-05"].map((x) => summary(d, x).yearly / R)).toEqual([4000, 4000, 4000, 1000])
  expect(summary(d, "2027-03-05").upcoming.map((x) => x.date)).toEqual(["2027-03-10"])
  expect([summary(d, "2027-03-05").kept, summary(d, "2027-03-11").kept].map((x) => x / R)).toEqual([12000, 0])
})
it("keeps typed amounts to one number", () => {
  expect(["1.5.2", "1,250", "₹12.345", "abc", "."].map(typed)).toEqual(["1.52", "1,250", "12.34", "", "."])
})

it("starts from everything someone has: last month's rest and the new salary together", () => {
  const begin = (today: string, have: number, early: boolean) => {
    const d = data({ entries: early ? [e(today, "in", Math.min(42000, have), "Salary")] : [], settings: { income: 42000 * R, ask: true, cycle: cycle(today, 1).start } })
    const fix = catchUp(d, today, have * R)
    return { ...d, entries: [...d.entries, ...fix.entries], settings: { ...d.settings, ...fix.settings } }
  }
  // 5 January: 3,000 left over and 42,000 salary are in the bank. The salary is not added again.
  expect(summary(begin("2027-01-05", 45000, false), "2027-01-05").left).toBe(45000 * R)
  // 30 January: the salary for February has come. Only 3,000 is for the last two days, and February gets 42,000 plus the rest, once.
  const d = begin("2027-01-30", 45000, true)
  expect(summary(d, "2027-01-30").left).toBe(3000 * R)
  const r = rollover(d, "2027-02-01")!
  expect(summary({ ...d, entries: carried([...d.entries, r.entry!]), settings: { ...d.settings, ...r.settings } }, "2027-02-01").left).toBe(45000 * R)
})
