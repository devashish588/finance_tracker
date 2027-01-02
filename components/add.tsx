"use client"

import { t } from "@/lib/i18n"
import { useEffect, useState } from "react"
import { cycle, newId, summary, toPaise } from "@/lib/galla"
import type { Entry } from "@/lib/types"
import { useGalla } from "./state"
import { dayName, Panel, shortDate, useOnce } from "./ui"

const IN = ["Salary", "Freelance", "Gift", "Refund", "Other"]
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "<"]

export function AddSheet({ start, close }: { start: Partial<Entry>; close: (then?: string) => void }) {
  const { data, today, save, say, pot, money } = useGalla()
  const old = start.id ? (start as Entry) : null
  const goal = data.goals.find((g) => g.id === start.goalId)
  const fixed = start.kind === "save" || start.kind === "adjust"
  const [kind, setKind] = useState(start.kind ?? "out")
  const [amt, setAmt] = useState(start.amount ? String(Math.abs(start.amount) / 100) : "")
  const [cat, setCat] = useState(start.cat ?? data.settings.cats[0])
  const [date, setDate] = useState(start.date ?? today)
  const [note, setNote] = useState(start.note ?? "")
  const value = toPaise(amt)
  const [more, setMore] = useState(!!old || !!start.note || (!!start.date && start.date !== today))
  const once = useOnce()
  const now = summary(data, today)
  // Most money that arrives is not the salary, except around payday while it is still awaited.
  const inCat = !now.salaryIn && data.settings.income > 0 && (now.cycle.left <= 7 || now.cycle.days - now.cycle.left < 10) ? IN[0] : "Other"

  const press = (k: string) =>
    setAmt((a) => {
      if (k === "<") return a.slice(0, -1)
      if (k === ".") return a.includes(".") ? a : `${a || "0"}.`
      if (/\.\d\d$/.test(a) || (!a.includes(".") && a.length >= 8)) return a
      return a === "0" ? k : a + k
    })
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (/^[\d.]$/.test(e.key)) press(e.key)
      else if (e.key === "Backspace") press("<")
    }
    addEventListener("keydown", key)
    return () => removeEventListener("keydown", key)
  }, [])

  const coins = value >= 1e5 ? 4 : value >= 3e4 ? 2 : 1
  const submit = once(async () => {
    const e: Entry = { ...old, then: undefined, id: old?.id ?? newId(), at: old?.at ?? Date.now(), date, kind, cat: kind === "save" ? "Savings" : cat, amount: start.amount! < 0 ? -value : value, note: note.trim() || undefined, goalId: start.goalId }
    const salary = !old && kind === "in" && cat === "Salary"
    const c = cycle(date, data.settings.payday)
    const early = salary && c.left <= 7 && c.start !== date
    close(salary ? "plan" : old || goal ? undefined : "home")
    if (!(await save({ put: [["entries", e]] }))) return
    if (!old && !goal) dispatchEvent(new Event("galla-top"))
    if (!old && !goal) setTimeout(() => pot.current?.coin(kind === "in" ? 1 : -1, coins), 200)
    say(
      old ? t("Changed") : early ? t("Counted from payday, {0}", [shortDate(c.next)]) : goal ? t("{0} put in {1}", [money(value), goal.name]) : `${t(cat)}, ${money(value)} ${kind === "in" ? t("added") : t("spent")}`,
      () => {
        save(old ? { put: [["entries", old]] } : { del: [["entries", e.id]] })
        if (!old && !goal) pot.current?.coin(kind === "in" ? -1 : 1, 1)
      },
    )
  })
  const remove = async () => {
    close()
    if (await save({ del: [["entries", old!.id]] })) say(t("Deleted"), () => save({ put: [["entries", old!]] }))
  }

  const [whole, part] = (amt || "0").split(".")
  const text = `₹${Number(whole).toLocaleString("en-IN")}${part === undefined ? "" : `.${part}`}`
  const cats = kind === "in" ? IN : data.settings.cats
  const title = goal ? t("Put in {0}", [goal.name]) : t(start.kind === "adjust" ? start.cat! : "Savings")
  return (
    <Panel label={old ? t("Change entry") : t("Add money in or out")} close={close} head={<>
      <div className="row">
        {fixed ? (
          <b style={{ fontSize: 18 }}>{title}</b>
        ) : (
          <div className="seg">
            {(["out", "in"] as const).map((k) => (
              <button key={k} aria-pressed={kind === k} onClick={() => { setKind(k); setCat(k === "in" ? inCat : data.settings.cats[0]) }}>{k === "out" ? t("Spent") : t("Got")}</button>
            ))}
          </div>
        )}
        <button autoFocus style={{ fontWeight: 600, padding: "0 8px" }} onClick={() => close()}>{t("Close")}</button>
      </div>
      <div className="amt">
        <output aria-live="polite" aria-label={text} style={{ fontSize: Math.max(40, 92 - Math.max(0, text.length - 3) * 9), fontStretch: `${Math.max(80, 118 - text.length * 5)}%` }}>
          {[...text].map((c, i) => <span key={`${i}${c}`}>{c}</span>)}
        </output>
      </div>
      </>}>
      {!fixed && (
        <div className="chips" role="group" aria-label={t("Category")}>
          {[...new Set([...cats, ...(old && old.kind === kind ? [old.cat] : [])])].map((c) => <button key={c} aria-pressed={c === cat} onClick={() => setCat(c)}>{t(c)}</button>)}
        </div>
      )}
      {!more && <button className="soft" style={{ fontWeight: 600 }} onClick={() => setMore(true)}>{t("{0}. Change the date or add a note", [dayName(date, today)])}</button>}
      {more && <div className="meta">
        <input type="date" aria-label={t("Date")} value={date} max={today} onChange={(e) => e.target.value && e.target.value <= today && setDate(e.target.value)} />
        <input aria-label={t("Note")} placeholder={t("Note, if you like")} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>}
      <div className="keys">
        {KEYS.map((k) => (
          <button key={k} aria-label={k === "<" ? t("Delete digit") : undefined} onClick={() => press(k)}>
            {k === "<" ? <svg width="28" height="22" viewBox="0 0 28 22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 2h15a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H9l-7-9zM13 8l6 6M19 8l-6 6" /></svg> : k}
          </button>
        ))}
      </div>
      <button className="go" style={{ marginTop: 0 }} disabled={!value} onClick={() => submit()}>{t("Save")}</button>
      {old && <button className="go risk" style={{ marginTop: 4 }} onClick={remove}>{t("Delete this entry")}</button>}
    </Panel>
  )
}
