"use client"

import { t } from "@/lib/i18n"
import { useEffect, useRef, useState } from "react"
import { addDays, daysBetween, forecast, pace, summary } from "@/lib/galla"
import { useAccount } from "./account"
import { EntryRow } from "./activity"
import { GroupStatus } from "./groups"
import { useGalla } from "./state"
import { Chevron, PotArt, reduced, Roll, shortDate } from "./ui"

export function Home({ hidden }: { hidden: boolean }) {
  const { data, today, money, money0, pot, go, edit, save } = useGalla()
  const { waiting } = useAccount()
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

  // The big number shrinks into a header as the list comes up, and stays there.
  const scrolled = () => {
    const el = view.current!, y = el.scrollTop
    el.style.setProperty("--k", String(Math.max(0, Math.min(1, (y - 50) / 250))))
    el.toggleAttribute("data-small", y > 340)
    pot.current?.tilt(Math.max(0, Math.min(1, y / 300)))
  }

  const p = pace(data, today)
  const f = forecast(s.left, p.perDay, p.days, today)
  const short = f.zero && f.zero < s.cycle.next
  const over = s.safe < 0
  // Someone who set up mid-month has already counted this month's salary in what they have.
  const firstMonth = data.settings.counted === s.cycle.start && !data.entries.some((e) => e.date < s.cycle.start)
  const day = s.cycle.days - s.cycle.left
  const todays = data.entries.filter((e) => e.date === today && e.kind !== "adjust").sort((a, b) => b.at - a.at)
  const lastBackup = data.settings.backupAt
  const old = data.entries.length >= 20 && (!lastBackup || Date.now() - lastBackup > 14 * 864e5)
  const tomorrow = s.cycle.left > 1 ? Math.max(0, Math.floor(s.left / (s.cycle.left - 1))) : 0
  const days = s.cycle.left > 1 ? t("{0} days", [s.cycle.left]) : t("{0} day", [1])

  return (
    <main className="view home" hidden={hidden} ref={view} onScroll={scrolled}>
      <div className="top">
        <i className="strip" />
        <span className="mini" aria-hidden="true">{over ? t("Over for today by") : t("Safe to spend today")}</span>
        <div className="hd">
          <div className="row away" style={{ alignItems: "flex-start" }}>
            <span>{over ? t("Over for today by") : t("Safe to spend today")}</span>
            <button className="eye" aria-label={data.settings.hide ? t("Show") : t("Hide")} onClick={() => save({}, { hide: !data.settings.hide })}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="2.8" />{data.settings.hide && <path d="M4 20 20 4" />}</svg>
            </button>
          </div>
          <Roll text={money0(Math.abs(s.safe))} width={s.perDay > 0 ? 75 + 50 * Math.max(0, Math.min(1, s.safe / s.perDay)) : 75} />
          <div className="away">
            {data.settings.unset ? t("Set up your own money to see this") : !over ? t("{0} left for {1}", [money0(s.left), days]) : s.left <= 0 ? t("Your spending money is finished, with {0} to go", [days]) : s.cycle.left > 1 ? t("Tomorrow starts at {0}", [money0(tomorrow)]) : t("New money starts tomorrow")}
          </div>
        </div>
      </div>
      <div className="stage">
        <div className="potbox" ref={box}>{!solid && <PotArt level={s.level} id="homepot" />}</div>
      </div>
      <div className="sheet">
        {data.settings.unset && (
          <button className="card fill" onClick={() => go("setup")}>
            <span>{t("Your own money is not set up yet")}<strong>{t("See what you can spend each day")}</strong></span><Chevron />
          </button>
        )}
        {data.settings.ask && (
          <button className="card" onClick={() => go("fix")}>
            <span>{t("Welcome back. It has been a while")}<strong>{t("How much do you have now?")}</strong></span><Chevron />
          </button>
        )}
        {!s.salaryIn && data.settings.income > 0 && day < 10 && !(firstMonth && day > 0) && (
          <button className="card" onClick={() => edit({ kind: "in", cat: "Salary" })}>
            <span>{data.settings.counted === s.cycle.start ? t("Not counted yet") : t("Counting your usual {0}", [money0(data.settings.income)])}<strong>{t("Has your money arrived?")}</strong></span><Chevron />
          </button>
        )}
        {!data.settings.unset && <button className={`card key${short || s.left <= 0 ? " warn" : ""}`} onClick={() => go("forecast")}>
          {(short || s.left <= 0) && <svg className="alert" width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><path d="M14 3.2 26 24H2z" fill="currentColor" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" /><path d="M14 11v6M14 20.6v.1" stroke="var(--bg)" strokeWidth="2.6" strokeLinecap="round" /></svg>}
          <span>
            {p.ready || s.left <= 0 ? t("At this pace") : t("Learning how you spend")}
            <strong>
              {s.left <= 0 ? t("your spending money is finished") : !p.ready ? t("Zero date in {0} day{1}", [7 - p.days.length, p.days.length === 6 ? "" : "s"]) : short ? t("you hit zero on {0}", [shortDate(f.zero!)]) : t("you make it to payday")}
            </strong>
          </span>
          <Chevron />
        </button>}
        {old && (
          <button className="item" style={{ marginTop: 12 }} onClick={() => go("you")}>
            <span>{t("Save a backup")}<small>{t("Your data is only on this phone")}</small></span><Chevron />
          </button>
        )}
        <h2>{t("Today, {0} spent", [money(s.spentToday)])}</h2>
        <ul className="list">
          {todays.map((e) => <EntryRow key={e.id} e={e} />)}
          {!todays.length && <li className="item soft">{t("Nothing yet. Press + when you spend")}</li>}
        </ul>
        <h2>{t("Shared with others")}</h2>
        <ul className="list">
          {waiting.map((id) => <li className="item soft" key={id}>{t("Waiting for a manager to let you into a group")}</li>)}
          {data.groups.filter((g) => !g.closed).map((g) => (
            <li key={g.id}>
              <button className="item" onClick={() => go(`group-${g.id}`)}><span>{g.name}<small><GroupStatus g={g} /></small></span><Chevron /></button>
            </li>
          ))}
          <li><button className="item" onClick={() => go("newgroup")}><span>{data.groups.length ? t("New trip, flat or festival") : t("Start a trip, flat or festival")}<small>{t("Who paid for what, and who owes whom")}</small></span><Chevron /></button></li>
          {data.groups.some((g) => g.closed) && data.groups.filter((g) => g.closed).map((g) => (
            <li key={g.id}><button className="item soft" onClick={() => go(`group-${g.id}`)}><span>{g.name}<small>{t("Closed")}</small></span><Chevron /></button></li>
          ))}
        </ul>
        {s.upcoming.length > 0 && (
          <>
            <h2>{t("Coming up, already set aside")}</h2>
            <ul className="list">
              {s.upcoming.map(({ bill, date }) => (
                <li key={bill.id + date}>
                  <button className="item" onClick={() => go("bills")}>
                    <span>{bill.name}<small>{date === addDays(today, 1) ? t("Tomorrow") : t("{0}, in {1} days", [shortDate(date), daysBetween(today, date)])}</small></span><b>{money(bill.amount)}</b>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <h2>{t("Set aside this month")}</h2>
        <ul className="list">
          <li><button className="item" onClick={() => go("plan")}><span>{t("Savings")}<small>{s.saved ? t("{0} put in goals so far", [money(s.saved)]) : t("Change it in your plan")}</small></span><b>{money(s.savings)}</b></button></li>
          {s.yearly > 0 && <li><button className="item" onClick={() => go("bills")}><span>{t("Yearly costs")}<small>{t("A twelfth of each, every month")}</small></span><b>{money(s.yearly)}</b></button></li>}
        </ul>
      </div>
    </main>
  )
}
