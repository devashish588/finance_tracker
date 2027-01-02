"use client"

import { t } from "@/lib/i18n"
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { carried, inr, inr0, rollover, todayStr } from "@/lib/galla"
import { dueRepeats, myEntries } from "@/lib/groups"
import { channel, load, replaceAll, ROWS, write, type Change } from "@/lib/store"
import type { Data, Entry, Settings } from "@/lib/types"
import { paintWall } from "@/lib/wall"
import type { Pot } from "./pot"

type Toast = { text: string; undo?: () => void }
type Ctx = {
  /** What is saved, plus my share of group spending among the entries. */
  data: Data
  /** Exactly what is saved. */
  raw: Data
  today: string
  /** Saves changes to records and, optionally, settings. */
  save(change: Change, settings?: Partial<Settings>): Promise<boolean>
  replace(d: Data): Promise<boolean>
  money(p: number): string
  money0(p: number): string
  say(text: string, undo?: () => void): void
  pot: { current: Pot | null }
  go(view: string): void
  back(): void
  /** Opens the add sheet, for a new or existing entry. */
  edit(e: Partial<Entry>): void
}
const Context = createContext<Ctx | null>(null)
export const useGalla = () => useContext(Context)!

const withChange = (d: Data, { put = [], del = [] }: Change, settings?: Partial<Settings>): Data => {
  const next = { ...d, settings: { ...d.settings, ...settings } } as Data
  for (const s of ROWS) {
    const gone = new Set([...del.filter(([x]) => x === s).map(([, id]) => id), ...put.filter(([x]) => x === s).map(([, r]) => r.id)])
    if (gone.size) (next[s] as { id: string }[]) = [...d[s].filter((r) => !gone.has(r.id)), ...put.filter(([x]) => x === s).map(([, r]) => r)]
  }
  return next
}

export function useView() {
  const [view, set] = useState("home")
  useEffect(() => {
    const read = () => set(location.hash.slice(1) || "home")
    read()
    addEventListener("hashchange", read)
    return () => removeEventListener("hashchange", read)
  }, [])
  return view
}
let moves = 0
export const go = (v: string) => {
  moves++
  location.hash = v === "home" ? "" : v
}
const back = () => {
  if (moves > 0) {
    moves--
    history.back()
  } else location.hash = ""
}

export function GallaProvider({ children, welcome, splash }: { children: (toast: ReactNode) => ReactNode; welcome: (done: (d: Data) => Promise<boolean>) => ReactNode; splash: (error: boolean) => ReactNode }) {
  const [raw, setData] = useState<Data | null | undefined>()
  const data = useMemo(() => raw && { ...raw, entries: carried([...raw.entries, ...myEntries(raw.groups, raw.lines)]) }, [raw])
  const [error, setError] = useState(false)
  const [today, setToday] = useState(todayStr)
  const [toast, setToast] = useState<Toast | null>(null)
  const latest = useRef(raw)
  latest.current = raw
  const pot = useRef<Pot | null>(null)

  // A reload that lands in the middle of a save would show the older data.
  const saving = useRef(0), late = useRef(false)
  const refresh = useCallback(async () => {
    if (saving.current) {
      late.current = true
      return
    }
    try {
      const fresh = await load()
      if (saving.current) late.current = true
      else setData(fresh)
    } catch {
      setError(true)
    }
  }, [])
  useEffect(() => {
    refresh()
    channel?.addEventListener("message", refresh)
    addEventListener("galladata", refresh)
    const clock = () => setToday(todayStr())
    const t = setInterval(clock, 30_000)
    document.addEventListener("visibilitychange", clock)
    return () => {
      channel?.removeEventListener("message", refresh)
      removeEventListener("galladata", refresh)
      clearInterval(t)
      document.removeEventListener("visibilitychange", clock)
    }
  }, [refresh])

  const say = useCallback((text: string, undo?: () => void) => setToast({ text, undo }), [])
  useEffect(() => {
    const hear = (e: Event) => say((e as CustomEvent<string>).detail)
    addEventListener("gallasay", hear)
    return () => removeEventListener("gallasay", hear)
  }, [say])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), toast.undo ? 6000 : 4000)
    return () => clearTimeout(t)
  }, [toast])

  const save = useCallback(
    async (change: Change, settings?: Partial<Settings>) => {
      const now = latest.current
      if (!now) return false
      const next = withChange(now, change, settings)
      latest.current = next
      setData(next)
      saving.current++
      try {
        await write({ put: [...(change.put ?? []), ...(settings ? ([["kv", { id: "settings", ...next.settings }]] as NonNullable<Change["put"]>) : [])], del: change.del })
        dispatchEvent(new Event("gallawrite"))
        return true
      } catch {
        saving.current--
        await refresh()
        saving.current++
        say(t("That could not be saved. Your phone may be out of space."))
        return false
      } finally {
        if (!--saving.current && late.current) {
          late.current = false
          refresh()
        }
      }
    },
    [refresh, say],
  )
  const replace = useCallback(
    async (d: Data) => {
      try {
        await replaceAll(d)
        await refresh()
        dispatchEvent(new Event("gallawrite"))
        return true
      } catch {
        say(t("That could not be saved. Your phone may be out of space."))
        return false
      }
    },
    [say, refresh],
  )

  useEffect(() => {
    const r = data && rollover(data, today)
    if (r) save({ put: r.entry ? [["entries", r.entry]] : [] }, r.settings)
    else for (const g of data?.groups ?? []) {
      const due = dueRepeats(g, today)
      if (due) save({ put: [["groups", due.group], ...due.lines.map((l) => ["lines", l] as ["lines", typeof l])] })
    }
  }, [data, today, save])

  const wall = data?.settings.wall
  useEffect(() => {
    if (!wall) return
    paintWall(wall)
    pot.current?.paint()
  }, [wall])

  const hide = data?.settings.hide
  const value = useMemo(
    () => data && raw && { data, raw, today, save, replace, money: (p: number) => (hide ? "₹•••" : inr(p)), money0: (p: number) => (hide ? "₹•••" : inr0(p)), say, pot, go, back, edit: () => {} },
    [data, raw, today, save, replace, hide, say],
  )
  const note = toast && (
    <div className="toast" role="status" key={toast.text}>
      <span>{toast.text}</span>
      {toast.undo && (
        <button
          onClick={() => {
            toast.undo!()
            setToast(null)
          }}
        >{t("Undo")}</button>
      )}
    </div>
  )
  if (error || data === undefined) return splash(error)
  if (!value) return welcome(replace)
  return <Context.Provider value={value}>{children(note)}</Context.Provider>
}

/** Lets the phone's back button close a sheet. Close it yourself with history.back(). */
export function useBackCloses(open: boolean, onClose: () => void) {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    history.pushState(null, "")
    const run = () => close.current()
    addEventListener("popstate", run)
    return () => removeEventListener("popstate", run)
  }, [open])
}

/** Adds the sheet opener, which lives in the app shell. */
export function WithEdit({ edit, children }: { edit: Ctx["edit"]; children: ReactNode }) {
  const ctx = useGalla()
  return <Context.Provider value={useMemo(() => ({ ...ctx, edit }), [ctx, edit])}>{children}</Context.Provider>
}
