"use client"

import { currentLang, locale, t } from "@/lib/i18n"
import { useState } from "react"
import { addDays, newId, paidOn, toPaise, yearlyShare, cycle } from "@/lib/galla"
import type { Bill } from "@/lib/types"
import { useBackCloses, useGalla } from "./state"
import { Ask, Back, Panel, Rupees, shortDate, useOnce } from "./ui"

const monthAt = (i: number) => new Date(2027, i, 1).toLocaleDateString(locale(), { month: "long" })
const nth = (n: number) => currentLang() === "hi" ? String(n) : `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`

function BillForm({ bill }: { bill?: Bill }) {
  const { data, today, save, say, money } = useGalla()
  const [name, setName] = useState(bill?.name ?? "")
  const [amount, setAmount] = useState(bill ? String(bill.amount / 100) : "")
  const [every, setEvery] = useState<Bill["every"]>(bill?.every ?? "month")
  const [day, setDay] = useState(bill?.day ?? Number(today.slice(8)))
  const [month, setMonth] = useState(bill?.month ?? Number(today.slice(5, 7)))
  const [until, setUntil] = useState(bill?.until ?? "")
  const [ask, setAsk] = useState<"change" | "delete" | null>(null)
  const once = useOnce()
  const close = () => history.back()
  const paid = bill && paidOn(bill, data.settings.payday, today)
  const next = (): Bill => ({ id: bill?.id ?? newId(), name: name.trim(), amount: toPaise(amount), every, day, from: bill?.from ?? today, ...(every === "year" && { month }), ...(until && { until }) })
  const done = async (put: Bill[], del: string[], text?: string) => {
    close()
    const undo = { put: bill ? [["bills", bill] as ["bills", Bill]] : [], del: put.filter((b) => b.id !== bill?.id).map((b) => ["bills", b.id] as ["bills", string]) }
    if ((await save({ put: put.map((b) => ["bills", b] as ["bills", Bill]), del: del.map((id) => ["bills", id] as ["bills", string]) })) && text) say(text, () => save(undo))
  }
  // What was paid this month stays as it was, and the new terms start the day after.
  const ended = () => ({ ...bill!, until: paid!, ended: true })
  const change = (thisToo: boolean) => done(thisToo ? [next()] : [ended(), { ...next(), id: newId(), from: addDays(paid!, 1) }], [], t("Changed"))
  const stop = (thisToo: boolean) => done(thisToo ? [] : [ended()], thisToo ? [bill!.id] : [], t("{0} deleted", [bill!.name]))
  const submit = once(async () => {
    if (paid && (toPaise(amount) !== bill.amount || day !== bill.day || every !== bill.every)) return setAsk("change")
    await done([next()], [])
  })
  return (
    <Panel label={bill ? t("Change bill") : t("New bill")} onSubmit={submit} close={close} head={<div className="row"><h1>{bill ? t("Change bill") : t("New bill")}</h1><button type="button" style={{ fontWeight: 600 }} onClick={close}>{t("Close")}</button></div>}>
      <label className="field"><span>{t("What is it?")}</span><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t("Rent, loan, insurance")} /></label>
      <Rupees label={t("How much each time?")} value={amount} onChange={setAmount} />
      <div className="field">
        <span>{t("How often?")}</span>
        <div className="seg">{(["month", "year"] as const).map((x) => <button type="button" key={x} aria-pressed={every === x} onClick={() => setEvery(x)}>{x === "month" ? t("Every month") : t("Every year")}</button>)}</div>
      </div>
      {every === "year" && <label className="field"><span>{t("Month")}</span><select value={month} onChange={(e) => setMonth(Number(e.target.value))}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthAt(i)}</option>)}</select></label>}
      <label className="field"><span>{t("Day")}</span><select value={day} onChange={(e) => setDay(Number(e.target.value))}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{nth(i + 1)}</option>)}</select></label>
      <label className="field"><span>{t("Last payment, for loans and EMIs")}</span><input type="date" value={until} min={today} onChange={(e) => setUntil(e.target.value)} /></label>
      <button className="go" disabled={!name.trim() || !toPaise(amount)}>{t("Save bill")}</button>
      {bill && <button type="button" className="go risk" onClick={() => (paid ? setAsk("delete") : stop(true))}>{t("Delete this bill")}</button>}
      {ask && (
        <Ask text={t("{0} was already counted as paid on {1}. What about that payment?", [money(bill!.amount), shortDate(paid!)])} yes={t("It was paid. Change only what comes next")} also={{ text: ask === "delete" ? t("It was not paid. Give it back") : t("Change that payment too"), run: () => (ask === "delete" ? stop(true) : change(true)) }}
          onYes={() => (ask === "delete" ? stop(false) : change(false))} onNo={() => setAsk(null)} />
      )}
    </Panel>
  )
}

export function Bills() {
  const { data, today, money } = useGalla()
  const [open, setOpen] = useState<Bill | "new" | null>(null)
  useBackCloses(open !== null, () => setOpen(null))
  const start = cycle(today, data.settings.payday).start
  const bills = data.bills.filter((b) => !b.ended)
  return (
    <>
      <main className="view plain">
        <Back title={t("Bills")} />
        <p className="soft" style={{ marginTop: 4 }}>{t("Set aside before your daily number. A bill counts as paid on its day.")}</p>
        <ul className="list" style={{ marginTop: 10 }}>
          {[...bills].sort((a, b) => a.every.localeCompare(b.every) || a.day - b.day).map((b) => (
            <li key={b.id}>
              <button className="item" onClick={() => setOpen(b)}>
                <span>{b.name}<small>{b.every === "month" ? t("{0} of every month", [nth(b.day)]) : t("{0} {1}, {2} set aside monthly", [b.day, monthAt(b.month! - 1), money(yearlyShare(b, data.settings.payday, start).each)])}{b.until && t(", until {0} {1}", [shortDate(b.until), b.until.slice(0, 4)])}</small></span>
                <b>{money(b.amount)}</b>
              </button>
            </li>
          ))}
          {!bills.length && <li className="item soft">{t("No bills yet")}</li>}
        </ul>
        <button className={`go${bills.length ? " calm" : ""}`} onClick={() => setOpen("new")}>{t("New bill")}</button>
      </main>
      {open && <BillForm key={open === "new" ? "new" : open.id} bill={open === "new" ? undefined : open} />}
    </>
  )
}
