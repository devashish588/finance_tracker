"use client"

import { useRef, useState } from "react"
import { catchUp, cycle, keepLeft, summary, toPaise } from "@/lib/galla"
import { parseBackup, toBackup, toCsv } from "@/lib/backup"
import { owedToMe } from "@/lib/groups"
import { eraseAll } from "@/lib/store"
import type { Data } from "@/lib/types"
import { InstallButton } from "./install"
import { useGalla } from "./state"
import { Ask, Back, Rupees, Swatches, wallName } from "./ui"

export async function saveFile(name: string, text: string | Blob, type: string) {
  const file = new File([text], name, { type })
  // On phones the share sheet can send it to Drive, WhatsApp or Files.
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (e) {
      if ((e as Error).name === "AbortError") return false
    }
  }
  const a = document.createElement("a")
  a.href = URL.createObjectURL(file)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
  return true
}

export function You() {
  const { data, raw, today, save, replace, say, go } = useGalla()
  const s = data.settings
  const picker = useRef<HTMLInputElement>(null)
  const [cat, setCat] = useState("")
  const [ask, setAsk] = useState<{ text: string; yes: string; risk?: boolean; run: () => void } | null>(null)

  const setPayday = (payday: number) => {
    const after: Data = { ...data, settings: { ...s, payday, next: undefined, cycle: cycle(today, payday).start, ...(s.counted === s.cycle && { counted: cycle(today, payday).start }) } }
    const fix = keepLeft(data, after, today)
    save({ put: fix ? [["entries", fix]] : [] }, after.settings)
  }
  const restore = async (file?: File) => {
    if (!file) return
    try {
      const d = parseBackup(await file.text())
      setAsk({ text: `Replace everything in Galla with this backup of ${d.entries.length} entries?`, yes: "Replace my data", risk: true, run: async () => { if (await replace(d)) say("Backup restored") } })
    } catch (e) {
      say((e as Error).message)
    }
  }
  const backup = async () => {
    if (await saveFile(`galla-${today}.json`, toBackup(raw), "application/json")) save({}, { backupAt: Date.now() })
  }
  const link = (title: string, small: string, run: () => void) => (
    <li><button className="item" onClick={run}><span>{title}<small>{small}</small></span><b>Open</b></button></li>
  )
  return (
    <main className="view plain">
      <h1>You</h1>
      <InstallButton className="go" />
      <h2>Colour, <span className="soft">{wallName(s.wall)}</span></h2>
      <Swatches value={s.wall} onPick={(wall) => save({}, { wall })} />
      <h2>Money</h2>
      <ul className="list">
        {link("Plan my month", "What to save, what to spend a day", () => go("plan"))}
        {link("Bills", `${data.bills.length || "No"} bill${data.bills.length === 1 ? "" : "s"}, including loans and yearly costs`, () => go("bills"))}
        {link("My money does not match", "Forgot some entries? Type what you have", () => go("fix"))}
      </ul>
      <label className="field">
        <span>My money arrives on day</span>
        <select value={s.payday} onChange={(e) => setPayday(Number(e.target.value))}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}{i > 27 ? " or the last day" : ""}</option>)}</select>
      </label>
      <label className="check"><span>Hide all amounts</span><input type="checkbox" checked={s.hide} onChange={(e) => save({}, { hide: e.target.checked })} /></label>
      <h2>Categories</h2>
      <p className="soft"><small>Tap one to remove it. Old entries keep their category.</small></p>
      <div className="chips wrap" style={{ marginTop: 6 }}>
        {s.cats.map((c) => <button key={c} disabled={s.cats.length === 1} aria-label={`Remove ${c}`} onClick={() => { save({}, { cats: s.cats.filter((x) => x !== c) }); say(`${c} removed`, () => save({}, { cats: s.cats })) }}>{c} ×</button>)}
      </div>
      <form className="row" style={{ alignItems: "flex-end" }} onSubmit={(e) => { e.preventDefault(); const c = cat.trim(); if (c && !s.cats.some((x) => x.toLowerCase() === c.toLowerCase())) save({}, { cats: [...s.cats, c] }); setCat("") }}>
        <label className="field" style={{ flex: 1 }}><span>New category</span><input value={cat} maxLength={24} onChange={(e) => setCat(e.target.value)} placeholder="Chai" /></label>
        <button className="go" style={{ width: "auto", padding: "0 20px" }} disabled={!cat.trim()}>Add</button>
      </form>
      <h2>Your data</h2>
      <p className="soft"><small>Everything stays on this phone. If you lose the phone without a backup, it is gone.{s.backupAt ? ` Last backup ${new Date(s.backupAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.` : ""}</small></p>
      <button className="go" onClick={backup}>Save a backup</button>
      <button className="go calm" onClick={() => picker.current!.click()}>Restore a backup</button>
      <input ref={picker} type="file" accept=".json,application/json" hidden onChange={(e) => { restore(e.target.files?.[0]); e.target.value = "" }} />
      <button className="go calm" onClick={() => saveFile(`galla-${today}.csv`, `\ufeff${toCsv(data.entries)}`, "text/csv")}>Export for Excel</button>
      <button className="go risk" onClick={() => setAsk({ text: "Delete every entry, bill, goal and group from this phone? This cannot be undone.", yes: "Delete everything", risk: true, run: async () => { await eraseAll(); location.replace("/") } })}>Delete everything</button>
      {ask && <Ask text={ask.text} yes={ask.yes} risk={ask.risk} onYes={() => { setAsk(null); ask.run() }} onNo={() => setAsk(null)} />}
    </main>
  )
}

/** Brings Galla back in line with the money the user really has. */
export function Fix() {
  const { data, today, save, say, go, money } = useGalla()
  const [text, setText] = useState("")
  const s = summary(data, today)
  const owed = owedToMe(data.groups, data.lines)
  const expected = s.left + s.upcomingTotal - owed
  const inHand = toPaise(text)
  const actual = inHand + owed
  const diff = inHand - expected
  const unpaid = catchUp(data, today, actual).settings.counted
  const entered = text !== "" && (inHand > 0 || /^0+$/.test(text))
  const use = async () => {
    const { entries: add, settings } = catchUp(data, today, actual)
    const old = { ask: data.settings.ask, counted: data.settings.counted }
    if (!(await save({ put: add.map((e) => ["entries", e]) }, settings))) return
    go("home")
    say("Matched to what you have", () => save({ del: add.map((e) => ["entries", e.id]) }, old))
  }
  return (
    <main className="view plain">
      <Back title="How much do you have now?" />
      <p className="soft" style={{ marginTop: 6 }}>Count your bank, UPI wallets and cash together. Leave out money you have put in savings.</p>
      <Rupees big label="I have" value={text} onChange={setText} />
      <p style={{ marginTop: 12 }} aria-live="polite">
        Galla expected {money(expected)}.{owed > 0 ? ` Another ${money(owed)} is coming back from your groups.` : owed < 0 ? ` That includes ${money(-owed)} you hold or owe in your groups.` : ""}{" "}
        {entered && (diff === 0 ? "It matches." : diff > 0 ? `You have ${money(diff)} more, so it will be added.` : data.settings.ask || unpaid ? "Galla will start from your number, and add your salary when you enter it." : `${money(-diff)} went unrecorded. It will be spread over the days since your last entry, so your pace stays honest.`)}
      </p>
      <button className="go" disabled={!entered} onClick={use}>Use my number</button>
    </main>
  )
}
