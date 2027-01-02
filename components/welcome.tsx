"use client"

import { t } from "@/lib/i18n"
import { useEffect, useRef, useState } from "react"
import { catchUp, cycle, inr, newId, todayStr, toPaise } from "@/lib/galla"
import { DEFAULT_CATS } from "@/lib/backup"
import { myEntries, owedToMe } from "@/lib/groups"
import { importOld } from "@/lib/store"
import type { Data } from "@/lib/types"
import { WALL, paintWall } from "@/lib/wall"
import { signIn, useAccount } from "./account"
import { InstallButton } from "./install"
import { useGalla } from "./state"
import { Story } from "./story"
import { Rupees, shortDate, Swatches, wallLabel } from "./ui"

/** For someone who joined a group first and now sets up their own money. */
export function Setup() {
  const { data, save, go } = useGalla()
  return (
    <Welcome
      joined={data}
      done={async (d) => {
        const ok = await save({ put: [...d.entries.map((e) => ["entries", e] as ["entries", typeof e]), ...d.goals.map((g) => ["goals", g] as ["goals", typeof g])] }, { ...d.settings, cats: data.settings.cats, unset: undefined })
        if (ok) go("home")
        return ok
      }}
    />
  )
}

/** `joined`: the groups of someone who came by an invite, so money already given there is not taken off again. */
export function Welcome({ done, joined }: { done: (d: Data) => Promise<boolean>; joined?: Pick<Data, "groups" | "lines"> }) {
  const { ready, account, notice } = useAccount()
  const form = useRef<HTMLFormElement>(null)
  const [step, setStep] = useState(0)
  useEffect(() => void form.current?.scrollTo(0, 0), [step])
  const [wall, setWall] = useState(WALL)
  const [payday, setPayday] = useState(1)
  const [income, setIncome] = useState("")
  const [have, setHave] = useState("")
  const [came, setCame] = useState(false)
  const soon = cycle(todayStr(), payday)
  const early = soon.left <= 7 && toPaise(income) > 0 // the next salary may be in the bank already
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const finish = async () => {
    setBusy(true)
    const today = todayStr()
    const old = await importOld().catch(() => ({ entries: [], goals: [] }))
    const d: Data = {
      ...old, bills: [], groups: [], lines: [],
      settings: { payday, income: toPaise(income), save: 0, wall, cats: DEFAULT_CATS, hide: false, cycle: cycle(today, payday).start, ask: true },
    }
    // Money that came early is for the month it was meant for.
    if (early && came && toPaise(have)) d.entries = [...d.entries, { id: newId(), date: today, kind: "in", cat: "Salary", amount: Math.min(toPaise(income), toPaise(have)), at: Date.now() }]
    const shared = joined ? myEntries(joined.groups, joined.lines) : []
    const start = catchUp({ ...d, entries: [...d.entries, ...shared] }, today, toPaise(have) + (joined ? owedToMe(joined.groups, joined.lines) : 0))
    const before = [...d.entries, ...shared].reduce((a, e) => a + (e.date >= d.settings.cycle && e.kind === "out" ? e.amount : 0), 0)
    d.entries = [...d.entries, ...start.entries.map((e) => ({ ...e, cat: "Starting amount", note: before ? t("What you have, plus {0} you spent earlier this month", [inr(before)]) : undefined }))]
    d.settings = { ...d.settings, ...start.settings }
    if (!(await done(d))) {
      setBusy(false)
      setFailed(true)
    }
  }
  const next = (e: React.FormEvent) => {
    e.preventDefault()
    if (step < 2) setStep(step + 1)
    else finish()
  }
  return (
    <form className={`app hello${step ? "" : " tale"}`} ref={form} onSubmit={next}>
      {step === 0 && (
        <>
          <Story scroller={form} wall={wall}>
            <p>{t("And the day your money runs out, early enough to change it. Free, no sign-up, and everything stays on this phone.")}</p>
          </Story>
          <div className="pick">
            <h2>{t("Pick your colour, {0}", [wallLabel(wall)])}</h2>
            <Swatches value={wall} onPick={(w) => { setWall(w); paintWall(w) }} />
            <InstallButton className="plainbtn" />
          </div>
        </>
      )}
      {step === 1 && (
        <>
          <h1>{t("When does your money arrive?")}</h1>
          <p style={{ marginTop: 8 }}>{t("Salary or allowance. Your month in Galla starts that day.")}</p>
          <label className="field"><span>{t("Day of the month")}</span>
            <select value={payday} onChange={(e) => setPayday(Number(e.target.value))}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}{i > 27 ? t(" or the last day") : ""}</option>)}</select>
          </label>
          <Rupees big label={t("How much usually comes?")} value={income} onChange={setIncome} hint={t("Leave empty if it changes every time")} />
        </>
      )}
      {step === 2 && (
        <>
          <h1>{t("How much do you have right now?")}</h1>
          <p style={{ marginTop: 8 }}>{t("Everything together: what was left from last month, your new salary, bank, UPI wallets and cash. Leave out your savings.")}</p>
          <Rupees big label={t("I have")} value={have} onChange={setHave} />
          {early && <label className="check" style={{ marginTop: 12 }}><span>{t("My money for {0} has already come, and is in this amount", [shortDate(soon.next)])}</span><input type="checkbox" checked={came} onChange={(e) => setCame(e.target.checked)} /></label>}
          {failed && <p role="alert" style={{ marginTop: 12 }}>{t("That could not be saved. Your phone may be out of space.")}</p>}
        </>
      )}
      {step > 0 && <div style={{ height: 24, flex: "none" }} />}
      <div className="foot">
      <button className="go" disabled={busy || (step === 2 && have === "")}>{step === 2 ? t("Show my daily number") : t("Next")}</button>
      {step === 0 && notice && <p role="alert" style={{ marginTop: 8 }}><b>{t(notice)}</b></p>}
      {step === 0 && ready && !account && <button type="button" className="plainbtn" onClick={() => signIn("/")}>{t("I already have an account")}</button>}
      {step > 0 && <button type="button" className="plainbtn" onClick={() => setStep(step - 1)}>{t("Back")}</button>}
      </div>
    </form>
  )
}
