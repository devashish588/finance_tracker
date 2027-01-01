"use client"

import { useRef, useState } from "react"
import { newId, toPaise } from "@/lib/galla"
import type { Goal } from "@/lib/types"
import { useGalla } from "./state"
import { Ask, PotArt, reduced, Rupees } from "./ui"

const SHARDS: [string, number, number][] = [
  ["0 0,48% 0,52% 48%,0 34%", -70, -50], ["48% 0,100% 0,100% 30%,52% 48%", 74, -58], ["0 34%,52% 48%,30% 74%,0 70%", -96, 8], ["100% 30%,100% 72%,66% 66%,52% 48%", 98, 0],
  ["0 70%,30% 74%,44% 100%,0 100%", -62, 58], ["30% 74%,52% 48%,66% 66%,44% 100%", 4, 74], ["66% 66%,100% 72%,100% 100%,44% 100%", 70, 62],
]
/** Smashes the pot drawn inside `el`. */
function smash(el: HTMLElement) {
  const art = el.firstElementChild!
  for (const [shape, x, y] of SHARDS) {
    const q = document.createElement("div")
    q.className = "shard"
    q.style.clipPath = `polygon(${shape})`
    q.append(art.cloneNode(true))
    el.append(q)
    q.animate(
      [{ transform: "none" }, { transform: `translate(${x}px,${y - 30}px) rotate(${x}deg)`, opacity: 1, offset: 0.5, easing: "ease-in" }, { transform: `translate(${x * 1.3}px,${y + 130}px) rotate(${x * 2}deg)`, opacity: 0 }],
      { duration: 1100, easing: "cubic-bezier(.1,.8,.4,1)", fill: "forwards" },
    ).onfinish = () => q.remove()
  }
  for (let i = 0; i < 16; i++) {
    const c = document.createElement("i"), x = (Math.random() - 0.5) * 190, y = -50 - Math.random() * 90
    c.className = "coin"
    el.append(c)
    c.animate(
      [{ transform: "translate(0,60px) scale(.6)" }, { transform: `translate(${x * 0.6}px,${y}px)`, offset: 0.4, easing: "cubic-bezier(.5,0,1,.6)" }, { transform: `translate(${x}px,170px)`, opacity: 1, offset: 0.9 }, { transform: `translate(${x}px,175px)`, opacity: 0 }],
      { duration: 900 + Math.random() * 400, easing: "cubic-bezier(.2,.8,.6,1)", fill: "forwards" },
    ).onfinish = () => c.remove()
  }
}

function GoalRow({ g }: { g: Goal }) {
  const { data, save, money, edit, say } = useGalla()
  const box = useRef<HTMLDivElement>(null)
  const [ask, setAsk] = useState(false)
  const mine = data.entries.filter((e) => e.goalId === g.id)
  const saved = g.start + mine.reduce((a, e) => a + e.amount, 0)
  const full = saved >= g.target
  const crack = () => {
    if (!reduced()) smash(box.current!)
    save({ put: [["goals", { ...g, done: true }]] })
  }
  const remove = async () => {
    setAsk(false)
    if (await save({ del: [["goals", g.id], ...mine.map((e) => ["entries", e.id] as ["entries", string])] })) say("Goal deleted", () => save({ put: [["goals", g], ...mine.map((e) => ["entries", e] as ["entries", typeof e])] }))
  }
  return (
    <li className="goal">
      <div className="gp" ref={box}>
        <div style={{ height: "100%", visibility: g.done ? "hidden" : "visible" }}><PotArt level={Math.min(1, saved / g.target)} id={`p-${g.id}`} /></div>
      </div>
      <div>
        <b>{g.name}</b>
        <div className="num" style={{ fontSize: 26, fontWeight: 750 }}>{money(saved)}</div>
        <small className="soft">{g.done ? "Yours to spend. Enjoy it" : full ? "Full. You did it" : `of ${money(g.target)}, ${money(g.target - saved)} to go`}</small>
        {!g.done && <button className="go" style={{ marginTop: 8 }} onClick={() => (full ? crack() : edit({ kind: "save", goalId: g.id }))}>{full ? "Break the pot" : "Put money in"}</button>}
        <button className="soft" style={{ width: "100%" }} onClick={() => setAsk(true)}>Delete</button>
      </div>
      {ask && <Ask text={`Delete “${g.name}” and its ${mine.length} saving entries?`} yes="Delete goal" risk onYes={remove} onNo={() => setAsk(false)} />}
    </li>
  )
}

export function Goals() {
  const { data, save } = useGalla()
  const [open, setOpen] = useState(!data.goals.length)
  const [name, setName] = useState("")
  const [target, setTarget] = useState("")
  const [have, setHave] = useState("")
  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!(await save({ put: [["goals", { id: newId(), name: name.trim(), target: toPaise(target), start: toPaise(have) }]] }))) return
    setOpen(false)
    setName("")
    setTarget("")
    setHave("")
  }
  return (
    <main className="view plain">
      <h1>Goals</h1>
      <p className="soft">Every goal gets its own pot. Fill it, then break it.</p>
      <ul style={{ marginTop: 14 }}>{[...data.goals].sort((a, b) => Number(!!a.done) - Number(!!b.done)).map((g) => <GoalRow key={g.id} g={g} />)}</ul>
      {open ? (
        <form onSubmit={add}>
          <label className="field"><span>What are you saving for?</span><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="New phone" /></label>
          <Rupees label="How much does it need?" value={target} onChange={setTarget} />
          <Rupees label="Already saved, if any" value={have} onChange={setHave} />
          <button className="go" disabled={!name.trim() || !toPaise(target)}>Make the pot</button>
        </form>
      ) : (
        <button className="go calm" onClick={() => setOpen(true)}>New goal</button>
      )}
    </main>
  )
}
