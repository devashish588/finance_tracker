import { locale, t } from "./i18n"
import { addMonths, ledger } from "./groups"
import { inr } from "./galla"
import { FUND, type Group, type Line } from "./types"

export type Sheet = { title: string; label: string; big: string; sections: { title: string; rows: [string, string, string?][] }[] }

export const monthName = (m: string, long = false) => new Date(`${m}-01T00:00:00`).toLocaleDateString(locale(), { month: long ? "long" : "short", ...(long && { year: "numeric" }) })

export const monthsOf = (g: Group) => {
  const out: string[] = []
  for (let m = g.from!; m <= g.to! && out.length < 36; m = addMonths(m, 1)) out.push(m)
  return out
}
/** Contributions still missing up to `month`: person, and how much. */
export function pending(g: Group, lines: Line[], month: string) {
  const due = monthsOf(g).filter((m) => m <= month).length * (g.monthly ?? 0)
  const k = ledger(g, lines)
  return g.people.filter((p) => !p.left && k.gave[p.id] < due).map((p) => ({ ...p, amount: due - k.gave[p.id] }))
}

/** What the shared summary says. `month` limits a flat to one page. Names the owner instead of "You". */
export function sheetFor(g: Group, lines: Line[], today: string, owner: string, month?: string): Sheet {
  const k = ledger(g, lines)
  const name = (id: string) => (id === FUND ? t(g.type === "fest" ? "Fund" : "Pot") : id === "me" ? owner : g.people.find((p) => p.id === id)!.name)
  const spends = k.lines.filter((l) => l.kind === "spend" && (!month || l.date.startsWith(month))).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at)
  const total = spends.reduce((a, l) => a + l.amount, 0)
  const spending = { title: t("Spending, {0}", [inr(total)]), rows: spends.slice(-40).map((l) => [l.what, inr(l.amount), t("{0} paid", [name(l.by)])] as [string, string, string]) }
  if (spends.length > 40) spending.rows.unshift([t("{0} earlier entries", [spends.length - 40]), inr(spends.slice(0, -40).reduce((a, l) => a + l.amount, 0)), ""])
  if (g.type === "fest") {
    const late = pending(g, lines, today.slice(0, 7))
    return {
      title: g.name, label: t("Really left in the fund"), big: inr(k.left),
      sections: [
        { title: t("Fund"), rows: [[t("Collected"), inr(k.collected)], [t("Spent"), inr(k.spent)], [t("In the account"), inr(k.account)], [t("Still to repay"), inr(k.toRepay)], ...(k.holding ? ([[t("With family, in advance"), inr(k.holding)]] as [string, string][]) : [])] },
        ...(k.toRepay ? [{ title: t("To be repaid"), rows: g.people.filter((p) => k.owed[p.id] > 0).map((p) => [name(p.id), inr(k.owed[p.id])] as [string, string]) }] : []),
        { title: t("Given so far"), rows: g.people.filter((p) => k.gave[p.id] || !p.left).map((p) => [name(p.id), inr(k.gave[p.id]), late.find((x) => x.id === p.id) ? t("{0} pending", [inr(late.find((x) => x.id === p.id)!.amount)]) : ""] as [string, string, string]) },
        ...(spends.length ? [spending] : []),
      ],
    }
  }
  return {
    title: month ? `${g.name}, ${monthName(month, true)}` : g.name, label: t("Spent together"), big: inr(total),
    sections: [
      { title: t("To settle"), rows: k.pays.length ? k.pays.map((p) => [t("{0} pays {1}", [name(p.from), name(p.to)]), inr(p.amount)] as [string, string]) : [[t("All settled"), ""]] },
      ...(spends.length ? [spending] : []),
      ...(g.holder ? [{ title: t("Pot"), rows: [[t("Left, with {0}", [name(g.holder)]), inr(k.account)] as [string, string]] }] : []),
    ],
  }
}

/** Draws the summary as a PNG, in the app's own colours. */
export async function drawSheet(s: Sheet): Promise<Blob> {
  await document.fonts.ready
  const probe = document.createElement("i")
  document.body.append(probe)
  const color = (v: string) => {
    probe.style.color = `var(${v})`
    return getComputedStyle(probe).color
  }
  const [wall, wi, bg, ink, soft, line] = ["--wall", "--wi", "--bg", "--ink", "--soft", "--line"].map(color)
  probe.remove()
  const W = 1080, P = 64, ROW = 62
  const rows = s.sections.reduce((a, x) => a + 96 + x.rows.reduce((b, r) => b + ROW + (r[2] ? 34 : 0), 0), 0)
  const c = document.createElement("canvas")
  c.width = W
  c.height = 380 + rows + 110
  const x = c.getContext("2d", { willReadFrequently: true })! // drawn without the GPU, which makes saving much faster
  const font = (px: number, w = 400) => (x.font = `${w} ${px}px "Anek Latin Variable", "Anek Devanagari Variable", system-ui, sans-serif`)
  const fit = (t: string, max: number) => {
    if (x.measureText(t).width <= max) return t
    while (t && x.measureText(`${t}…`).width > max) t = t.slice(0, -1)
    return `${t}…`
  }
  x.fillStyle = bg
  x.fillRect(0, 0, W, c.height)
  x.fillStyle = wall
  x.fillRect(0, 0, W, 340)
  x.fillStyle = wi
  font(54, 700)
  x.fillText(fit(s.title, W - 2 * P), P, 100)
  font(34)
  x.fillText(s.label, P, 166)
  font(120, 750)
  x.fillText(s.big, P, 286)
  let y = 380
  for (const part of s.sections) {
    x.fillStyle = ink
    font(38, 700)
    x.fillText(part.title, P, y + 44)
    y += 72
    for (const [a, b, small] of part.rows) {
      x.fillStyle = ink
      font(34, 650)
      const w = x.measureText(b).width
      x.fillText(b, W - P - w, y + 42)
      font(34)
      x.fillText(fit(a, W - 2 * P - w - 30), P, y + 42)
      if (small) {
        x.fillStyle = soft
        font(27)
        x.fillText(fit(small, W - 2 * P), P, y + 76)
        y += 34
      }
      y += ROW
      x.fillStyle = line
      x.fillRect(P, y - 2, W - 2 * P, 2)
    }
    y += 24
  }
  x.fillStyle = soft
  font(27)
  x.fillText(t("Made with Galla"), P, c.height - 46)
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/png"))
}
