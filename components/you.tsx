"use client"

import { locale, t } from "@/lib/i18n"
import { useRef, useState } from "react"
import { catchUp, cycle, keepLeft, summary, toPaise } from "@/lib/galla"
import { parseBackup, toBackup, toCsv } from "@/lib/backup"
import { owedToMe } from "@/lib/groups"
import { eraseAll } from "@/lib/store"
import type { Data } from "@/lib/types"
import { useAccount } from "./account"
import { AccountCard } from "./online"
import { InstallButton } from "./install"
import { Reminders } from "./reminders"
import { useGalla } from "./state"
import { Ask, Back, Chevron, Fold, Rupees, Swatches, LanguageSwitch } from "./ui"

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

/** Saves a backup file, from Home or from here. */
export function useBackup() {
  const { raw, today, save } = useGalla()
  return async () => {
    if (await saveFile(`galla-${today}.json`, toBackup(raw), "application/json")) save({}, { backupAt: Date.now() })
  }
}

export function You() {
  const { data, today, save, replace, say, go } = useGalla()
  const { account } = useAccount()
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
      setAsk({ text: t("Replace everything in Galla with this backup of {0} entries?", [d.entries.length]) + (data.groups.some((g) => g.shared) ? t(" Groups you share online stay as they are.") : ""), yes: t("Replace my data"), risk: true, run: async () => { if (await replace(d)) say(t("Backup restored")) } })
    } catch (e) {
      say(t((e as Error).message))
    }
  }
  const backup = useBackup()
  const bills = data.bills.filter((b) => !b.ended).length
  const link = (title: string, small: string, run: () => void) => (
    <li><button className="item" onClick={run}><span>{title}<small>{small}</small></span><Chevron /></button></li>
  )
  return (
    <main className="view plain">
      <h1>{t("You")}</h1>
      <ul className="list" style={{ marginTop: 12 }}>
        {link(t("Plan my month"), t("What to save, what to spend a day"), () => go("plan"))}
        {link(t("Bills"), bills ? t("{0} saved, including loans and yearly costs", [bills]) : t("Rent, loans and yearly costs"), () => go("bills"))}
        {link(t("My money does not match"), t("Forgot some entries? Type what you have"), () => go("fix"))}
      </ul>
      <Reminders />
      <AccountCard />
      <h2>{t("Settings")}</h2>
      <Fold title={t("Language and colour")}>
        <LanguageSwitch />
        <div style={{ marginTop: 16 }}><Swatches value={s.wall} onPick={(wall) => save({}, { wall })} /></div>
      </Fold>
      <Fold title={t("Payday and categories")}>
        <label className="field" style={{ marginTop: 0 }}>
          <span>{t("My money arrives on day")}</span>
          <select value={s.payday} onChange={(e) => setPayday(Number(e.target.value))}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}{i > 27 ? t(" or the last day") : ""}</option>)}</select>
        </label>
        <p className="soft" style={{ marginTop: 20 }}><small>{t("Tap one to remove it. Old entries keep their category.")}</small></p>
        <div className="chips wrap" style={{ marginTop: 6 }}>
          {s.cats.map((c) => <button key={c} disabled={s.cats.length === 1} aria-label={t("Remove {0}", [t(c)])} onClick={() => { save({}, { cats: s.cats.filter((x) => x !== c) }); say(t("{0} removed", [t(c)]), () => save({}, { cats: s.cats })) }}>{t(c)} ×</button>)}
        </div>
        <form className="row" style={{ alignItems: "flex-end" }} onSubmit={(e) => { e.preventDefault(); const c = cat.trim(); if (c && !s.cats.some((x) => x.toLowerCase() === c.toLowerCase())) save({}, { cats: [...s.cats, c] }); setCat("") }}>
          <label className="field" style={{ flex: 1 }}><span>{t("New category")}</span><input value={cat} maxLength={24} onChange={(e) => setCat(e.target.value)} placeholder={t("Chai")} /></label>
          <button className="go" style={{ width: "auto", padding: "0 20px" }} disabled={!cat.trim()}>{t("Add")}</button>
        </form>
      </Fold>
      <Fold title={t("Backup and your data")}>
        <p className="soft"><small>{account ? t("Your entries are also in your account. A backup file is an extra copy.") : t("Everything stays on this phone. If you lose the phone without a backup, it is gone.{0}", [s.backupAt ? t(" Last backup {0}.", [new Date(s.backupAt).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" })]) : ""])}</small></p>
        <button className="go calm" onClick={backup}>{t("Save a backup")}</button>
        <button className="go calm" onClick={() => picker.current!.click()}>{t("Restore a backup")}</button>
        <input ref={picker} type="file" accept=".json,application/json" hidden onChange={(e) => { restore(e.target.files?.[0]); e.target.value = "" }} />
        <button className="go calm" onClick={() => saveFile(`galla-${today}.csv`, `\ufeff${toCsv(data.entries)}`, "text/csv")}>{t("Export for Excel")}</button>
        {!account && <button className="go risk" onClick={() => setAsk({ text: t("Delete every entry, bill, goal and group from this phone? This cannot be undone."), yes: t("Delete everything"), risk: true, run: async () => { await eraseAll(); location.replace("/") } })}>{t("Delete everything")}</button>}
      </Fold>
      <InstallButton className="go calm" />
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
  const expected = s.left + s.upcomingTotal + s.kept - owed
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
    say(t("Matched to what you have"), () => save({ del: add.map((e) => ["entries", e.id]) }, old))
  }
  return (
    <main className="view plain">
      <Back title={t("How much do you have now?")} />
      <p className="soft" style={{ marginTop: 6 }}>{t("Count your bank, UPI wallets and cash together. Leave out money you have put in savings.")}</p>
      <Rupees big label={t("I have")} value={text} onChange={setText} />
      {s.kept > 0 && <p className="soft" style={{ marginTop: 12 }}>{t("Of this, {0} is kept for yearly bills or next month.", [money(s.kept)])}</p>}
      <p style={{ marginTop: 12 }} aria-live="polite">{t("Galla expected {0}.{1} {2}", [money(expected), owed > 0 ? t(" Another {0} is coming back from your groups.", [money(owed)]) : owed < 0 ? t(" That includes {0} you hold or owe in your groups.", [money(-owed)]) : "", entered && (diff === 0 ? t("It matches.") : diff > 0 ? t("You have {0} more, so it will be added.", [money(diff)]) : data.settings.ask || unpaid ? t("Galla will start from your number, and add your salary when you enter it.") : t("{0} went unrecorded. It will be spread over the days since your last entry, so your pace stays honest.", [money(-diff)]))])}</p>
      <button className="go" disabled={!entered} onClick={use}>{t("Use my number")}</button>
    </main>
  )
}
