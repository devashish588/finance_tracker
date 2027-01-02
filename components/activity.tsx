"use client"

import { t } from "@/lib/i18n"
import { useState } from "react"
import { addDays, daysBetween, summary } from "@/lib/galla"
import { monthName } from "@/lib/picture"
import type { Entry } from "@/lib/types"
import { useGalla } from "./state"
import { dayName, shortDate } from "./ui"

export function EntryRow({ e }: { e: Entry }) {
  const { money, edit, data, go } = useGalla()
  const plus = e.kind === "in" || (e.kind === "adjust" && e.amount > 0)
  const title = e.kind === "save" ? (data.goals.find((g) => g.id === e.goalId)?.name ?? t("Savings")) : e.groupId ? e.cat : t(e.cat)
  const gift = e.groupId && data.lines.find((l) => `g-${l.id}` === e.id)?.month
  const note = gift ? monthName(gift) : e.note
  return (
    <li className={Date.now() - e.at < 1500 ? "fresh" : ""}>
      <button className="item" onClick={() => (e.groupId ? go(`group-${e.groupId}`) : edit(e))}>
        <span>{title}{(note || e.kind === "save") && <small>{note || t("Put in goal")}{e.groupId && t(", your share")}</small>}</span>
        <b className={plus ? "in" : ""}>{plus && "+"}{money(Math.abs(e.amount))}</b>
      </button>
    </li>
  )
}

export function Activity() {
  const { data, today, money } = useGalla()
  const { start } = summary(data, today).cycle
  const [day, setDay] = useState(today)
  const [find, setFind] = useState("")
  const [max, setMax] = useState(60)
  const totals = Array.from({ length: daysBetween(start, today) + 1 }, (_, i) => addDays(start, i)).map(
    (d) => [d, data.entries.reduce((a, e) => a + (e.kind === "out" && e.date === d ? e.amount : 0), 0)] as const,
  )
  const top = Math.max(1, ...totals.map(([, v]) => v))
  const picked = totals.find(([d]) => d === day) ?? totals[totals.length - 1]
  const typedIn = find.trim().toLowerCase()
  const q = /^₹?[\d,.]+$/.test(typedIn) ? typedIn.replace(/[₹,]/g, "") : typedIn // 1,250 and ₹1250 are the same
  const goal = (e: Entry) => data.goals.find((g) => g.id === e.goalId)?.name ?? ""
  const rows = data.entries
    .filter((e) => e.amount !== 0 && (!q || `${e.cat} ${t(e.cat)} ${e.note ?? ""} ${goal(e)}`.toLowerCase().includes(q) || String(Math.abs(e.amount) / 100).startsWith(q)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at)
  const shown = rows.slice(0, max)
  const dates = [...new Set(shown.map((e) => e.date))]
  return (
    <main className="view plain">
      <h1 className="num">{money(picked[1])}</h1>
      <p className="soft">{t("{0}. Tap a bar for another day", [dayName(picked[0], today)])}</p>
      <div className="bars">
        {totals.map(([d, v], i) => (
          <button key={d} aria-pressed={d === picked[0]} aria-label={t("{0}, {1} spent", [shortDate(d), money(v)])} onClick={() => setDay(d)}>
            <i style={{ "--i": i, height: `${Math.max(2, (v / top) * 100)}%` } as React.CSSProperties} />
          </button>
        ))}
      </div>
      <div className="row soft"><small>{shortDate(start)}</small><small>{totals.length > 1 && t("Today")}</small></div>
      <label className="field"><span>{t("Find an entry")}</span><input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={t("Food, chai, 250")} /></label>
      {dates.map((d) => (
        <section key={d}>
          <h2>{dayName(d, today)}</h2>
          <ul className="list">{shown.filter((e) => e.date === d).map((e) => <EntryRow key={e.id} e={e} />)}</ul>
        </section>
      ))}
      {!rows.length && <p className="soft" style={{ marginTop: 20 }}>{q ? t("No entry matches that.") : t("Your entries will show here. Press + to add the first.")}</p>}
      {rows.length > max && <button className="go calm" onClick={() => setMax(max + 120)}>{t("Show more")}</button>}
    </main>
  )
}
