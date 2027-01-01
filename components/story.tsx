"use client"

import { t } from "@/lib/i18n"
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react"
import { inr0, storyAt, STORY } from "@/lib/galla"
import type { Pot } from "./pot"
import { LanguageSwitch, PotArt, reduced, Roll } from "./ui"

/** Words that rise into place one after another. A new sentence plays again. */
export function Words({ text }: { text: string }) {
  return (
    <span className="words" key={text}>
      {text.split(" ").map((w, i) => <span key={i}><i style={{ animationDelay: `${i * 38}ms` }}>{w}</i>{" "}</span>)}
    </span>
  )
}

/** One month, told by scrolling: the same money without Galla, then with it. */
export function Story({ scroller, wall, children }: { scroller: RefObject<HTMLFormElement | null>; wall: string; children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null)
  const scene = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const pot = useRef<Pot | null>(null)
  const [solid, setSolid] = useState(false)
  const [now, setNow] = useState(() => storyAt(0))
  const last = useRef(now)

  useEffect(() => {
    let off = false
    // Building the clay keeps the phone busy for a moment, so the words finish first.
    const start = () => import("./pot").then(({ createPot }) => {
      if (off || !box.current) return
      pot.current = createPot(box.current, reduced())
      pot.current.paint()
      pot.current.level(last.current.level)
      setSolid(true)
    }).catch(() => {}) // no WebGL: the flat drawing stays
    const wait = setTimeout(start, 1000)
    return () => {
      off = true
      clearTimeout(wait)
      pot.current?.dispose()
      pot.current = null
    }
  }, [])
  useEffect(() => pot.current?.paint(), [wall])
  useEffect(() => {
    const el = scroller.current!
    const move = () => {
      const p = Math.max(0, Math.min(1, el.scrollTop / Math.max(1, track.current!.offsetHeight - scene.current!.offsetHeight)))
      scene.current!.style.setProperty("--p", String(p))
      const next = storyAt(p), was = last.current
      pot.current?.turn(Math.sin(p * 14) * 0.4)
      if (next.act === was.act && next.day === was.day) return
      last.current = next
      setNow(next)
      pot.current?.level(next.level)
      if (next.act === 2 && was.act === 1) pot.current?.coin(1, 4)
      else if (next.act === was.act && next.day > was.day && Math.floor(next.day / 5) > Math.floor(was.day / 5)) pot.current?.coin(-1, next.act === 1 ? 2 : 1)
    }
    el.addEventListener("scroll", move, { passive: true })
    return () => el.removeEventListener("scroll", move)
  }, [scroller])

  const { act, day, left } = now
  const line = act === 1
    ? left <= 0 ? t("Gone by day {0}, with {1} days to go", [STORY.gone, STORY.days - STORY.gone + 1]) : day < 9 ? t("Say {0} is yours for the month", [inr0(STORY.money)]) : t("Some days cost more than you notice")
    : day < 9 ? t("Now the same money, with Galla") : day < STORY.days ? t("Galla shows you {0} to spend each day", [inr0(STORY.daily)]) : t("Day {0}, and you still have money for today", [STORY.days])
  return (
    <div className="track" ref={track}>
      <div className="scene" ref={scene}>
        <div className="potbox" ref={box}>{!solid && <PotArt level={now.level} id="hello" />}</div>
        {act === 0 ? (
          <div className="say first">
            <div className="langbox"><LanguageSwitch /></div>
            <h1><Words text={t("Galla tells you what you can spend today")} /></h1>
            {children}
            <p className="hint">{t("Scroll to watch a month go by")}<svg width="14" height="18" viewBox="0 0 14 18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 2v13M2 10l5 5 5-5" /></svg></p>
          </div>
        ) : (
          <div className="say" aria-hidden="true">
            <div className="day"><span>{t("Day")}</span><Roll text={String(day)} width={75 + 50 * now.level} /></div>
            <b className="num">{t("{0} still to spend", [inr0(left)])}</b>
            <h2><Words text={line} /></h2>
          </div>
        )}
      </div>
    </div>
  )
}
