"use client"

import { currentLang, locale, setLang, t, type Lang } from "@/lib/i18n"
import { useEffect, useRef, useState, type FormEvent, type PointerEvent, type ReactNode } from "react"
import { typed } from "@/lib/galla"
import { bandOf, WALLS } from "@/lib/wall"
import { useGalla } from "./state"

export const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches

const POT = "M60 8c5 0 7 4 6 9 29 6 46 29 42 58-3 24-20 38-48 38S15 99 12 75C8 46 25 23 54 17c-1-5 1-9 6-9z"
/** Flat drawing of the pot, painted up to `level` (0-1). */
export function PotArt({ level, id }: { level: number; id: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <clipPath id={id}><path d={POT} /></clipPath>
      </defs>
      <path d={POT} fill="var(--clay)" />
      <g clipPath={`url(#${id})`}>
        <rect className="lv" y="17" width="120" height="110" fill="var(--paint)" style={{ transform: `translateY(${(1 - level) * 98}px)` }} />
        <path d="M78 0h42v120H70c26-20 30-70 8-120z" fill="#0002" />
      </g>
      <path d="M46 33h28" stroke="#2f0f07" strokeWidth="5" strokeLinecap="round" />
    </svg>
  )
}

/** A number whose digits roll to their new value. */
export function Roll({ text, width }: { text: string; width: number }) {
  return (
    <div className={`roll${text.length > 6 ? " long" : text.length > 4 ? " mid" : ""}`} style={{ fontStretch: `${Math.round(width)}%` }}>
      <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}>{text}</span>
      {[...text].map((c, i) =>
        /\d/.test(c) ? (
          <span className="d" key={`${text.length}-${i}`} aria-hidden="true">
            <span style={{ transform: `translateY(${-Number(c)}em)` }}>{[..."0123456789"].map((n) => <i key={n}>{n}</i>)}</span>
          </span>
        ) : (
          <span key={`${text.length}-${i}`} aria-hidden="true">{c}</span>
        ),
      )}
    </div>
  )
}

export const Chevron = () => <svg className="chev" width="9" height="16" viewBox="0 0 9 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m1.5 1.5 6 6.5-6 6.5" /></svg>

export function Swatches({ value, onPick }: { value: string; onPick: (hex: string) => void }) {
  const own = !WALLS.some(([, c]) => c === value)
  const [all, setAll] = useState(own || WALLS.findIndex(([, c]) => c === value) > 4)
  return (
    <div className="sws">
      {WALLS.slice(0, all ? 99 : 5).map(([name, c]) => (
        <button key={c} type="button" aria-label={t(name)} title={t(name)} aria-pressed={c === value} style={{ background: `linear-gradient(${c} 56%, #fff4da 56% 62%, ${bandOf(c)} 62%)` }} onClick={() => onPick(c)} />
      ))}
      {!all && <button type="button" className="more" onClick={() => setAll(true)}>{t("More")}</button>}
      {all && <label className={own ? "on" : ""} title={t("Any colour")}>
        <input type="color" aria-label={t("Any colour")} value={value} onChange={(e) => onPick(e.target.value)} />
      </label>}
    </div>
  )
}
export const wallName = (hex: string) => WALLS.find(([, c]) => c === hex)?.[0] ?? "Your own colour"
/** In the chosen language. */
export const wallLabel = (hex: string) => t(wallName(hex))

export function Back({ title, children }: { title: string; children?: ReactNode }) {
  const { back } = useGalla()
  return (
    <>
      <button className="back" onClick={back}>{t("Back")}</button>
      <h1>{title}</h1>
      {children}
    </>
  )
}

/** A question with two answers, or three. Rendered only while open. */
export function Ask({ text, yes, risk, onYes, onNo, also }: { text: string; yes: string; risk?: boolean; onYes: () => void; onNo: () => void; also?: { text: string; run: () => void } }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current?.showModal(), [])
  return (
    <dialog ref={ref} onClose={onNo}>
      <p>{text}</p>
      <button className={`go${risk ? " risk" : ""}`} onClick={onYes}>{yes}</button>
      {also && <button className="go calm" onClick={also.run}>{also.text}</button>}
      <button className="go calm" autoFocus onClick={onNo}>{t("Keep as it is")}</button>
    </dialog>
  )
}

/** A rupee amount typed as text. */
export function Rupees({ label, value, onChange, big, hint }: { label: string; value: string; onChange: (v: string) => void; big?: boolean; hint?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className={`rs${big ? " big" : ""}`}><input className={big ? "big num" : "num"} inputMode="decimal" autoComplete="off" placeholder="0" value={value} onChange={(e) => onChange(typed(e.target.value))} /></div>
      {hint && <small>{hint}</small>}
    </label>
  )
}

export const dayName = (d: string, today: string, o: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) => {
  const ago = (Date.parse(today) - Date.parse(d)) / 864e5
  if (ago === 0) return t("Today")
  if (ago === 1) return t("Yesterday")
  return new Date(`${d}T00:00:00`).toLocaleDateString(locale(), d.slice(0, 4) === today.slice(0, 4) ? o : { ...o, year: "numeric" })
}
export const shortDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" })

/** Switches the whole app between English and Hindi. */
export function LanguageSwitch() {
  const pick = (l: Lang) => {
    setLang(l)
    dispatchEvent(new Event("gallalang"))
  }
  return (
    <div className="seg" role="group" aria-label="Language, भाषा">
      <button type="button" lang="en" aria-pressed={currentLang() === "en"} onClick={() => pick("en")}>English</button>
      <button type="button" lang="hi" aria-pressed={currentLang() === "hi"} onClick={() => pick("hi")}>हिन्दी</button>
    </div>
  )
}

/** Runs one save at a time, so a fast double tap does not save twice. */
export function useOnce() {
  const busy = useRef(false)
  return (work: () => Promise<unknown>) => async (e?: FormEvent) => {
    e?.preventDefault()
    if (busy.current) return
    busy.current = true
    try {
      await work()
    } finally {
      setTimeout(() => (busy.current = false), 600)
    }
  }
}

/** Something few people need, closed until asked for. */
export const Fold = ({ title, children }: { title: string; children: ReactNode }) => <details className="fold"><summary>{title}<Chevron /></summary>{children}</details>

/** A panel that rises from the bottom. Swipe its head down, or tap above it, to close. Short pulls spring back. */
export function Panel({ label, head, close, onSubmit, children }: { label: string; head: ReactNode; close: () => void; onSubmit?: (e: FormEvent) => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement & HTMLFormElement>(null)
  const from = useRef<{ y: number; at: number } | null>(null)
  const gone = useRef(false)
  const last = useRef(close)
  last.current = close
  // While it is open the keyboard stays inside, and Escape closes it.
  useEffect(() => {
    const el = panel.current!
    const before = document.activeElement as HTMLElement | null
    const rest = [...document.querySelectorAll<HTMLElement>(".app .view, .app .tabs")].filter((x) => !x.inert && !x.contains(el))
    rest.forEach((x) => (x.inert = true))
    if (!el.contains(before)) el.focus()
    const key = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("dialog[open]") && shut()
    addEventListener("keydown", key)
    return () => {
      rest.forEach((x) => (x.inert = false))
      removeEventListener("keydown", key)
      before?.focus?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const shut = () => {
    if (gone.current) return // closing goes one step back, so never twice
    gone.current = true
    last.current()
  }
  const hold = (e: PointerEvent) => {
    if (gone.current || (e.target as Element).closest("button") || panel.current!.scrollTop > 0) return
    from.current = { y: e.clientY, at: e.timeStamp }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const pull = (e: PointerEvent) => {
    if (!from.current) return
    panel.current!.style.transition = "none"
    panel.current!.style.transform = `translateY(${Math.max(0, e.clientY - from.current.y)}px)`
  }
  const letGo = (e: PointerEvent) => {
    if (!from.current) return
    const by = e.clientY - from.current.y, speed = by / Math.max(1, e.timeStamp - from.current.at)
    from.current = null
    const el = panel.current!, leave = e.type === "pointerup" && (by > 140 || (by > 40 && speed > 0.5))
    el.style.transition = leave ? "transform .2s ease-in" : "transform .6s var(--spring)"
    el.style.transform = leave ? "translateY(100%)" : ""
    if (leave) setTimeout(shut, reduced() ? 0 : 180)
  }
  const Tag = onSubmit ? "form" : "div"
  return (
    <>
      <div className="shade" onClick={shut} />
      <Tag className="over" tabIndex={-1} ref={panel} role="dialog" aria-modal="true" aria-label={label} onSubmit={onSubmit}>
        <div className="grab" onPointerDown={hold} onPointerMove={pull} onPointerUp={letGo} onPointerCancel={letGo}>{head}</div>
        {children}
      </Tag>
    </>
  )
}
