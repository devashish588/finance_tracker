"use client"

import { currentLang, locale, t } from "@/lib/i18n"
import { useState } from "react"
import { newId, toPaise } from "@/lib/galla"
import type { Bill } from "@/lib/types"
import { useGalla } from "./state"
import { Back, Rupees, shortDate } from "./ui"

const monthAt = (i: number) => new Date(2027, i, 1).toLocaleDateString(locale(), { month: "long" })
const nth = (n: number) => currentLang() === "hi" ? String(n) : `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`

function BillForm({ bill, done }: { bill?: Bill; done: () => void }) {
  const { today, save, say } = useGalla()
  const [name, setName] = useState(bill?.name ?? "")
  const [amount, setAmount] = useState(bill ? String(bill.amount / 100) : "")
  const [every, setEvery] = useState<Bill["every"]>(bill?.every ?? "month")
  const [day, setDay] = useState(bill?.day ?? Number(today.slice(8)))
  const [month, setMonth] = useState(bill?.month ?? Number(today.slice(5, 7)))
  const [until, setUntil] = useState(bill?.until ?? "")
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const b: Bill = { id: bill?.id ?? newId(), name: name.trim(), amount: toPaise(amount), every, day, from: bill?.from ?? today, ...(every === "year" && { month }), ...(until && { until }) }
    if (await save({ put: [["bills", b]] })) done()
  }
  return (
    <form onSubmit={submit}>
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
      {bill && (
        <button type="button" className="go risk" onClick={async () => { if (await save({ del: [["bills", bill.id]] })) { done(); say(t("{0} deleted", [bill.name]), () => save({ put: [["bills", bill]] })) } }}>{t("Delete this bill")}</button>
      )}
      <button type="button" className="go calm" onClick={done}>{t("Cancel")}</button>
    </form>
  )
}

export function Bills() {
  const { data, money } = useGalla()
  const [open, setOpen] = useState<Bill | "new" | null>(data.bills.length ? null : "new")
  if (open) return <main className="view plain"><Back title={open === "new" ? t("New bill") : t("Change bill")} /><BillForm bill={open === "new" ? undefined : open} done={() => setOpen(null)} /></main>
  return (
    <main className="view plain">
      <Back title={t("Bills")} />
      <p className="soft" style={{ marginTop: 4 }}>{t("Set aside before your daily number. A bill counts as paid on its day.")}</p>
      <ul className="list" style={{ marginTop: 10 }}>
        {[...data.bills].sort((a, b) => a.every.localeCompare(b.every) || a.day - b.day).map((b) => (
          <li key={b.id}>
            <button className="item" onClick={() => setOpen(b)}>
              <span>{b.name}<small>{b.every === "month" ? t("{0} of every month", [nth(b.day)]) : t("{0} {1}, {2} set aside monthly", [b.day, monthAt(b.month! - 1), money(Math.round(b.amount / 12))])}{b.until && t(", until {0} {1}", [shortDate(b.until), b.until.slice(0, 4)])}</small></span>
              <b>{money(b.amount)}</b>
            </button>
          </li>
        ))}
        {!data.bills.length && <li className="item soft">{t("No bills yet")}</li>}
      </ul>
      <button className="go calm" onClick={() => setOpen("new")}>{t("New bill")}</button>
    </main>
  )
}
