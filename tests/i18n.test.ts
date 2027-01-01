import { readdirSync, readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { DEFAULT_CATS } from "../lib/backup"
import { hi } from "../lib/hi"
import { WALLS } from "../lib/wall"

const files = [...readdirSync("components").map((f) => `components/${f}`), "lib/picture.ts"]
const source = files.map((f) => readFileSync(f, "utf8")).join("\n")
// Every t("...") plus phrases that reach t() through a list or a stored value.
const marked = [...source.matchAll(/\bt\(("(?:[^"\\]|\\.)*")()/g), ...source.matchAll(/\bt\([^()\n]*?\? ("(?:[^"\\]|\\.)*") : ("(?:[^"\\]|\\.)*")\)/g)].flatMap((m) => [m[1], m[2]]).filter(Boolean).map((s) => JSON.parse(s) as string)
const listed = [
  ...DEFAULT_CATS, ...WALLS.map(([n]) => n), "Your own colour", "Salary", "Freelance", "Gift", "Refund", "Starting amount", "Correction", "Not recorded", "Left from last month", "Overspent last month",
  "Home", "Activity", "Goals", "You", "Trip", "Flat", "Festival", "A few days together, then settle", "Rent and bills, month after month", "Everyone gives to a fund, the fund pays", "Spent", "Gave", "Repaid", "Into pot", "Into the pot", "Paid back",
  "Same as now", "A bit tighter", "Strict", "Save a little", "Save a fifth", "Save more", "Save", "Spend", "Bills", "This is not a complete Galla backup, so nothing was changed.",
  "Tap the Share button, the square with an arrow pointing up", "Scroll down and tap Add to Home Screen", "Tap Add, then open Galla from its new icon", "Open the browser menu, the three dots", "Tap Install app or Add to Home screen", "Open Galla from its new icon",
]
// Messages the server and the sync send, and the lines of the privacy page.
const server = ["auth", "groups", "sync", "api", "push"].map((f) => readFileSync(`server/${f}.ts`, "utf8")).join("\n") + readFileSync("lib/sync.ts", "utf8") + readFileSync("lib/remind.ts", "utf8")
const sent = [...server.matchAll(/(?:Refused\(\d+, |say\([\w.]+, |Problem\(\d+, |why: |no\(|\?\? |error: )("(?:[^"\\]|\\.)*")/g)].map((m) => JSON.parse(m[1]) as string).filter((x) => / /.test(x))
const points = [...readFileSync("components/online.tsx", "utf8").matchAll(/^    ("(?:[^"\\]|\\.)*"),$/gm)].map((m) => JSON.parse(m[1]) as string)
const all = [...new Set([...marked, ...listed, ...sent, ...points])]

it("has Hindi for every phrase", () => {
  expect([marked.length > 300, sent.length > 25, points.length]).toEqual([true, true, 8])
  expect(all.filter((k) => !hi[k])).toEqual([])
})
it("keeps every number and name in the Hindi", () => {
  const holes = (s: string) => [...new Set(s.match(/\{\d\}/g) ?? [])].sort().join()
  const plural = new Set(["Zero date in {0} day{1}", "You and {0} other{1}"]) // {1} is only the English "s"
  expect(Object.entries(hi).filter(([k, v]) => !plural.has(k) && holes(k) !== holes(v)).map(([k]) => k)).toEqual([])
})
it("has no leftovers", () => expect(Object.keys(hi).filter((k) => !all.includes(k))).toEqual([]))
