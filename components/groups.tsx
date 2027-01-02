"use client"

import { t } from "@/lib/i18n"
import { useEffect, useState } from "react"
import { inr, newId, toPaise } from "@/lib/galla"
import { addMonths, ledger, limitFor, setLeft, shares } from "@/lib/groups"
import { drawSheet, monthName, monthsOf, pending, sheetFor } from "@/lib/picture"
import { FUND, ME, type Group, type Line, type Repeat } from "@/lib/types"
import { canEdit, canManage } from "@/lib/shared"
import { call } from "@/lib/sync"
import { problemText, signIn, useAccount } from "./account"
import { MemberActions, Sharing } from "./online"
import { useBackCloses, useGalla } from "./state"
import { Ask, Back, dayName, Rupees, Panel, useOnce } from "./ui"
import { saveFile } from "./you"

const TYPES: [Group["type"], string, string][] = [
  ["trip", "Trip", "A few days together, then settle"],
  ["flat", "Flat", "Rent and bills, month after month"],
  ["fest", "Festival", "Everyone gives to a fund, the fund pays"],
]
const nameOf = (g: Group) => (id: string) => (id === ME ? t("You") : id === FUND ? t(g.type === "fest" ? "Fund" : "Pot") : (g.people.find((p) => p.id === id)?.name ?? "?"))
const you = (who: string) => (who === t("You") ? t("you") : who)
/** "Ram pays you", in words that fit who is who. */
export const payLine = (from: string, to: string, me: string) => (from === me ? t("You pay {0}", [to]) : to === me ? t("{0} pays you", [from]) : t("{0} pays {1}", [from, to]))

export function GroupStatus({ g }: { g: Group }) {
  const { data, money } = useGalla()
  const k = ledger(g, data.lines)
  if (g.type === "fest") return <>{t("{0} really left{1}", [money(k.left), k.owed[ME] > 0 && t(", {0} to come back to you", [money(k.owed[ME])])])}</>
  const b = k.balance[ME]
  return <>{!b ? t("You are settled") : b > 0 ? t("You get back {0}", [money(b)]) : t("You owe {0}", [money(-b)])}</>
}

export function NewGroup() {
  const { today, save } = useGalla()
  const [type, setType] = useState<Group["type"]>("trip")
  const [name, setName] = useState("")
  const [who, setWho] = useState("")
  const [pot, setPot] = useState(false)
  const [monthly, setMonthly] = useState("")
  const now = today.slice(0, 7)
  const [to, setTo] = useState(addMonths(now, 9))
  const names = [...new Set(who.split(/[,\n]/).map((x) => x.trim().slice(0, 40)).filter(Boolean))].filter((x) => x.toLowerCase() !== "you")
  const once = useOnce()
  const create = once(async () => {
    const fest = type === "fest"
    const g: Group = {
      id: newId(), name: name.trim(), type, people: [{ id: ME, name: "You" }, ...names.map((n) => ({ id: newId(), name: n }))], repeats: [], at: Date.now(),
      ...((fest || pot) && { holder: ME }), ...(fest && { monthly: toPaise(monthly), from: now, to }),
    }
    if (await save({ put: [["groups", g]] })) location.replace(`#group-${g.id}`)
  })
  return (
    <main className="view plain">
      <Back title={t("Share with others")} />
      <form onSubmit={create}>
        <div style={{ marginTop: 12 }} role="group" aria-label={t("What is it?")}>
          {TYPES.map(([kind, n, about]) => (
            <button type="button" key={kind} className={`card${type === kind ? " fill" : ""}`} aria-pressed={type === kind} style={type === kind ? undefined : { borderColor: "var(--line)" }} onClick={() => setType(kind)}>
              <span><strong>{t(n)}</strong>{t(about)}</span>
            </button>
          ))}
        </div>
        <label className="field"><span>{t("Name")}</span><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={{ trip: t("Goa"), flat: t("Our flat"), fest: t("Durga Puja") }[type]} /></label>
        <label className="field"><span>{t("Who else is in it?")}</span><textarea rows={3} value={who} onChange={(e) => setWho(e.target.value)} placeholder={t("Ram, Anu, Sam")} /><small className="soft">{names.length ? t("You and {0} other{1}", [names.length, names.length > 1 ? "s" : ""]) : t("Names with a comma between them. Or leave it empty and send a link: everyone adds their own name")}</small></label>
        {type === "fest" ? (
          <>
            <Rupees label={t("Each person gives every month")} value={monthly} onChange={setMonthly} hint={t("Leave empty if people give what they like")} />
            <label className="field"><span>{t("Collecting until")}</span><select value={to} onChange={(e) => setTo(e.target.value)}>{Array.from({ length: 24 }, (_, i) => addMonths(now, i)).map((m) => <option key={m} value={m}>{monthName(m, true)}</option>)}</select></label>
          </>
        ) : (
          <label className="check" style={{ marginTop: 8 }}><span>{t("We also keep a common pot")}</span><input type="checkbox" checked={pot} onChange={(e) => setPot(e.target.checked)} /></label>
        )}
        <button className="go" disabled={!name.trim()}>{t("Start")}</button>
      </form>
    </main>
  )
}

type Draft = Partial<Line> & { repeat?: boolean }

function LineSheet({ g, start }: { g: Group; start: Draft }) {
  const { data, today, save, say, money } = useGalla()
  const old = start.id ? (start as Line) : null
  const fest = g.type === "fest", boss = canManage(g), simple = fest && !boss // members of a fund only add what they paid
  const active = g.people.filter((p) => !p.left || p.id === old?.by || p.id === old?.to || (old?.split && p.id in old.split))
  const name = nameOf(g)
  const k = ledger(g, data.lines)
  const close = () => history.back()

  const [kind, setKind] = useState<Line["kind"]>(start.kind ?? "spend")
  const [text, setText] = useState(start.amount ? String(start.amount / 100) : "")
  const [what, setWhat] = useState(start.what ?? "")
  const [by, setBy] = useState(start.by ?? ME)
  const [to, setTo] = useState(start.to ?? (fest ? ME : active.find((p) => p.id !== ME)?.id ?? ME))
  const [date, setDate] = useState(start.date ?? today)
  const [month, setMonth] = useState(start.month ?? (g.to && today.slice(0, 7) > g.to ? g.to : today.slice(0, 7)))
  const even = !old?.split || new Set(Object.values(old.split)).size <= 1
  const [exact, setExact] = useState(!even)
  const [who, setWho] = useState<string[]>(old?.split ? Object.keys(old.split) : active.filter((p) => !p.left).map((p) => p.id))
  const [parts, setParts] = useState<Record<string, string>>(even ? {} : Object.fromEntries(Object.entries(old!.split!).map(([id, v]) => [id, String(v / 100)])))
  const [repeat, setRepeat] = useState(!!start.repeat)

  const amount = toPaise(text)
  const given = Object.fromEntries(active.map((p) => [p.id, toPaise(parts[p.id] ?? "")]).filter(([, v]) => v)) as Record<string, number>
  const gap = amount - Object.values(given).reduce((a, b) => a + b, 0)
  const split = exact ? given : Object.fromEntries(who.map((id) => [id, 1]))
  const back = old && (old.by === FUND ? old.amount : old.to === FUND || old.kind === "give" ? -old.amount : 0)
  const inFund = k.account + (back || 0)
  const empty = by === FUND && kind !== "give" && amount > inFund
  const ok = amount > 0 && !empty && (kind !== "spend" || (what.trim() && (fest || (exact ? gap === 0 : who.length)))) && (kind !== "pay" || by !== to)

  const pick = (k: Line["kind"]) => {
    setKind(k)
    if (k === "give" && by === FUND) setBy(ME)
    if (k === "pay" && fest) setBy(FUND)
  }
  const once = useOnce()
  const submit = once(async () => {
    if (repeat && kind === "spend") {
      // The first line is added at once if its day has come, and by itself every month after.
      const r: Repeat = { id: newId(), what: what.trim(), amount, by, split, day: Number(date.slice(8)), next: date.slice(0, 7) }
      close()
      if (await save({ put: [["groups", { ...g, repeats: [...g.repeats, r] }]] })) say(t("{0} will add itself every month", [r.what]))
      return
    }
    const l: Line = {
      id: old?.id ?? newId(), gid: g.id, at: old?.at ?? Date.now(), date, kind, amount, by,
      what: kind === "spend" ? what.trim() : kind === "give" ? (fest ? monthName(month) : "Into the pot") : fest && by === FUND ? "Repaid" : "Paid back",
      ...(kind === "pay" && { to }), ...(kind === "spend" && !fest && { split }), ...(kind === "give" && fest && { month }),
    }
    close()
    if (await save({ put: [["lines", l]] })) say(old ? t("Changed") : t("{0} added", [money(amount)]), () => save(old ? { put: [["lines", old]] } : { del: [["lines", l.id]] }))
  })
  const remove = async () => {
    close()
    if (await save({ del: [["lines", old!.id]] })) say(t("Deleted"), () => save({ put: [["lines", old!]] }))
  }
  const choose = (label: string, value: string, set: (v: string) => void, fund: boolean) => (
    <div className="field" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="chips wrap" style={{ margin: 0, padding: 0 }}>
        {[...(fund ? [{ id: FUND, name: t(fest ? "The fund" : "The pot") }] : []), ...active].map((p) => <button type="button" key={p.id} aria-pressed={value === p.id} onClick={() => set(p.id)}>{p.id === ME ? t("You") : p.name}</button>)}
      </div>
    </div>
  )
  const kinds: [Line["kind"], string][] = simple ? [["spend", "Spent"]] : fest ? [["spend", "Spent"], ["give", "Gave"], ["pay", "Repaid"]] : [["spend", "Spent"], ...(g.holder ? ([["give", "Into pot"]] as [Line["kind"], string][]) : []), ...(active.length > 1 ? ([["pay", "Paid back"]] as [Line["kind"], string][]) : [])]
  return (
    <Panel label={old ? t("Change line") : t("Add to {0}", [g.name])} onSubmit={submit} close={close} head={<div className="row">
        <div className="seg">{kinds.map(([v, n]) => <button type="button" key={v} aria-pressed={kind === v} onClick={() => pick(v)}>{t(n)}</button>)}</div>
        <button type="button" style={{ fontWeight: 600 }} onClick={close}>{t("Close")}</button>
      </div>}>
      <Rupees big label={t("Amount")} value={text} onChange={setText} />
      {kind === "spend" && <label className="field"><span>{t("What for?")}</span><input value={what} maxLength={60} list="items" onChange={(e) => setWhat(e.target.value)} placeholder={fest ? t("Bananas") : g.type === "flat" ? t("Electricity") : t("Dinner")} /></label>}
      <datalist id="items">{[...new Set([...(g.budgets ?? []).map((b) => b.item), ...k.lines.filter((l) => l.kind === "spend").map((l) => l.what)])].map((x) => <option key={x} value={x} />)}</datalist>
      {choose(t(kind === "give" ? "Who gave it?" : "Who paid?"), by, setBy, kind !== "give" && !!g.holder && !simple)}
      {empty && <p className="bad" role="alert" style={{ marginTop: 8 }}>{t("Only {0} is in the {1}.", [money(Math.max(0, inFund)), fest ? t("fund") : t("pot")])}</p>}
      {kind === "pay" && choose(t("To whom?"), to, setTo, !!g.holder)}
      {kind === "pay" && by === to && <p className="bad" style={{ marginTop: 8 }}>{t("Choose two different people.")}</p>}
      {kind === "give" && fest && <label className="field"><span>{t("For the month of")}</span><select value={month} onChange={(e) => setMonth(e.target.value)}>{[...new Set([...monthsOf(g), month])].sort().map((m) => <option key={m} value={m}>{monthName(m, true)}</option>)}</select></label>}
      {kind === "spend" && fest && by !== FUND && amount > 0 && <p className="soft" style={{ marginTop: 10 }}>{t("The fund will owe {0} {1} until it is repaid.", [you(name(by)), money(amount)])}</p>}
      {kind === "spend" && !fest && (
        <div className="field">
          <span>{t("Split between")}</span>
          <div className="seg" style={{ marginBottom: 8 }}><button type="button" aria-pressed={!exact} onClick={() => setExact(false)}>{t("Equally")}</button><button type="button" aria-pressed={exact} onClick={() => setExact(true)}>{t("Exact amounts")}</button></div>
          {exact ? (
            <>
              {active.map((p) => <label key={p.id} className="row" style={{ marginBottom: 6 }}><span>{name(p.id)}</span><div className="rs" style={{ width: 150 }}><input className="num" inputMode="decimal" placeholder="0" value={parts[p.id] ?? ""} onChange={(e) => setParts({ ...parts, [p.id]: e.target.value.replace(/[^\d.,]/g, "").slice(0, 12) })} /></div></label>)}
              <small className={gap ? "bad" : "soft"} aria-live="polite">{!amount ? t("Enter the amount first") : gap > 0 ? t("{0} still to share out", [inr(gap)]) : gap < 0 ? t("{0} too much", [inr(-gap)]) : t("Adds up")}</small>
            </>
          ) : (
            <>
              <div className="chips wrap" style={{ margin: 0, padding: 0 }}>{active.map((p) => <button type="button" key={p.id} aria-pressed={who.includes(p.id)} onClick={() => setWho(who.includes(p.id) ? who.filter((x) => x !== p.id) : [...who, p.id])}>{name(p.id)}</button>)}</div>
              {amount > 0 && who.length > 0 && <small className="soft">{t("{0} each", [inr(Object.values(shares(amount, split))[0])])}</small>}
            </>
          )}
        </div>
      )}
      {kind === "spend" && g.type === "flat" && !old && boss && (
        <label className="check" style={{ marginTop: 6 }}><span>{t("Add this every month")}<br /><small className="soft">{t("If it is also in your own Bills, delete it there so it counts once")}</small></span><input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} /></label>
      )}
      <label className="field"><span>{repeat ? t("First time") : t("Date")}</span><input type="date" value={date} max={repeat ? undefined : today} onChange={(e) => e.target.value && (repeat || e.target.value <= today) && setDate(e.target.value)} /></label>
      <button className="go" disabled={!ok}>{t("Save")}</button>
      {old && <button type="button" className="go risk" onClick={remove}>{t("Delete this line")}</button>}
    </Panel>
  )
}

function Settings({ g }: { g: Group }) {
  const { data, save, say, go, money } = useGalla()
  const { run } = useAccount()
  const boss = canManage(g)
  const [name, setName] = useState(g.name)
  const [add, setAdd] = useState("")
  const [ask, setAsk] = useState(false)
  const [going, setGoing] = useState("")
  const [item, setItem] = useState("")
  const [limit, setLimit] = useState("")
  const [monthly, setMonthly] = useState(g.monthly ? String(g.monthly / 100) : "")
  const put = (x: Partial<Group>) => save({ put: [["groups", { ...g, ...x }]] })
  const mine = data.lines.filter((l) => l.gid === g.id)
  const used = (id: string) => g.holder === id || g.repeats.some((r) => r.by === id || id in r.split) || mine.some((l) => l.by === id || l.to === id || (l.split && id in l.split))
  const out = (id: string) => {
    const p = g.people.find((x) => x.id === id)!
    if (p.left) return put(setLeft(g, id, false))
    if (used(id)) return setGoing(id)
    put({ people: g.people.filter((x) => x !== p) })
    say(t("{0} removed", [p.name]), () => put({ people: g.people }))
  }
  const erase = async () => {
    setAsk(false)
    if (g.shared) {
      try {
        if (boss) await call("DELETE", `groups/${g.id}`)
        else await call("POST", `groups/${g.id}/members`, { pid: g.shared.pid, to: "remove" })
      } catch (e) {
        return say(problemText(e))
      }
      history.back()
      setTimeout(() => go("home"), 60)
      return run(true)
    }
    history.back()
    setTimeout(() => go("home"), 60)
    if (await save({ del: [["groups", g.id], ...mine.map((l) => ["lines", l.id] as ["lines", string])] })) say(t("{0} deleted", [g.name]), () => save({ put: [["groups", g], ...mine.map((l) => ["lines", l] as ["lines", Line])] }))
  }
  const leave = async () => {
    try {
      await call("POST", `groups/${g.id}/members`, { pid: g.shared!.pid, to: "remove" })
      history.back()
      setTimeout(() => go("home"), 60)
      await run(true)
    } catch (e) {
      say(problemText(e))
    }
  }
  const fest = g.type === "fest"
  return (
    <Panel label={t("{0} settings", [g.name])} close={() => history.back()} head={<div className="row"><h1>{t("Settings")}</h1><button autoFocus style={{ fontWeight: 600 }} onClick={() => history.back()}>{t("Close")}</button></div>}>
      {boss && <label className="field"><span>{t("Name")}</span><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== g.name && put({ name: name.trim() })} /></label>}
      <h2>{t("People")}</h2>
      <ul className="list">
        {g.people.map((p) => (
          <li className="item" key={p.id}><span>{nameOf(g)(p.id)}{p.left && <small>{t("Left the group")}</small>}</span>{g.shared?.members.some((m) => m.pid === (p.id === ME ? g.shared!.pid : p.id)) ? <MemberActions g={g} id={p.id} /> : boss && p.id !== ME && p.id !== g.holder && <button style={{ fontWeight: 600 }} onClick={() => out(p.id)}>{p.left ? t("Bring back") : used(p.id) ? t("Mark as left") : t("Remove")}</button>}</li>
        ))}
      </ul>
      {boss && <>
      <form className="row" style={{ alignItems: "flex-end" }} onSubmit={(e) => { e.preventDefault(); if (add.trim()) put({ people: [...g.people, { id: newId(), name: add.trim() }] }); setAdd("") }}>
        <label className="field" style={{ flex: 1 }}><span>{t("Add a person")}</span><input value={add} maxLength={40} onChange={(e) => setAdd(e.target.value)} /></label>
        <button className="go" style={{ width: "auto", padding: "0 20px" }} disabled={!add.trim()}>{t("Add")}</button>
      </form>
      {g.holder ? (
        <label className="field"><span>{fest ? t("Who looks after the account?") : t("Who holds the pot?")}</span><select value={g.holder} onChange={(e) => put({ holder: e.target.value })}>{g.people.filter((p) => !p.left || p.id === g.holder).map((p) => <option key={p.id} value={p.id}>{nameOf(g)(p.id)}</option>)}</select></label>
      ) : (
        <button className="go calm" onClick={() => put({ holder: ME })}>{t("Start a common pot")}</button>
      )}
      {fest && (
        <>
          <Rupees label={t("Each person gives every month")} value={monthly} onChange={setMonthly} />
          {toPaise(monthly) !== (g.monthly ?? 0) && <button className="go" onClick={() => put({ monthly: toPaise(monthly) })}>{t("Save amount")}</button>}
          <label className="field"><span>{t("Collecting until")}</span><select value={g.to} onChange={(e) => put({ to: e.target.value })}>{Array.from({ length: 36 }, (_, i) => addMonths(g.from!, i)).map((m) => <option key={m} value={m}>{monthName(m, true)}</option>)}</select></label>
          <h2>{t("Limits for each item")}</h2>
          <ul className="list">{(g.budgets ?? []).map((b) => <li className="item" key={b.item}><span>{b.item}<small>{money(b.amount)}</small></span><button style={{ fontWeight: 600 }} onClick={() => put({ budgets: g.budgets!.filter((x) => x !== b) })}>{t("Remove")}</button></li>)}</ul>
          <form onSubmit={(e) => { e.preventDefault(); put({ budgets: [...(g.budgets ?? []).filter((b) => b.item.toLowerCase() !== item.trim().toLowerCase()), { item: item.trim(), amount: toPaise(limit) }] }); setItem(""); setLimit("") }}>
            <label className="field"><span>{t("Item")}</span><input value={item} maxLength={60} onChange={(e) => setItem(e.target.value)} placeholder={t("Pandal")} /></label>
            <Rupees label={t("Limit")} value={limit} onChange={setLimit} />
            <button className="go calm" disabled={!item.trim() || !toPaise(limit)}>{t("Add limit")}</button>
          </form>
        </>
      )}
      {g.repeats.length > 0 && (
        <>
          <h2>{t("Every month")}</h2>
          <ul className="list">{g.repeats.map((r) => <li className="item" key={r.id}><span>{r.what}<small>{t("{0}, {1} paid, day {2}", [money(r.amount), nameOf(g)(r.by), r.day])}</small></span><button style={{ fontWeight: 600 }} onClick={() => { put({ repeats: g.repeats.filter((x) => x.id !== r.id) }); say(t("{0} will stop", [r.what]), () => put({ repeats: g.repeats })) }}>{t("Stop")}</button></li>)}</ul>
        </>
      )}
      <button className="go calm" onClick={() => put({ closed: !g.closed || undefined })}>{g.closed ? t("Open it again") : t("Close this group")}</button>
      </>}
      {g.shared && <button className="go calm" onClick={() => go(`history-${g.id}`)}>{t("Who changed what")}</button>}
      {g.shared && boss && g.shared.members.filter((m) => m.role === "manager").length > 1 && <button className="go calm" onClick={leave}>{t("Leave this group")}</button>}
      <button className="go risk" onClick={() => setAsk(true)}>{boss ? t("Delete this group") : t("Leave this group")}</button>
      {going && <Ask text={t("Mark {0} as left? Their entries stay. Monthly bills stop counting them.", [nameOf(g)(going)])} yes={t("Mark as left")} onYes={() => { put(setLeft(g, going, true)); setGoing("") }} onNo={() => setGoing("")} />}
      {ask && <Ask text={!boss ? t("Leave {0}? Your entries stay for the others, and your share stays in your own spending.", [g.name]) : g.shared ? t("Delete {0} for everyone? A manager can bring it back for 30 days, under You.", [g.name]) : t("Delete {0} and its {1} lines? Your share also leaves your own spending.", [g.name, mine.length])} yes={boss ? t("Delete group") : t("Leave this group")} risk onYes={erase} onNo={() => setAsk(false)} />}
    </Panel>
  )
}

export function GroupPage({ id }: { id: string }) {
  const { data, today, money, save, say, back } = useGalla()
  const g = data.groups.find((x) => x.id === id)
  const now = today.slice(0, 7)
  const [month, setMonth] = useState(now)
  const [sheet, setSheet] = useState<Draft | "settings" | "invite" | "share" | "done" | null>(null)
  const [owner, setOwner] = useState("")
  const [drawing, setDrawing] = useState(false)
  useBackCloses(sheet !== null, () => setSheet(null))
  const { ready, account, again } = useAccount()
  // The plus button at the bottom adds to the group that is open.
  useEffect(() => {
    const add = () => !g?.closed && setSheet((x) => x ?? {})
    addEventListener("galla-add", add)
    return () => removeEventListener("galla-add", add)
  }, [g?.closed])
  if (!g) return <main className="view plain"><button className="back" onClick={back}>{t("Back")}</button><p>{t("This group is not on this phone.")}</p></main>

  const k = ledger(g, data.lines), name = nameOf(g), fest = g.type === "fest"
  const plain = (p: number) => (!p ? "–" : money(p).replace("₹", ""))
  const page = k.lines.filter((l) => g.type !== "flat" || l.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at)
  const spends = page.filter((l) => l.kind === "spend")
  const shown = g.people.filter((p) => !p.left || k.balance[p.id] || k.gave[p.id] || k.owed[p.id] || spends.some((l) => l.by === p.id))
  const first = k.lines.reduce((a, l) => (l.date < a ? l.date : a), today).slice(0, 7)
  const line = (l: Line) => (
    <li key={l.id} className={Date.now() - l.at < 1500 ? "fresh" : ""}>
      <button className="item" onClick={() => (canEdit(g, l) ? setSheet(l) : say(t("Only the person who added this, or a manager, can change it.")))}>
        <span>{l.kind === "give" ? t("{0} gave", [name(l.by)]) : l.kind === "pay" ? t("{0} to {1}", [name(l.by), you(name(l.to!))]) : l.what}<small>{dayName(l.date, today)}{l.kind === "spend" ? t(", {0} paid", [you(name(l.by))]) : `, ${l.month ? monthName(l.month) : t(l.what).toLowerCase()}`}{l.split && Object.keys(l.split).length < g.people.filter((p) => !p.left).length && t(", for {0}", [Object.keys(l.split).map((x) => you(name(x))).join(", ")])}</small></span>
        <b>{money(l.amount)}</b>
      </button>
    </li>
  )
  const settle = async (by: string, to: string, amount: number) => {
    const l: Line = { id: newId(), gid: g.id, date: today, at: Date.now(), kind: "pay", amount, by, to, what: fest ? "Repaid" : "Paid back" }
    if (await save({ put: [["lines", l]] })) say(t("{0} settled", [money(amount)]), () => save({ del: [["lines", l.id]] }))
  }
  const share = async () => {
    setDrawing(true)
    try {
      const pic = await drawSheet(sheetFor(g, data.lines, today, owner.trim() || t("Me"), g.type === "flat" ? month : undefined))
      // Save first: going back at the same moment can cancel the download.
      if (await saveFile(`${g.name.replace(/[^\p{L}\p{N}]+/gu, "-") || "galla"}.png`, pic, "image/png")) setSheet((x) => (x === "share" ? "done" : x))
    } catch {
      say(t("The picture could not be made. Please try again."))
      history.back()
    } finally {
      setDrawing(false)
    }
  }
  const boss = canManage(g)
  const late = fest ? pending(g, data.lines, now) : []

  return (
    <>
      <main className="view plain" inert={sheet !== null}>
        <div className="row"><button className="back" onClick={back}>{t("Back")}</button><button style={{ fontWeight: 600 }} onClick={() => setSheet("settings")}>{t("Settings")}</button></div>
        <h1>{g.name}</h1>
        <p className="soft" style={{ marginTop: 4 }}>{g.people.filter((p) => !p.left).length === 1 ? t("Only you so far.") : t("{0}{1} people.", [g.closed ? t("Closed. ") : "", g.people.filter((p) => !p.left).length])}{" "}{fest ? t("{0} given, {1} spent", [money(k.collected), money(k.spent)]) : <GroupStatus g={g} />}</p>

        {(fest || g.holder) && (
          <div className="card fill" style={{ marginTop: 12 }}>
            <span>{fest ? t("Really left") : t("Left in the pot")}<strong className="num" style={{ fontSize: 34, fontWeight: 750 }}>{money(fest ? k.left : k.account)}</strong>{fest ? t("{0} in the account{1}{2}", [money(k.account), k.toRepay ? t(", {0} still to repay", [money(k.toRepay)]) : "", k.holding ? t(", {0} with family", [money(k.holding)]) : ""]) : t("{0} holding it", [g.holder === ME ? t("You are") : t("{0} is", [name(g.holder!)])])}</span>
          </div>
        )}
        {k.account < 0 && <p className="bad" style={{ marginTop: 8 }}>{t("More has gone out than came in. Check for a missing contribution.")}</p>}
        {g.shared && account && again && <button className="card key warn" onClick={() => signIn(`/#group-${g.id}`)}><span>{t("Not updating on this phone")}<strong>{t("Sign in again")}</strong></span></button>}
        {!g.closed && <button className="go" onClick={() => setSheet({})}>{t("Add to {0}", [g.name])}</button>}
        <div className="pair">
          {ready && boss && !g.closed && <button className="go calm" onClick={() => setSheet("invite")}>{t("Invite people")}</button>}
          <button className="go calm" onClick={() => setSheet("share")}>{t("Send a summary")}</button>
        </div>

        {fest ? (
          <>
            {k.toRepay > 0 && (
              <>
                <h2>{t("To repay, {0}", [money(k.toRepay)])}</h2>
                <ul className="list">
                  {g.people.filter((p) => k.owed[p.id] > 0).map((p) => (
                    <li className="item" key={p.id}><span>{name(p.id)}<small>{t("{0} from {1} own pocket", [money(k.owed[p.id]), p.id === ME ? t("your") : t("their")])}</small></span><button className="pill" hidden={!boss} disabled={k.account < k.owed[p.id]} onClick={() => settle(FUND, p.id, k.owed[p.id])}>{t("Mark as repaid")}</button></li>
                  ))}
                </ul>
                <small className="soft">{t("{0}For part of it, press Add, then Repaid.", [g.people.some((p) => k.owed[p.id] > k.account) ? t("The account does not have enough for every repayment yet. ") : ""])}</small>
              </>
            )}
            {(g.budgets ?? []).length > 0 && (
              <>
                <h2>{t("Limits")}</h2>
                {g.budgets!.map((b) => {
                  const used = k.lines.reduce((a, l) => a + (l.kind === "spend" && limitFor(g, l.what) === b ? l.amount : 0), 0)
                  return <div key={b.item} style={{ marginTop: 10 }}><div className="row num"><span>{b.item}</span><span className={used > b.amount ? "bad" : "soft"}>{used > b.amount ? t("{0} over", [money(used - b.amount)]) : t("{0} of {1}", [money(used), money(b.amount)])}</span></div><div className="meter"><i style={{ width: `${Math.min(100, (used / b.amount) * 100)}%`, background: used > b.amount ? "var(--bad)" : "var(--act)" }} /></div></div>
                })}
              </>
            )}
            <h2>{t("Who has given")}</h2>
            {g.monthly && boss ? <p className="soft"><small>{t("Tap an empty box when {0} comes in.{1}", [money(g.monthly), late.length > 0 && t(" {0} {1} behind.", [late.length, late.length === 1 ? t("person is") : t("people are")])])}</small></p> : null}
            <div className="grid">
              <table>
                <thead><tr><th scope="col">{t("Name")}</th>{monthsOf(g).map((m) => <th key={m} scope="col">{monthName(m)}</th>)}<th scope="col">{t("Total")}</th></tr></thead>
                <tbody>
                  {g.people.filter((p) => !p.left || k.gave[p.id]).map((p) => (
                    <tr key={p.id}>
                      <th scope="row">{name(p.id)}</th>
                      {monthsOf(g).map((m) => {
                        const gifts = k.lines.filter((l) => l.kind === "give" && l.by === p.id && l.month === m)
                        const sum = gifts.reduce((a, l) => a + l.amount, 0)
                        return (
                          <td key={m}>
                            <button aria-label={`${name(p.id)}, ${monthName(m, true)}, ${sum ? money(sum) : t("nothing yet")}`} className={sum ? (sum >= (g.monthly ?? 0) ? "full" : "part") : m <= now && g.monthly ? "due" : ""}
                              disabled={!boss} onClick={async () => {
                                if (sum && sum < (g.monthly ?? 0)) return setSheet({ kind: "give", by: p.id, month: m, amount: g.monthly! - sum })
                                if (sum || !g.monthly || p.left) return setSheet(gifts[0] ?? { kind: "give", by: p.id, month: m })
                                const l: Line = { id: newId(), gid: g.id, date: today, at: Date.now(), kind: "give", amount: g.monthly, by: p.id, what: monthName(m), month: m }
                                if (await save({ put: [["lines", l]] })) say(t("{0} gave {1} for {2}", [name(p.id), money(l.amount), monthName(m)]), () => save({ del: [["lines", l.id]] }))
                              }}>
                              {sum && data.settings.hide ? "•" : sum ? (sum % 100000 === 0 ? `${sum / 100000}k` : Math.round(sum / 100)).toLocaleString() : ""}
                            </button>
                          </td>
                        )
                      })}
                      <td className="num"><b>{plain(k.gave[p.id])}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            {g.type === "flat" && (
              <div className="row" style={{ marginTop: 16 }}>
                <button disabled={month <= first} onClick={() => setMonth(addMonths(month, -1))} aria-label={t("Month before")} className="pill">{t("Before")}</button><b>{monthName(month, true)}</b>
                <button disabled={month >= now} onClick={() => setMonth(addMonths(month, 1))} aria-label={t("Month after")} className="pill">{t("After")}</button>
              </div>
            )}
            {k.spent > 0 && (
              <>
                <h2>{t("Who paid what")}</h2>
                <ul className="list">
                  {shown.map((p) => {
                    const paid = k.paid[p.id] + k.gave[p.id], part = k.share[p.id], b = k.balance[p.id] // all months, so that it adds up to the balance
                    return <li className="item" key={p.id}><span>{name(p.id)}<small>{t("Paid {0}, share {1}", [money(paid), money(part)])}</small></span><b className={b > 0 ? "in" : b < 0 ? "bad" : "soft"}>{!b ? t("Settled") : b > 0 ? t("gets {0}", [money(b)]) : t("owes {0}", [money(-b)])}</b></li>
                  })}
                </ul>
                {g.holder && k.account > 0 && <small className="soft">{t("Whoever holds the pot owes what is in it.")}</small>}
              </>
            )}
            {k.lines.length > 0 && (
              <>
                <h2>{t("Settle up")}</h2>
                <ul className="list">
                  {k.pays.map((p) => <li className="item" key={p.from + p.to}><span>{payLine(name(p.from), name(p.to), t("You"))}<small>{money(p.amount)}</small></span><button className="pill" onClick={() => settle(p.from, p.to, p.amount)}>{t("Mark as paid")}</button></li>)}
                  {!k.pays.length && <li className="item"><b>{t("All settled. Nobody owes anything")}</b></li>}
                </ul>
                {k.pays.length > 0 && <small className="soft">{t("Paid only part? Press Add, then Paid back.")}</small>}
              </>
            )}
          </>
        )}
        <h2>{t("Every line")}</h2>
        <ul className="list">{page.map(line)}{!page.length && <li className="item soft">{k.lines.length ? t("Nothing this month") : fest ? t("Nothing yet. Start with who has given") : t("Nothing yet. Add the first expense")}</li>}</ul>
      </main>
      {sheet === "settings" ? <Settings g={g} /> : sheet === "invite" ? (
        <Panel label={t("Invite people")} close={() => history.back()} head={<div className="row"><h1>{t("Invite people")}</h1><button autoFocus style={{ fontWeight: 600 }} onClick={() => history.back()}>{t("Close")}</button></div>}><Sharing g={g} /></Panel>
      ) : sheet === "share" || sheet === "done" ? (
        <Panel label={t("Share a summary picture")} onSubmit={(e) => { e.preventDefault(); share() }} close={() => history.back()} head={<div className="row"><h1>{t("Share a picture")}</h1><button type="button" style={{ fontWeight: 600 }} onClick={() => history.back()}>{t("Close")}</button></div>}>
          <p className="soft" style={{ marginTop: 8 }}>{t("It shows names and amounts to everyone you send it to.")}</p>
          <label className="field"><span>{t("Your name in the picture")}</span><input value={owner} maxLength={40} onChange={(e) => setOwner(e.target.value)} placeholder={t("Me")} /></label>
          <button className="go" disabled={drawing}>{drawing ? t("Making the picture") : sheet === "done" ? t("Make it again") : t("Make the picture")}</button>
          {sheet === "done" && <><p role="status" style={{ marginTop: 12 }}>{t("Your picture is ready to send.")}</p><button type="button" className="go calm" onClick={() => history.back()}>{t("Done")}</button></>}
        </Panel>
      ) : sheet && <LineSheet g={g} start={sheet} />}
    </>
  )
}
