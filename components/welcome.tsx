"use client"

import { t } from "@/lib/i18n"
import { useState } from "react"
import { catchUp, cycle, inr, todayStr, toPaise } from "@/lib/galla"
import { DEFAULT_CATS } from "@/lib/backup"
import { importOld } from "@/lib/store"
import type { Data } from "@/lib/types"
import { HALDI, paintWall } from "@/lib/wall"
import { signIn, useAccount } from "./account"
import { InstallButton } from "./install"
import { useGalla } from "./state"
import { PotArt, Rupees, Swatches, wallLabel, LanguageSwitch } from "./ui"

/** For someone who joined a group first and now sets up their own money. */
export function Setup() {
  const { data, save, go } = useGalla()
  return (
    <Welcome
      done={async (d) => {
        const ok = await save({ put: [...d.entries.map((e) => ["entries", e] as ["entries", typeof e]), ...d.goals.map((g) => ["goals", g] as ["goals", typeof g])] }, { ...d.settings, cats: data.settings.cats, unset: undefined })
        if (ok) go("home")
        return ok
      }}
    />
  )
}

export function Welcome({ done }: { done: (d: Data) => Promise<boolean> }) {
  const { ready, account } = useAccount()
  const [step, setStep] = useState(0)
  const [wall, setWall] = useState(HALDI)
  const [payday, setPayday] = useState(1)
  const [income, setIncome] = useState("")
  const [have, setHave] = useState("")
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
    const start = catchUp(d, today, toPaise(have))
    const before = d.entries.reduce((a, e) => a + (e.date >= d.settings.cycle && e.kind === "out" ? e.amount : 0), 0)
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
    <form className="app hello" onSubmit={next}>
      {step === 0 && (
        <>
          <div className="row" style={{ alignItems: "flex-start" }}>
            <PotArt level={0.55} id="hello" />
            <div style={{ color: "var(--ink)" }} className="langbox"><LanguageSwitch /></div>
          </div>
          <h1 style={{ marginTop: 20, fontSize: 38 }}>{t("Galla tells you what you can spend today")}</h1>
          <p style={{ margin: "10px 0 20px" }}>{t("And the day your money runs out, early enough to change it. Free, no sign-up, and everything stays on this phone.")}</p>
          <b>{t("Pick your colour, {0}", [wallLabel(wall)])}</b>
          <Swatches value={wall} onPick={(w) => { setWall(w); paintWall(w) }} />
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
          <p style={{ marginTop: 8 }}>{t("Bank, UPI wallets and cash together. Leave out your savings. Galla makes it last until day {0}.", [payday])}</p>
          <Rupees big label={t("I have")} value={have} onChange={setHave} />
          {failed && <p role="alert" style={{ marginTop: 12 }}>{t("That could not be saved. Your phone may be out of space.")}</p>}
        </>
      )}
      <div style={{ height: 24, flex: "none" }} />
      <button className="go" disabled={busy || (step === 2 && have === "")}>{step === 2 ? t("Show my daily number") : t("Next")}</button>
      {step === 0 && ready && !account && <button type="button" className="plainbtn" onClick={() => signIn("/")}>{t("I already have an account")}</button>}
      {step === 0 && <InstallButton className="plainbtn" />}
      {step > 0 && <button type="button" style={{ marginTop: 6, fontWeight: 600 }} onClick={() => setStep(step - 1)}>{t("Back")}</button>}
    </form>
  )
}
