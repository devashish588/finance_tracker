"use client"

import { useState } from "react"
import { plan, summary, toPaise } from "@/lib/galla"
import { useGalla } from "./state"
import { Back, Rupees, shortDate } from "./ui"

export function Plan() {
  const { data, today, save, say, go, pot, money0 } = useGalla()
  const s = data.settings
  const salary = data.entries.filter((e) => e.kind === "in" && e.cat === "Salary").sort((a, b) => b.at - a.at)[0]
  const [text, setText] = useState(() => String((summary(data, today).salaryIn || (salary && Date.now() - salary.at < 6e5) ? salary.amount : s.next?.income ?? s.income) / 100 || ""))
  const [pick, setPick] = useState<number | null>(s.next?.save ?? (s.save || null))
  const income = toPaise(text)
  const p = plan(data, today, income)
  const saving = Math.min(pick ?? p.options[1], p.free)
  const daily = (p.free - saving) / p.days
  const usual = p.pace.perDay
  const use = () => {
    const old = { income: s.income, save: s.save, next: s.next }
    save({}, p.now ? { income, save: saving, next: undefined } : { next: { from: p.start, income, save: saving } })
    go("home")
    if (p.now) pot.current?.coin(1, 4)
    say(p.now ? `Plan set. ${money0(saving)} goes to savings` : `Plan starts on ${shortDate(p.start)}`, () => save({}, old))
  }
  const part = (color: string, v: number, name: string) => ({ color, v, name })
  const parts = [part("color-mix(in srgb, var(--ink) 30%, var(--bg))", p.bills, "Bills"), part("var(--paint)", saving, "Save"), part("var(--act)", p.free - saving, "Spend")]
  return (
    <main className="view plain">
      <Back title="Plan my month" />
      <p className="soft" style={{ marginTop: 4 }}>{shortDate(p.start)} to {shortDate(p.end)}, {p.days} days</p>
      <Rupees big label="Money coming in" value={text} onChange={(v) => { setText(v); setPick(null) }} />
      <h2>You can spend every day</h2>
      <div className="huge">{money0(daily)}</div>
      <p className="soft" style={{ marginTop: 6 }} aria-live="polite">
        {!income ? "Enter what usually comes in" : !p.free ? "Your bills are more than this amount. Lower a bill before planning" : !p.pace.ready ? "After a week, Galla compares this with how you really spend" : daily < usual * 0.6 ? `Hard to keep. You usually spend ${money0(usual)} a day` : daily < usual - 300 ? `${money0(usual - daily)} a day less than your usual ${money0(usual)}` : `Comfortable. You usually spend ${money0(usual)} a day`}
      </p>
      <div className="parts" aria-hidden="true">{parts.map((x) => <i key={x.name} style={{ background: x.color, flex: x.v || 1 }} />)}</div>
      <div className="kv">{parts.map((x) => <span key={x.name}><i style={{ background: x.color }} />{x.name}<b>{money0(x.v)}</b></span>)}</div>
      <h2>Saved by the end: {money0(saving)}</h2>
      <input type="range" aria-label="Amount to save" aria-valuetext={money0(saving)} min={0} max={Math.max(p.free, 1)} step={1e4} value={saving} onChange={(e) => setPick(Number(e.target.value))} />
      <small className="soft">{money0(saving * 12)} in a year if you keep it up</small>
      <h2>Galla’s suggestions</h2>
      <div className="opt3">
        {(p.pace.ready ? ["Same as now", "A bit tighter", "Strict"] : ["Save a little", "Save a fifth", "Save more"]).map((name, i) => (
          <button key={name} aria-pressed={p.options[i] === saving} onClick={() => setPick(p.options[i])}><b>{name}</b>{money0(p.options[i])}</button>
        ))}
      </div>
      <button className="go" disabled={!p.free} onClick={use}>{p.now ? "Use this plan" : `Start this on ${shortDate(p.start)}`}</button>
      <button className="go calm" onClick={() => go("bills")}>Check my bills</button>
    </main>
  )
}
