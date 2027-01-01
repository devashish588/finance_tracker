"use client"

import { useState } from "react"
import { addDays, daysBetween, summary } from "@/lib/galla"
import type { Entry } from "@/lib/types"
import { useGalla } from "./state"
import { dayName, shortDate } from "./ui"

export function EntryRow({ e }: { e: Entry }) {
  const { money, edit, data, go } = useGalla()
  const plus = e.kind === "in" || (e.kind === "adjust" && e.amount > 0)
  const title = e.kind === "save" ? (data.goals.find((g) => g.id === e.goalId)?.name ?? "Savings") : e.cat
  return (
    <li className={Date.now() - e.at < 1500 ? "fresh" : ""}>
      <button className="item" onClick={() => (e.groupId ? go(`group-${e.groupId}`) : edit(e))}>
        <span>{title}{(e.note || e.kind === "save") && <small>{e.note || "Put in goal"}{e.groupId && ", your share"}</small>}</span>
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
  const q = find.trim().toLowerCase()
  const goal = (e: Entry) => data.goals.find((g) => g.id === e.goalId)?.name ?? ""
  const rows = data.entries
    .filter((e) => !q || `${e.cat} ${e.note ?? ""} ${goal(e)} ${e.amount / 100}`.toLowerCase().includes(q))
    .sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at)
  const shown = rows.slice(0, max)
  const dates = [...new Set(shown.map((e) => e.date))]
  return (
    <main className="view plain">
      <h1 className="num">{money(picked[1])}</h1>
      <p className="soft">{dayName(picked[0], today)}. Tap a bar for another day</p>
      <div className="bars">
        {totals.map(([d, v], i) => (
          <button key={d} aria-pressed={d === picked[0]} aria-label={`${shortDate(d)}, ${money(v)} spent`} onClick={() => setDay(d)}>
            <i style={{ "--i": i, height: `${Math.max(2, (v / top) * 100)}%` } as React.CSSProperties} />
          </button>
        ))}
      </div>
      <div className="row soft"><small>{shortDate(start)}</small><small>{totals.length > 1 && "Today"}</small></div>
      <label className="field"><span>Find an entry</span><input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Food, chai, 250" /></label>
      {dates.map((d) => (
        <section key={d}>
          <h2>{dayName(d, today)}</h2>
          <ul className="list">{shown.filter((e) => e.date === d).map((e) => <EntryRow key={e.id} e={e} />)}</ul>
        </section>
      ))}
      {!rows.length && <p className="soft" style={{ marginTop: 20 }}>{q ? "No entry matches that." : "Your entries will show here. Press + to add the first."}</p>}
      {rows.length > max && <button className="go calm" onClick={() => setMax(max + 120)}>Show more</button>}
    </main>
  )
}
