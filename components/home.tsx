"use client"

import { useEffect, useRef, useState } from "react"
import { addDays, daysBetween, forecast, pace, summary } from "@/lib/galla"
import { EntryRow } from "./activity"
import { GroupStatus } from "./groups"
import { useGalla } from "./state"
import { PotArt, reduced, Roll, shortDate } from "./ui"

export function Home({ hidden }: { hidden: boolean }) {
  const { data, today, money, money0, pot, go, edit, save } = useGalla()
  const box = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLElement>(null)
  const [solid, setSolid] = useState(false)
  const s = summary(data, today)
  const level = useRef(s.level)
  level.current = s.level

  useEffect(() => {
    let off = false
    const start = () =>
      import("./pot").then(({ createPot }) => {
        if (off || !box.current) return
        pot.current = createPot(box.current, reduced())
        pot.current.paint()
        pot.current.level(level.current)
        setSolid(true)
      }).catch(() => {}) // no WebGL or no network: the flat drawing stays
    const t = setTimeout(start, 200)
    return () => {
      off = true
      clearTimeout(t)
      pot.current?.dispose()
      pot.current = null
    }
  }, [pot])
  useEffect(() => pot.current?.level(s.level), [pot, s.level])

  const p = pace(data, today)
  const f = forecast(s.left, p.perDay, p.days, today)
  const short = f.zero && f.zero < s.cycle.next
  const over = s.safe < 0
  // Someone who set up mid-month has already counted this month's salary in what they have.
  const firstMonth = data.settings.counted === s.cycle.start && !data.entries.some((e) => e.date < s.cycle.start)
  const day = s.cycle.days - s.cycle.left
  const todays = data.entries.filter((e) => e.date === today).sort((a, b) => b.at - a.at)
  const lastBackup = data.settings.backupAt
  const old = data.entries.length >= 20 && (!lastBackup || Date.now() - lastBackup > 14 * 864e5)
  const tomorrow = s.cycle.left > 1 ? Math.max(0, Math.floor(s.left / (s.cycle.left - 1))) : 0
  const days = `${s.cycle.left} day${s.cycle.left > 1 ? "s" : ""}`

  return (
    <main className="view" hidden={hidden} ref={view} onScroll={() => pot.current?.tilt(Math.min(1, view.current!.scrollTop / 300))}>
      <div className="stage">
        <div className="hd">
          <div className="row" style={{ alignItems: "flex-start" }}>
            <span>{over ? "Over for today by" : "Safe to spend today"}</span>
            <button style={{ marginTop: -11, fontWeight: 600 }} onClick={() => save({}, { hide: !data.settings.hide })}>{data.settings.hide ? "Show" : "Hide"}</button>
          </div>
          <Roll text={money0(Math.abs(s.safe))} width={s.perDay > 0 ? 75 + 50 * Math.max(0, Math.min(1, s.safe / s.perDay)) : 75} />
          <div>
            {!over ? `${money0(s.left)} left for ${days}` : s.left <= 0 ? `Your spending money is finished, with ${days} to go` : s.cycle.left > 1 ? `Tomorrow starts at ${money0(tomorrow)}` : "New money starts tomorrow"}
          </div>
        </div>
        <div className="potbox" ref={box}>{!solid && <PotArt level={s.level} id="homepot" />}</div>
      </div>
      <div className="sheet">
        {data.settings.ask && (
          <button className="card" onClick={() => go("fix")}>
            <span>Welcome back. It has been a while<strong>How much do you have now?</strong></span><b>Set</b>
          </button>
        )}
        {!s.salaryIn && data.settings.income > 0 && day < 10 && !(firstMonth && day > 0) && (
          <button className="card" onClick={() => edit({ kind: "in", cat: "Salary" })}>
            <span>{data.settings.counted === s.cycle.start ? "Not counted yet" : `Counting your usual ${money0(data.settings.income)}`}<strong>Has your money arrived?</strong></span><b>Add</b>
          </button>
        )}
        <button className={`card${short ? " fill" : ""}`} onClick={() => go("forecast")}>
          <span>
            {p.ready || s.left <= 0 ? "At this pace" : "Learning how you spend"}
            <strong>
              {s.left <= 0 ? "your spending money is finished" : !p.ready ? `Zero date in ${7 - p.days.length} day${p.days.length === 6 ? "" : "s"}` : short ? `you hit zero on ${shortDate(f.zero!)}` : "you make it to payday"}
            </strong>
          </span>
          <b>See</b>
        </button>
        {old && (
          <button className="card" onClick={() => go("you")}>
            <span>Your data is only on this phone<strong>Save a backup</strong></span><b>Open</b>
          </button>
        )}
        <h2>Today, {money(s.spentToday)} spent</h2>
        <ul className="list">
          {todays.map((e) => <EntryRow key={e.id} e={e} />)}
          {!todays.length && <li className="item soft">Nothing yet. Press + when you spend</li>}
        </ul>
        <h2>Shared with others</h2>
        <ul className="list">
          {data.groups.filter((g) => !g.closed).map((g) => (
            <li key={g.id}>
              <button className="item" onClick={() => go(`group-${g.id}`)}><span>{g.name}<small><GroupStatus g={g} /></small></span><b>Open</b></button>
            </li>
          ))}
          <li><button className="item" onClick={() => go("newgroup")}><span>{data.groups.length ? "New trip, flat or festival" : "Start a trip, flat or festival"}<small>Who paid for what, and who owes whom</small></span><b>Start</b></button></li>
          {data.groups.some((g) => g.closed) && data.groups.filter((g) => g.closed).map((g) => (
            <li key={g.id}><button className="item soft" onClick={() => go(`group-${g.id}`)}><span>{g.name}<small>Closed</small></span><b>Open</b></button></li>
          ))}
        </ul>
        {s.upcoming.length > 0 && (
          <>
            <h2>Coming up, already set aside</h2>
            <ul className="list">
              {s.upcoming.map(({ bill, date }) => (
                <li key={bill.id + date}>
                  <button className="item" onClick={() => go("bills")}>
                    <span>{bill.name}<small>{date === addDays(today, 1) ? "Tomorrow" : `${shortDate(date)}, in ${daysBetween(today, date)} days`}</small></span><b>{money(bill.amount)}</b>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <h2>Set aside this month</h2>
        <ul className="list">
          <li><button className="item" onClick={() => go("plan")}><span>Savings<small>{s.saved ? `${money(s.saved)} put in goals so far` : "Change it in your plan"}</small></span><b>{money(s.savings)}</b></button></li>
          {s.yearly > 0 && <li><button className="item" onClick={() => go("bills")}><span>Yearly costs<small>A twelfth of each, every month</small></span><b>{money(s.yearly)}</b></button></li>}
        </ul>
      </div>
    </main>
  )
}
