import { describe, expect, it } from "vitest"
import { dueRepeats, ledger, myEntries, owedToMe, setLeft, shares } from "../lib/groups"
import { FUND, ME, type Group, type Line } from "../lib/types"

const R = 100
let n = 0
const people = (...names: string[]) => [{ id: ME, name: "You" }, ...names.map((x) => ({ id: x, name: x }))]
const group = (o: Partial<Group>): Group => ({ id: "g", name: "Goa", type: "trip", people: people("ram", "anu", "sam"), repeats: [], at: 1, ...o })
const line = (kind: Line["kind"], rupees: number, by: string, o: Partial<Line> = {}): Line => ({ id: `l${n++}`, gid: "g", date: "2027-01-10", at: n, kind, amount: rupees * R, what: "x", by, ...o })
const all = (g: Group) => Object.fromEntries(g.people.map((p) => [p.id, 1]))
const rupees = (x: Record<string, number>) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v / R]))

describe("shares", () => {
  it("always adds up to the amount", () => {
    const s = shares(1000_00, { a: 1, b: 1, c: 1 })
    expect(s).toEqual({ a: 33334, b: 33333, c: 33333 })
    expect(Object.values(shares(1, { a: 1, b: 1 })).reduce((x, y) => x + y)).toBe(1)
  })
  it("keeps exact amounts exact", () => expect(shares(15000_00, { a: 9000_00, b: 6000_00 })).toEqual({ a: 9000_00, b: 6000_00 }))
  it("handles nobody", () => expect(shares(100, {})).toEqual({}))
})

describe("flat", () => {
  const g = group({ type: "flat", people: people("ram", "anu") })
  const lines = [line("spend", 15000, ME, { split: all(g) }), line("spend", 1200, "ram", { split: all(g) }), line("spend", 1800, "anu", { split: all(g) })]
  it("says who gets and who owes", () => {
    const k = ledger(g, lines)
    expect(rupees(k.balance)).toEqual({ me: 9000, ram: -4800, anu: -4200 })
    expect(k.pays.map((p) => [p.from, p.to, p.amount / R])).toEqual([["ram", ME, 4800], ["anu", ME, 4200]])
  })
  it("takes part payments", () => {
    expect(rupees(ledger(g, [...lines, line("pay", 3000, "ram", { to: ME })]).balance)).toEqual({ me: 6000, ram: -1800, anu: -4200 })
  })
})

describe("trip with a pot", () => {
  const g = group({ holder: "ram" })
  const s = all(g)
  const lines = [
    ...g.people.map((p) => line("give", 2000, p.id)),
    line("spend", 6400, ME, { split: s }), line("spend", 3000, "ram", { split: s }), line("spend", 2400, FUND, { split: s }),
    line("spend", 900, "anu", { split: s }), line("spend", 1200, FUND, { split: s }),
  ]
  it("counts the pot and who holds it", () => {
    const k = ledger(g, lines)
    expect(k.account).toBe(4400 * R)
    expect(rupees(k.balance)).toEqual({ me: 4925, ram: -2875, anu: -575, sam: -1475 })
  })
  it("adds to zero whatever happens", () => {
    const k = ledger(g, [...lines, line("spend", 100.01, "sam", { split: { ram: 1, anu: 1, sam: 1 } }), line("pay", 500, FUND, { to: "anu" }), line("pay", 50, "sam", { to: "ram" })])
    expect(Object.values(k.balance).reduce((a, b) => a + b)).toBe(0)
  })
})

describe("festival", () => {
  const g = group({ type: "fest", people: people("mama", "mummy"), holder: "mama", monthly: 500 * R })
  const start = [line("give", 90000, "mama", { month: "2027-01" })]
  const numbers = (l: Line[]) => { const k = ledger(g, l); return [k.account / R, k.toRepay / R, k.left / R] }
  it("matches the agreed example", () => {
    const bananas = line("spend", 600, ME), food = line("spend", 4500, "mummy")
    expect(numbers(start)).toEqual([90000, 0, 90000])
    expect(numbers([...start, bananas])).toEqual([90000, 600, 89400])
    expect(numbers([...start, bananas, food])).toEqual([90000, 5100, 84900])
    expect(numbers([...start, bananas, food, line("pay", 4500, FUND, { to: "mummy" })])).toEqual([85500, 600, 84900])
  })
  it("knows money handed out in advance is still the fund's", () => {
    const k = ledger(g, [...start, line("pay", 5000, FUND, { to: "mummy" }), line("spend", 2000, "mummy")])
    expect(k.owed.mummy).toBe(-3000 * R)
    expect([k.account, k.toRepay, k.holding, k.left].map((x) => x / R)).toEqual([85000, 0, 3000, 88000])
  })
  it("has no shares to settle", () => expect(ledger(g, [...start, line("spend", 600, ME)]).pays).toEqual([]))
})

describe("my own budget", () => {
  it("counts only my share of split spending, and not pot money or repayments", () => {
    const g = group({ type: "flat", people: people("ram", "anu") })
    const l = [line("spend", 15000, ME, { split: all(g), what: "Rent" }), line("spend", 300, "ram", { split: { ram: 1 } }), line("give", 50, ME), line("pay", 10, "ram", { to: ME })]
    expect(myEntries([g], l).map((e) => [e.cat, e.note, e.amount / R, e.kind])).toEqual([["Goa", "Rent", 5000, "out"]])
    expect(owedToMe([g], l)).toBe((15000 - 5000 - 10) * R) // the pot is with me already
    expect(owedToMe([{ ...g, holder: "ram" }], l)).toBe((15000 - 5000 + 50 - 10) * R)
  })
  it("counts festival contributions, and not what I will be repaid", () => {
    const g = group({ type: "fest" })
    const l = [line("give", 500, ME), line("spend", 600, ME), line("give", 500, "ram")]
    expect(myEntries([g], l).map((e) => e.amount / R)).toEqual([500])
    expect(owedToMe([g], l)).toBe(600 * R)
  })
})

describe("repeating bills", () => {
  const g = group({ type: "flat", repeats: [{ id: "r", what: "Rent", amount: 100, by: ME, split: { me: 1 }, day: 31, next: "2027-01" }] })
  it("adds nothing before the day", () => expect(dueRepeats(g, "2027-01-30")).toBe(null))
  it("catches up on missed months, using the last day of short ones", () => {
    const r = dueRepeats(g, "2027-03-05")!
    expect(r.lines.map((l) => [l.id, l.date])).toEqual([["r-2027-01", "2027-01-31"], ["r-2027-02", "2027-02-28"]])
    expect(r.group.repeats[0].next).toBe("2027-03")
    expect(dueRepeats(r.group, "2027-03-05")).toBe(null)
  })
  it("stops in a closed group", () => expect(dueRepeats({ ...g, closed: true }, "2027-03-05")).toBe(null))
})
it("stops charging someone who has left, and stops a bill they were paying", () => {
  const r = (id: string, by: string) => ({ id, what: id, amount: 300, by, split: { me: 1, ram: 1, anu: 1 }, day: 1, next: "2027-02" })
  const g = group({ type: "flat", repeats: [r("rent", ME), r("wifi", "anu")] })
  const after = { ...g, ...setLeft(g, "anu", true) }
  expect(after.repeats.map((x) => [x.id, x.split])).toEqual([["rent", { me: 1, ram: 1 }]])
  expect(after.people.find((p) => p.id === "anu")!.left).toBe(true)
  expect({ ...after, ...setLeft(after, "anu", false) }.people.find((p) => p.id === "anu")!.left).toBeUndefined()
})
