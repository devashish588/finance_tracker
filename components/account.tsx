"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { t } from "@/lib/i18n"
import { refreshReminders, stopReminders } from "@/lib/remind"
import { eraseAll, snapshot, type Account } from "@/lib/store"
import { call, compare, enter, Problem, sync, type User } from "@/lib/sync"

type Ctx = {
  /** Accounts are switched on for this site. */
  ready: boolean
  /** The key for reminders, when they are switched on for this site. */
  push: string | null
  account: Account | null
  /** The sign-in on this phone has run out. */
  again: boolean
  offline: boolean
  /** Groups that have not let me in yet. */
  waiting: string[]
  run(quiet?: boolean): Promise<void>
  signOut(): Promise<void>
}
const Context = createContext<Ctx | null>(null)
export const useAccount = () => useContext(Context)!

export const signIn = (to = "/") => location.assign(`/api/auth/start?to=${encodeURIComponent(to)}`)
/** Shows a message from outside the main screens. */
const tell = (text: string) => dispatchEvent(new CustomEvent("gallasay", { detail: text }))
const reload = () => dispatchEvent(new Event("galladata"))
export const problemText = (e: unknown) => t(e instanceof Problem ? e.message : "Something went wrong. Your data on this phone is safe.")

export function AccountProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [push, setPush] = useState<string | null>(null)
  const [account, setAccount] = useState<Account | null>(null)
  const [again, setAgain] = useState(false)
  const [offline, setOffline] = useState(false)
  const [waiting, setWaiting] = useState<string[]>([])
  const [choice, setChoice] = useState<User | null>(null)
  const busy = useRef<Promise<void> | null>(null)
  const more = useRef(false)

  const once = useCallback(async (quiet: boolean) => {
    const work = async () => {
      try {
        const r = await sync()
        setOffline(false)
        if (!r) return
        setAgain(false)
        setWaiting(r.waiting)
        reload()
        if (!quiet) {
          if (r.refused.length) tell(t(r.refused[0]))
          else if (r.gone.length) tell(t("{0} is no longer open to you", [r.gone[0]]))
          else if (r.clashed) tell(t("Someone else changed the same entry. Yours was kept, theirs is in the history"))
        }
      } catch (e) {
        if (e instanceof Problem && e.status === 401) setAgain(true)
        else setOffline(true)
      }
      setAccount((await snapshot()).account)
    }
    // One tab at a time.
    if (navigator.locks) await navigator.locks.request("galla-sync", work)
    else await work()
  }, [])
  const run = useCallback(
    async (quiet = false) => {
      if (busy.current) {
        more.current = true
        return busy.current
      }
      busy.current = (async () => {
        do {
          more.current = false
          await once(quiet)
        } while (more.current)
      })().finally(() => (busy.current = null))
      return busy.current
    },
    [once],
  )

  useEffect(() => {
    let off = false
    const begin = async () => {
      const mine = (await snapshot().catch(() => null))?.account ?? null
      if (off) return
      setAccount(mine)
      if (mine) setReady(true)
      const q = new URLSearchParams(location.search).get("signin")
      if (q) {
        history.replaceState(null, "", location.pathname + location.hash)
        if (q !== "cancelled") setTimeout(() => tell(t("Sign-in did not work. Please try again.")), 800)
      }
      try {
        const { user, push: key } = await call<{ user: User | null; push?: string }>("GET", "me")
        if (off) return
        setReady(true)
        setPush(key ?? null)
        if (!user) return setAgain(!!mine)
        if (mine && mine.user.id !== user.id) {
          await call("POST", "auth/out").catch(() => {})
          setAgain(true)
          return setTimeout(() => tell(t("This phone holds {0}’s account. Sign out first to switch.", [mine.user.name])), 800)
        }
        if (!mine) {
          const c = await compare(user)
          if (c === "both") return setChoice(user)
          await enter(user, c === "there" ? "none" : "all")
        }
        run()
        if (key) refreshReminders(key).catch(() => {})
      } catch (e) {
        if (!(e instanceof Problem) || e.status === 0) setOffline(true)
        else if (e.status === 503) setReady(!!mine)
      }
    }
    begin()
    return () => {
      off = true
    }
  }, [run])

  const signedIn = !!account && !again
  const sharing = signedIn && Object.keys(account.groups).length > 0
  useEffect(() => {
    if (!signedIn) return
    let soon: ReturnType<typeof setTimeout>
    const write = () => {
      clearTimeout(soon)
      soon = setTimeout(() => run(), 600)
    }
    const look = () => document.visibilityState === "visible" && run()
    const every = setInterval(look, sharing ? 20_000 : 300_000)
    addEventListener("gallawrite", write)
    addEventListener("online", look)
    document.addEventListener("visibilitychange", look)
    return () => {
      clearTimeout(soon)
      clearInterval(every)
      removeEventListener("gallawrite", write)
      removeEventListener("online", look)
      document.removeEventListener("visibilitychange", look)
    }
  }, [signedIn, sharing, run])

  const signOut = useCallback(async () => {
    await stopReminders().catch(() => {})
    await call("POST", "auth/out").catch(() => {})
    await eraseAll()
    location.replace("/")
  }, [])
  const choose = async (push: "records" | "none") => {
    const user = choice!
    setChoice(null)
    await enter(user, push)
    await run()
  }
  const value = useMemo(() => ({ ready, push, account, again, offline, waiting, run, signOut }), [ready, push, account, again, offline, waiting, run, signOut])
  return (
    <Context.Provider value={value}>
      {children}
      {choice && <Both name={choice.name} choose={choose} />}
    </Context.Provider>
  )
}

function Both({ name, choose }: { name: string; choose: (push: "records" | "none") => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current?.showModal(), [])
  return (
    <dialog ref={ref} onCancel={(e) => e.preventDefault()}>
      <h2 style={{ marginTop: 0 }}>{t("Hello {0}. This phone and your account both have entries", [name])}</h2>
      <p>{t("Add this phone’s entries to your account, or use only what is in your account?")}</p>
      <button className="go" onClick={() => choose("records")}>{t("Add them together")}</button>
      <button className="go calm" onClick={() => choose("none")}>{t("Use my account, remove this phone’s entries")}</button>
    </dialog>
  )
}
