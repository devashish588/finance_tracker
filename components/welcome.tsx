"use client"

import { useState } from "react"
import { catchUp, cycle, inr, todayStr, toPaise } from "@/lib/galla"
import { DEFAULT_CATS } from "@/lib/backup"
import { importOld } from "@/lib/store"
import type { Data } from "@/lib/types"
import { HALDI, paintWall } from "@/lib/wall"
import { InstallButton } from "./install"
import { PotArt, Rupees, Swatches, wallName } from "./ui"

export function Welcome({ done }: { done: (d: Data) => Promise<boolean> }) {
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
    d.entries = [...d.entries, ...start.entries.map((e) => ({ ...e, cat: "Starting amount", note: before ? `What you have, plus ${inr(before)} you spent earlier this month` : undefined }))]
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
          <PotArt level={0.55} id="hello" />
          <h1 style={{ marginTop: 20, fontSize: 38 }}>Galla tells you what you can spend today</h1>
          <p style={{ margin: "10px 0 20px" }}>And the day your money runs out, early enough to change it. Free, no sign-up, and everything stays on this phone.</p>
          <b>Pick your colour, {wallName(wall)}</b>
          <Swatches value={wall} onPick={(w) => { setWall(w); paintWall(w) }} />
        </>
      )}
      {step === 1 && (
        <>
          <h1>When does your money arrive?</h1>
          <p style={{ marginTop: 8 }}>Salary or allowance. Your month in Galla starts that day.</p>
          <label className="field"><span>Day of the month</span>
            <select value={payday} onChange={(e) => setPayday(Number(e.target.value))}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}{i > 27 ? " or the last day" : ""}</option>)}</select>
          </label>
          <Rupees big label="How much usually comes?" value={income} onChange={setIncome} hint="Leave empty if it changes every time" />
        </>
      )}
      {step === 2 && (
        <>
          <h1>How much do you have right now?</h1>
          <p style={{ marginTop: 8 }}>Bank, UPI wallets and cash together. Leave out your savings. Galla makes it last until day {payday}.</p>
          <Rupees big label="I have" value={have} onChange={setHave} />
          {failed && <p role="alert" style={{ marginTop: 12 }}>That could not be saved. Your phone may be out of space.</p>}
        </>
      )}
      <div style={{ height: 24, flex: "none" }} />
      <button className="go" disabled={busy || (step === 2 && have === "")}>{step === 2 ? "Show my daily number" : "Next"}</button>
      {step === 0 && <InstallButton className="plainbtn" />}
      {step > 0 && <button type="button" style={{ marginTop: 6, fontWeight: 600 }} onClick={() => setStep(step - 1)}>Back</button>}
    </form>
  )
}
