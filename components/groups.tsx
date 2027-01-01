"use client"

import { useState } from "react"
import { inr, newId, toPaise } from "@/lib/galla"
import { addMonths, ledger, shares } from "@/lib/groups"
import { drawSheet, monthName, monthsOf, pending, sheetFor } from "@/lib/picture"
import { FUND, ME, type Group, type Line, type Repeat } from "@/lib/types"
import { useBackCloses, useGalla } from "./state"
import { Ask, Back, dayName, Rupees } from "./ui"
import { saveFile } from "./you"

const TYPES: [Group["type"], string, string][] = [
  ["trip", "Trip", "A few days together, then settle"],
  ["flat", "Flat", "Rent and bills, month after month"],
  ["fest", "Festival", "Everyone gives to a fund, the fund pays"],
]
const nameOf = (g: Group) => (id: string) => (id === FUND ? (g.type === "fest" ? "Fund" : "Pot") : (g.people.find((p) => p.id === id)?.name ?? "?"))
const pays = (who: string) => (who === "You" ? "You pay" : `${who} pays`)
const you = (who: string) => (who === "You" ? "you" : who)

export function GroupStatus({ g }: { g: Group }) {
  const { data, money } = useGalla()
  const k = ledger(g, data.lines)
  if (g.type === "fest") return <>{money(k.left)} really left{k.owed[ME] > 0 && `, ${money(k.owed[ME])} to come back to you`}</>
  const b = k.balance[ME]
  return <>{!b ? "You are settled" : b > 0 ? `You get back ${money(b)}` : `You owe ${money(-b)}`}</>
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
  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    const fest = type === "fest"
    const g: Group = {
      id: newId(), name: name.trim(), type, people: [{ id: ME, name: "You" }, ...names.map((n) => ({ id: newId(), name: n }))], repeats: [], at: Date.now(),
      ...((fest || pot) && { holder: ME }), ...(fest && { monthly: toPaise(monthly), from: now, to }),
    }
    if (await save({ put: [["groups", g]] })) location.replace(`#group-${g.id}`)
  }
  return (
    <main className="view plain">
      <Back title="Share with others" />
      <form onSubmit={create}>
        <div style={{ marginTop: 12 }} role="group" aria-label="What is it?">
          {TYPES.map(([t, n, about]) => (
            <button type="button" key={t} className={`card${type === t ? " fill" : ""}`} aria-pressed={type === t} style={type === t ? undefined : { borderColor: "var(--line)" }} onClick={() => setType(t)}>
              <span><strong>{n}</strong>{about}</span>
            </button>
          ))}
        </div>
        <label className="field"><span>Name</span><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={{ trip: "Goa", flat: "Our flat", fest: "Durga Puja" }[type]} /></label>
        <label className="field"><span>Who else is in it?</span><textarea rows={3} value={who} onChange={(e) => setWho(e.target.value)} placeholder="Ram, Anu, Sam" /><small className="soft">{names.length ? `You and ${names.length} other${names.length > 1 ? "s" : ""}` : "Names with a comma between them. They do not need the app"}</small></label>
        {type === "fest" ? (
          <>
            <Rupees label="Each person gives every month" value={monthly} onChange={setMonthly} hint="Leave empty if people give what they like" />
            <label className="field"><span>Collecting until</span><select value={to} onChange={(e) => setTo(e.target.value)}>{Array.from({ length: 24 }, (_, i) => addMonths(now, i)).map((m) => <option key={m} value={m}>{monthName(m, true)}</option>)}</select></label>
          </>
        ) : (
          <label className="check" style={{ marginTop: 8 }}><span>We also keep a common pot</span><input type="checkbox" checked={pot} onChange={(e) => setPot(e.target.checked)} /></label>
        )}
        <button className="go" disabled={!name.trim() || !names.length}>Start</button>
      </form>
    </main>
  )
}

type Draft = Partial<Line> & { repeat?: boolean }

function LineSheet({ g, start }: { g: Group; start: Draft }) {
  const { data, today, save, say, money } = useGalla()
  const old = start.id ? (start as Line) : null
  const fest = g.type === "fest"
  const active = g.people.filter((p) => !p.left || p.id === old?.by || p.id === old?.to || (old?.split && p.id in old.split))
  const name = nameOf(g)
  const k = ledger(g, data.lines)
  const close = () => history.back()

  const [kind, setKind] = useState<Line["kind"]>(start.kind ?? "spend")
  const [text, setText] = useState(start.amount ? String(start.amount / 100) : "")
  const [what, setWhat] = useState(start.what ?? "")
  const [by, setBy] = useState(start.by ?? ME)
  const [to, setTo] = useState(start.to ?? (fest ? ME : active.find((p) => p.id !== ME)!.id))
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
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (repeat && kind === "spend") {
      // The first line is added at once if its day has come, and by itself every month after.
      const r: Repeat = { id: newId(), what: what.trim(), amount, by, split, day: Number(date.slice(8)), next: date.slice(0, 7) }
      close()
      if (await save({ put: [["groups", { ...g, repeats: [...g.repeats, r] }]] })) say(`${r.what} will add itself every month`)
      return
    }
    const l: Line = {
      id: old?.id ?? newId(), gid: g.id, at: old?.at ?? Date.now(), date, kind, amount, by,
      what: kind === "spend" ? what.trim() : kind === "give" ? (fest ? monthName(month) : "Into the pot") : fest && by === FUND ? "Repaid" : "Paid back",
      ...(kind === "pay" && { to }), ...(kind === "spend" && !fest && { split }), ...(kind === "give" && fest && { month }),
    }
    close()
    if (await save({ put: [["lines", l]] })) say(old ? "Changed" : `${money(amount)} added`, () => save(old ? { put: [["lines", old]] } : { del: [["lines", l.id]] }))
  }
  const remove = async () => {
    close()
    if (await save({ del: [["lines", old!.id]] })) say("Deleted", () => save({ put: [["lines", old!]] }))
  }
  const choose = (label: string, value: string, set: (v: string) => void, fund: boolean) => (
    <div className="field" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="chips wrap" style={{ margin: 0, padding: 0 }}>
        {[...(fund ? [{ id: FUND, name: fest ? "The fund" : "The pot" }] : []), ...active].map((p) => <button type="button" key={p.id} aria-pressed={value === p.id} onClick={() => set(p.id)}>{p.name}</button>)}
      </div>
    </div>
  )
  const kinds: [Line["kind"], string][] = fest ? [["spend", "Spent"], ["give", "Gave"], ["pay", "Repaid"]] : [["spend", "Spent"], ...(g.holder ? ([["give", "Into pot"]] as [Line["kind"], string][]) : []), ["pay", "Paid back"]]
  return (
    <form className="over" role="dialog" aria-modal="true" aria-label={old ? "Change line" : `Add to ${g.name}`} onSubmit={submit}>
      <div className="row">
        <div className="seg">{kinds.map(([v, n]) => <button type="button" key={v} aria-pressed={kind === v} onClick={() => pick(v)}>{n}</button>)}</div>
        <button type="button" style={{ fontWeight: 600 }} onClick={close}>Close</button>
      </div>
      <Rupees big label="Amount" value={text} onChange={setText} />
      {kind === "spend" && <label className="field"><span>What for?</span><input value={what} maxLength={60} list="items" onChange={(e) => setWhat(e.target.value)} placeholder={fest ? "Bananas" : g.type === "flat" ? "Electricity" : "Dinner"} /></label>}
      <datalist id="items">{[...new Set([...(g.budgets ?? []).map((b) => b.item), ...k.lines.filter((l) => l.kind === "spend").map((l) => l.what)])].map((x) => <option key={x} value={x} />)}</datalist>
      {choose(kind === "give" ? "Who gave it?" : "Who paid?", by, setBy, kind !== "give" && !!g.holder)}
      {empty && <p className="bad" role="alert" style={{ marginTop: 8 }}>Only {money(Math.max(0, inFund))} is in the {fest ? "fund" : "pot"}.</p>}
      {kind === "pay" && choose("To whom?", to, setTo, !!g.holder)}
      {kind === "pay" && by === to && <p className="bad" style={{ marginTop: 8 }}>Choose two different people.</p>}
      {kind === "give" && fest && <label className="field"><span>For the month of</span><select value={month} onChange={(e) => setMonth(e.target.value)}>{[...new Set([...monthsOf(g), month])].sort().map((m) => <option key={m} value={m}>{monthName(m, true)}</option>)}</select></label>}
      {kind === "spend" && fest && by !== FUND && amount > 0 && <p className="soft" style={{ marginTop: 10 }}>The fund will owe {you(name(by))} {money(amount)} until it is repaid.</p>}
      {kind === "spend" && !fest && (
        <div className="field">
          <span>Split between</span>
          <div className="seg" style={{ marginBottom: 8 }}><button type="button" aria-pressed={!exact} onClick={() => setExact(false)}>Equally</button><button type="button" aria-pressed={exact} onClick={() => setExact(true)}>Exact amounts</button></div>
          {exact ? (
            <>
              {active.map((p) => <label key={p.id} className="row" style={{ marginBottom: 6 }}><span>{p.name}</span><div className="rs" style={{ width: 150 }}><input className="num" inputMode="decimal" placeholder="0" value={parts[p.id] ?? ""} onChange={(e) => setParts({ ...parts, [p.id]: e.target.value.replace(/[^\d.,]/g, "").slice(0, 12) })} /></div></label>)}
              <small className={gap ? "bad" : "soft"} aria-live="polite">{!amount ? "Enter the amount first" : gap > 0 ? `${inr(gap)} still to share out` : gap < 0 ? `${inr(-gap)} too much` : "Adds up"}</small>
            </>
          ) : (
            <>
              <div className="chips wrap" style={{ margin: 0, padding: 0 }}>{active.map((p) => <button type="button" key={p.id} aria-pressed={who.includes(p.id)} onClick={() => setWho(who.includes(p.id) ? who.filter((x) => x !== p.id) : [...who, p.id])}>{p.name}</button>)}</div>
              {amount > 0 && who.length > 0 && <small className="soft">{inr(Object.values(shares(amount, split))[0])} each</small>}
            </>
          )}
        </div>
      )}
      {kind === "spend" && g.type === "flat" && !old && (
        <label className="check" style={{ marginTop: 6 }}><span>Add this every month<br /><small className="soft">If it is also in your own Bills, delete it there so it counts once</small></span><input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} /></label>
      )}
      <label className="field"><span>{repeat ? "First time" : "Date"}</span><input type="date" value={date} max={repeat ? undefined : today} onChange={(e) => e.target.value && (repeat || e.target.value <= today) && setDate(e.target.value)} /></label>
      <button className="go" disabled={!ok}>Save</button>
      {old && <button type="button" className="go risk" onClick={remove}>Delete this line</button>}
    </form>
  )
}

function Settings({ g }: { g: Group }) {
  const { data, save, say, go, money } = useGalla()
  const [name, setName] = useState(g.name)
  const [add, setAdd] = useState("")
  const [ask, setAsk] = useState(false)
  const [item, setItem] = useState("")
  const [limit, setLimit] = useState("")
  const [monthly, setMonthly] = useState(g.monthly ? String(g.monthly / 100) : "")
  const put = (x: Partial<Group>) => save({ put: [["groups", { ...g, ...x }]] })
  const mine = data.lines.filter((l) => l.gid === g.id)
  const used = (id: string) => g.holder === id || g.repeats.some((r) => r.by === id || id in r.split) || mine.some((l) => l.by === id || l.to === id || (l.split && id in l.split))
  const out = (id: string) => put({ people: used(id) ? g.people.map((p) => (p.id === id ? { ...p, left: !p.left || undefined } : p)) : g.people.filter((p) => p.id !== id) })
  const erase = async () => {
    setAsk(false)
    history.back()
    setTimeout(() => go("home"), 60)
    if (await save({ del: [["groups", g.id], ...mine.map((l) => ["lines", l.id] as ["lines", string])] })) say(`${g.name} deleted`, () => save({ put: [["groups", g], ...mine.map((l) => ["lines", l] as ["lines", Line])] }))
  }
  const fest = g.type === "fest"
  return (
    <div className="over" role="dialog" aria-modal="true" aria-label={`${g.name} settings`}>
      <div className="row"><h1>Settings</h1><button autoFocus style={{ fontWeight: 600 }} onClick={() => history.back()}>Close</button></div>
      <label className="field"><span>Name</span><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== g.name && put({ name: name.trim() })} /></label>
      <h2>People</h2>
      <ul className="list">
        {g.people.map((p) => (
          <li className="item" key={p.id}><span>{p.name}{p.left && <small>Left the group</small>}</span>{p.id !== ME && p.id !== g.holder && <button style={{ fontWeight: 600 }} onClick={() => out(p.id)}>{p.left ? "Bring back" : used(p.id) ? "Has left" : "Remove"}</button>}</li>
        ))}
      </ul>
      <form className="row" style={{ alignItems: "flex-end" }} onSubmit={(e) => { e.preventDefault(); if (add.trim()) put({ people: [...g.people, { id: newId(), name: add.trim() }] }); setAdd("") }}>
        <label className="field" style={{ flex: 1 }}><span>Add a person</span><input value={add} maxLength={40} onChange={(e) => setAdd(e.target.value)} /></label>
        <button className="go" style={{ width: "auto", padding: "0 20px" }} disabled={!add.trim()}>Add</button>
      </form>
      {g.holder ? (
        <label className="field"><span>{fest ? "Who looks after the account?" : "Who holds the pot?"}</span><select value={g.holder} onChange={(e) => put({ holder: e.target.value })}>{g.people.filter((p) => !p.left || p.id === g.holder).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      ) : (
        <button className="go calm" onClick={() => put({ holder: ME })}>Start a common pot</button>
      )}
      {fest && (
        <>
          <Rupees label="Each person gives every month" value={monthly} onChange={setMonthly} />
          {toPaise(monthly) !== (g.monthly ?? 0) && <button className="go" onClick={() => put({ monthly: toPaise(monthly) })}>Save amount</button>}
          <label className="field"><span>Collecting until</span><select value={g.to} onChange={(e) => put({ to: e.target.value })}>{Array.from({ length: 36 }, (_, i) => addMonths(g.from!, i)).map((m) => <option key={m} value={m}>{monthName(m, true)}</option>)}</select></label>
          <h2>Limits for each item</h2>
          <ul className="list">{(g.budgets ?? []).map((b) => <li className="item" key={b.item}><span>{b.item}<small>{money(b.amount)}</small></span><button style={{ fontWeight: 600 }} onClick={() => put({ budgets: g.budgets!.filter((x) => x !== b) })}>Remove</button></li>)}</ul>
          <form onSubmit={(e) => { e.preventDefault(); put({ budgets: [...(g.budgets ?? []).filter((b) => b.item.toLowerCase() !== item.trim().toLowerCase()), { item: item.trim(), amount: toPaise(limit) }] }); setItem(""); setLimit("") }}>
            <label className="field"><span>Item</span><input value={item} maxLength={60} onChange={(e) => setItem(e.target.value)} placeholder="Pandal" /></label>
            <Rupees label="Limit" value={limit} onChange={setLimit} />
            <button className="go calm" disabled={!item.trim() || !toPaise(limit)}>Add limit</button>
          </form>
        </>
      )}
      {g.repeats.length > 0 && (
        <>
          <h2>Every month</h2>
          <ul className="list">{g.repeats.map((r) => <li className="item" key={r.id}><span>{r.what}<small>{money(r.amount)}, {nameOf(g)(r.by)} paid, day {r.day}</small></span><button style={{ fontWeight: 600 }} onClick={() => { put({ repeats: g.repeats.filter((x) => x.id !== r.id) }); say(`${r.what} will stop`, () => put({ repeats: g.repeats })) }}>Stop</button></li>)}</ul>
        </>
      )}
      <button className="go calm" onClick={() => put({ closed: !g.closed || undefined })}>{g.closed ? "Open it again" : "Close this group"}</button>
      <button className="go risk" onClick={() => setAsk(true)}>Delete this group</button>
      {ask && <Ask text={`Delete ${g.name} and its ${mine.length} lines? Your share also leaves your own spending.`} yes="Delete group" risk onYes={erase} onNo={() => setAsk(false)} />}
    </div>
  )
}

export function GroupPage({ id }: { id: string }) {
  const { data, today, money, save, say, back } = useGalla()
  const g = data.groups.find((x) => x.id === id)
  const now = today.slice(0, 7)
  const [month, setMonth] = useState(now)
  const [sheet, setSheet] = useState<Draft | "settings" | "share" | "done" | null>(null)
  const [owner, setOwner] = useState("")
  const [drawing, setDrawing] = useState(false)
  useBackCloses(sheet !== null, () => setSheet(null))
  if (!g) return <main className="view plain"><button className="back" onClick={back}>Back</button><p>This group is not on this phone.</p></main>

  const k = ledger(g, data.lines), name = nameOf(g), fest = g.type === "fest"
  const plain = (p: number) => (!p ? "–" : money(p).replace("₹", ""))
  const page = k.lines.filter((l) => g.type !== "flat" || l.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at)
  const spends = page.filter((l) => l.kind === "spend")
  const shown = g.people.filter((p) => !p.left || k.balance[p.id] || k.gave[p.id] || k.owed[p.id] || spends.some((l) => l.by === p.id))
  const first = k.lines.reduce((a, l) => (l.date < a ? l.date : a), today).slice(0, 7)
  const line = (l: Line) => (
    <li key={l.id} className={Date.now() - l.at < 1500 ? "fresh" : ""}>
      <button className="item" onClick={() => setSheet(l)}>
        <span>{l.kind === "give" ? `${name(l.by)} gave` : l.kind === "pay" ? `${name(l.by)} to ${you(name(l.to!))}` : l.what}<small>{dayName(l.date, today)}{l.kind === "spend" ? `, ${you(name(l.by))} paid` : `, ${l.what.toLowerCase()}`}{l.split && Object.keys(l.split).length < g.people.filter((p) => !p.left).length && `, for ${Object.keys(l.split).map((x) => you(name(x))).join(", ")}`}</small></span>
        <b>{money(l.amount)}</b>
      </button>
    </li>
  )
  const settle = async (by: string, to: string, amount: number) => {
    const l: Line = { id: newId(), gid: g.id, date: today, at: Date.now(), kind: "pay", amount, by, to, what: fest ? "Repaid" : "Paid back" }
    if (await save({ put: [["lines", l]] })) say(`${money(amount)} settled`, () => save({ del: [["lines", l.id]] }))
  }
  const share = async () => {
    setDrawing(true)
    try {
      const pic = await drawSheet(sheetFor(g, data.lines, today, owner.trim() || "Me", g.type === "flat" ? month : undefined))
      // Save first: going back at the same moment can cancel the download.
      if (await saveFile(`${g.name.replace(/[^\p{L}\p{N}]+/gu, "-") || "galla"}.png`, pic, "image/png")) setSheet((x) => (x === "share" ? "done" : x))
    } catch {
      say("The picture could not be made. Please try again.")
      history.back()
    } finally {
      setDrawing(false)
    }
  }
  const late = fest ? pending(g, data.lines, now) : []

  return (
    <>
      <main className="view plain" inert={sheet !== null}>
        <div className="row"><button className="back" onClick={back}>Back</button><button style={{ fontWeight: 600 }} onClick={() => setSheet("settings")}>Settings</button></div>
        <h1>{g.name}</h1>
        <p className="soft" style={{ marginTop: 4 }}>{g.closed ? "Closed. " : ""}{g.people.filter((p) => !p.left).length} people. {fest ? `${money(k.collected)} given, ${money(k.spent)} spent` : <GroupStatus g={g} />}</p>

        {(fest || g.holder) && (
          <div className="card fill" style={{ marginTop: 12 }}>
            <span>{fest ? "Really left" : "Left in the pot"}<strong className="num" style={{ fontSize: 34, fontWeight: 750 }}>{money(fest ? k.left : k.account)}</strong>{fest ? `${money(k.account)} in the account${k.toRepay ? `, ${money(k.toRepay)} still to repay` : ""}${k.holding ? `, ${money(k.holding)} with family` : ""}` : `${name(g.holder!) === "You" ? "You are" : `${name(g.holder!)} is`} holding it`}</span>
          </div>
        )}
        {k.account < 0 && <p className="bad" style={{ marginTop: 8 }}>More has gone out than came in. Check for a missing contribution.</p>}
        {!g.closed && <button className="go" onClick={() => setSheet({})}>Add to {g.name}</button>}
        <button className="go calm" onClick={() => setSheet("share")}>Share a summary picture</button>

        {fest ? (
          <>
            {k.toRepay > 0 && (
              <>
                <h2>To repay, {money(k.toRepay)}</h2>
                <ul className="list">
                  {g.people.filter((p) => k.owed[p.id] > 0).map((p) => (
                    <li className="item" key={p.id}><span>{p.name}<small>{money(k.owed[p.id])} from {p.id === ME ? "your" : "their"} own pocket</small></span><button className="pill" disabled={k.account < k.owed[p.id]} onClick={() => settle(FUND, p.id, k.owed[p.id])}>Settled</button></li>
                  ))}
                </ul>
                <small className="soft">{g.people.some((p) => k.owed[p.id] > k.account) ? "The account does not have enough for every repayment yet. " : ""}For part of it, press Add, then Repaid.</small>
              </>
            )}
            {(g.budgets ?? []).length > 0 && (
              <>
                <h2>Limits</h2>
                {g.budgets!.map((b) => {
                  const used = k.lines.reduce((a, l) => a + (l.kind === "spend" && l.what.trim().toLowerCase() === b.item.toLowerCase() ? l.amount : 0), 0)
                  return <div key={b.item} style={{ marginTop: 10 }}><div className="row num"><span>{b.item}</span><span className={used > b.amount ? "bad" : "soft"}>{used > b.amount ? `${money(used - b.amount)} over` : `${money(used)} of ${money(b.amount)}`}</span></div><div className="meter"><i style={{ width: `${Math.min(100, (used / b.amount) * 100)}%`, background: used > b.amount ? "var(--bad)" : "var(--act)" }} /></div></div>
                })}
              </>
            )}
            <h2>Who has given</h2>
            {g.monthly ? <p className="soft"><small>Tap an empty box when {inr(g.monthly)} comes in.{late.length > 0 && ` ${late.length} ${late.length === 1 ? "person is" : "people are"} behind.`}</small></p> : null}
            <div className="grid">
              <table>
                <thead><tr><th scope="col">Name</th>{monthsOf(g).map((m) => <th key={m} scope="col">{monthName(m)}</th>)}<th scope="col">Total</th></tr></thead>
                <tbody>
                  {g.people.filter((p) => !p.left || k.gave[p.id]).map((p) => (
                    <tr key={p.id}>
                      <th scope="row">{p.name}</th>
                      {monthsOf(g).map((m) => {
                        const gifts = k.lines.filter((l) => l.kind === "give" && l.by === p.id && l.month === m)
                        const sum = gifts.reduce((a, l) => a + l.amount, 0)
                        return (
                          <td key={m}>
                            <button aria-label={`${p.name}, ${monthName(m, true)}, ${sum ? money(sum) : "nothing yet"}`} className={sum ? (sum >= (g.monthly ?? 0) ? "full" : "part") : m <= now && g.monthly ? "due" : ""}
                              onClick={async () => {
                                if (sum || !g.monthly || p.left) return setSheet(gifts[0] ?? { kind: "give", by: p.id, month: m })
                                const l: Line = { id: newId(), gid: g.id, date: today, at: Date.now(), kind: "give", amount: g.monthly, by: p.id, what: monthName(m), month: m }
                                if (await save({ put: [["lines", l]] })) say(`${p.name} gave ${money(l.amount)} for ${monthName(m)}`, () => save({ del: [["lines", l.id]] }))
                              }}>
                              {sum ? (sum % 100000 === 0 ? `${sum / 100000}k` : Math.round(sum / 100)).toLocaleString() : ""}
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
                <button disabled={month <= first} onClick={() => setMonth(addMonths(month, -1))} aria-label="Month before" className="pill">Before</button><b>{monthName(month, true)}</b>
                <button disabled={month >= now} onClick={() => setMonth(addMonths(month, 1))} aria-label="Month after" className="pill">After</button>
              </div>
            )}
            {spends.length > 0 && (
              <div className="grid" style={{ marginTop: 14 }}>
                <table className="num">
                  <thead><tr><th scope="col">Who paid</th>{shown.map((p) => <th key={p.id} scope="col">{p.name}</th>)}{g.holder && <th scope="col">Pot</th>}</tr></thead>
                  <tbody>
                    {[...spends].reverse().map((l) => <tr key={l.id}><th scope="row">{l.what}</th>{[...shown.map((p) => p.id), ...(g.holder ? [FUND] : [])].map((x) => <td key={x} className={l.by === x ? "" : "none"}>{l.by === x ? plain(l.amount) : "–"}</td>)}</tr>)}
                    <tr className="sum"><th scope="row">Fair share</th>{shown.map((p) => <td key={p.id}>{plain(spends.reduce((a, l) => a + (shares(l.amount, l.split ?? {})[p.id] ?? 0), 0))}</td>)}{g.holder && <td />}</tr>
                    <tr className="sum"><th scope="row">{g.type === "flat" ? "Balance, all months" : "Balance"}</th>{shown.map((p) => <td key={p.id}><b>{plain(k.balance[p.id])}</b></td>)}{g.holder && <td />}</tr>
                  </tbody>
                </table>
              </div>
            )}
            {spends.length > 0 && <small className="soft">A minus sign means that person still has to pay.{g.holder && k.account > 0 && " Whoever holds the pot owes what is in it."}</small>}
            {k.lines.length > 0 && (
              <>
                <h2>Settle up</h2>
                <ul className="list">
                  {k.pays.map((p) => <li className="item" key={p.from + p.to}><span>{pays(name(p.from))} {you(name(p.to))}<small>{money(p.amount)}</small></span><button className="pill" onClick={() => settle(p.from, p.to, p.amount)}>Paid</button></li>)}
                  {!k.pays.length && <li className="item"><b>All settled. Nobody owes anything</b></li>}
                </ul>
                {k.pays.length > 0 && <small className="soft">Paid only part? Press Add, then Paid back.</small>}
              </>
            )}
          </>
        )}
        <h2>Every line</h2>
        <ul className="list">{page.map(line)}{!page.length && <li className="item soft">{k.lines.length ? "Nothing this month" : fest ? "Nothing yet. Start with who has given" : "Nothing yet. Add the first expense"}</li>}</ul>
      </main>
      {sheet === "settings" ? <Settings g={g} /> : sheet === "share" || sheet === "done" ? (
        <form className="over" role="dialog" aria-modal="true" aria-label="Share a summary picture" onSubmit={(e) => { e.preventDefault(); share() }}>
          <div className="row"><h1>Share a picture</h1><button type="button" style={{ fontWeight: 600 }} onClick={() => history.back()}>Close</button></div>
          <p className="soft" style={{ marginTop: 8 }}>It shows names and amounts to everyone you send it to.</p>
          <label className="field"><span>Your name in the picture</span><input value={owner} maxLength={40} onChange={(e) => setOwner(e.target.value)} placeholder="Me" /></label>
          <button className="go" disabled={drawing}>{drawing ? "Making the picture" : sheet === "done" ? "Make it again" : "Make the picture"}</button>
          {sheet === "done" && <><p role="status" style={{ marginTop: 12 }}>Your picture is ready to send.</p><button type="button" className="go calm" onClick={() => history.back()}>Done</button></>}
        </form>
      ) : sheet && <LineSheet g={g} start={sheet} />}
    </>
  )
}
