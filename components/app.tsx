"use client"

import { savedLang, setLang, t } from "@/lib/i18n"
import { useCallback, useEffect, useState } from "react"
import type { Entry } from "@/lib/types"
import { AccountProvider } from "./account"
import { Activity } from "./activity"
import { AddSheet } from "./add"
import { Bills } from "./bills"
import { Forecast } from "./forecast"
import { Goals } from "./goals"
import { Home } from "./home"
import { History, Join, Privacy } from "./online"
import { Plan } from "./plan"
import { GroupPage, NewGroup } from "./groups"
import { GallaProvider, go, useBackCloses, useView, WithEdit } from "./state"
import { Fix, You } from "./you"
import { Setup, Welcome } from "./welcome"

const TABS = [["home", "Home"], ["activity", "Activity"], ["+", ""], ["goals", "Goals"], ["you", "You"]]
const PARENT: Record<string, string> = { forecast: "home", plan: "home", bills: "you", fix: "you", newgroup: "home", setup: "home", privacy: "you" }

function keepForOffline() {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return
  // Not while someone joins by link: fetching the whole app would slow down the few things they wait for.
  if (location.hash.startsWith("#join-")) return void addEventListener("hashchange", () => setTimeout(keepForOffline, 3000), { once: true })
  navigator.serviceWorker.register("/sw.js").catch(() => {})
}

function Shell({ toast }: { toast: React.ReactNode }) {
  const view = useView()
  const [sheet, setSheet] = useState<Partial<Entry> | null>(null)
  const edit = useCallback((e: Partial<Entry>) => setSheet(e), [])
  const group = view.startsWith("group-") ? view.slice(6) : ""
  const past = view.startsWith("history-") ? view.slice(8) : ""
  const tab = group || past ? "home" : PARENT[view] ?? view
  useEffect(() => {
    navigator.storage?.persist?.().catch(() => {})
  }, [])
  const open = sheet !== null
  useBackCloses(open, () => setSheet(null))
  const close = (then?: string) => {
    setSheet(null)
    history.back()
    if (then) setTimeout(() => go(then), 60)
  }
  return (
    <WithEdit edit={edit}>
      <div className="app">
        <div inert={open} style={{ display: "contents" }}>
          <Home hidden={!!group || !!past || view in PARENT || ["activity", "goals", "you"].includes(view)} />
          {view === "activity" && <Activity />}
          {view === "goals" && <Goals />}
          {view === "you" && <You />}
          {view === "forecast" && <Forecast />}
          {view === "plan" && <Plan />}
          {view === "bills" && <Bills />}
          {view === "fix" && <Fix />}
          {view === "privacy" && <Privacy />}
          {view === "setup" && <Setup />}
          {past && <History gid={past} />}
          {view === "newgroup" && <NewGroup />}
          {group && <GroupPage key={group} id={group} />}
          <nav className="tabs" aria-label={"Galla"}>
            <i className="dash" style={{ transform: `translateX(${TABS.findIndex(([v]) => v === tab) * 100}%)` }} />
            {TABS.map(([v, name]) =>
              v === "+" ? (
                <button key={v} className="plus" aria-label={group ? t("Add to this group") : t("Add money in or out")} onClick={() => (group ? dispatchEvent(new Event("galla-add")) : edit({}))}>
                  <svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M12 4v16M4 12h16" /></svg>
                </button>
              ) : (
                <button key={v} aria-current={tab === v ? "page" : undefined} onClick={() => view !== v && go(v)}>{t(name)}</button>
              ),
            )}
          </nav>
        </div>
        {sheet && <AddSheet start={sheet} close={close} />}
        {toast}
      </div>
    </WithEdit>
  )
}

export default function App() {
  const [, redraw] = useState(0)
  useEffect(() => {
    setLang(savedLang())
    const change = () => redraw((n) => n + 1)
    change()
    addEventListener("gallalang", change)
    return () => removeEventListener("gallalang", change)
  }, [])
  useEffect(() => {
    if (document.readyState === "complete") keepForOffline()
    else addEventListener("load", keepForOffline, { once: true })
  }, [])
  const view = useView()
  if (view.startsWith("join-")) return <AccountProvider><Join token={view.slice(5)} /></AccountProvider>
  return (
    <AccountProvider>
    <GallaProvider
      splash={(error) => (
        <div className="splash">
          <img src="/pot.webp" alt="" width="150" height="150" style={{ margin: "0 auto" }} />
          {error ? <p>{t("Galla cannot save on this browser. Private browsing often blocks it. Open Galla in a normal window.")}</p> : <h1>{"Galla"}</h1>}
        </div>
      )}
      welcome={(done) => <Welcome done={done} />}
    >
      {(toast) => <Shell toast={toast} />}
    </GallaProvider>
    </AccountProvider>
  )
}
