"use client"

import { useEffect, useState, useRef } from "react"
import { DEFAULT_CATS } from "@/lib/backup"
import { inr, todayStr } from "@/lib/galla"
import { locale, t } from "@/lib/i18n"
import { snapshot, write } from "@/lib/store"
import { call, shareGroup, visitor, Problem } from "@/lib/sync"
import { FUND, ME, type Group, type Line, type Person } from "@/lib/types"
import { WALL } from "@/lib/wall"
import { problemText, signIn, useAccount, joining, setJoining } from "./account"
import { useGalla } from "./state"
import { Ask, Back, LanguageSwitch } from "./ui"

/** Account, on the You screen. */
export function AccountCard() {
  const { ready, account, again, offline, run, signOut } = useAccount()
  const { say, go } = useGalla()
  const [ask, setAsk] = useState<"out" | "lose" | "delete" | null>(null)
  const [gone, setGone] = useState<{ gid: string; at: number; name: string }[]>([])
  const signedIn = !!account && !again
  useEffect(() => {
    if (signedIn) call<{ trash: typeof gone }>("GET", "trash").then((r) => setGone(r.trash), () => {})
  }, [signedIn])
  if (!ready) return null
  if (!account)
    return (
      <>
        <h2>{t("Account")}</h2>
        <p className="soft"><small>{t("Sign in to open Galla on any phone, and to share groups with others.")}</small></p>
        <button className="go" onClick={() => signIn("/#you")}>{t("Sign in with Google")}</button>
        <button className="soft" style={{ width: "100%" }} onClick={() => go("privacy")}>{t("What Galla keeps about you")}</button>
      </>
    )
  const leave = async () => {
    await run(true)
    const { outbox } = await snapshot()
    setAsk(outbox.length ? "lose" : "out")
  }
  return (
    <>
      <h2>{t("Account")}</h2>
      <p>{account.user.name}<br /><small className="soft">{again ? t("Your sign-in has run out. Nothing is lost.") : offline ? t("Not updated yet. Galla keeps trying, nothing is lost.") : account.synced ? t("Up to date at {0}", [new Date(account.synced).toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" })]) : t("Updating")}</small></p>
      {again ? <button className="go" onClick={() => signIn("/#you")}>{t("Sign in again")}</button> : <button className="go calm" onClick={() => run()}>{t("Update now")}</button>}
      <button className="go calm" onClick={leave}>{t("Sign out")}</button>
      <div className="row"><button className="soft" onClick={() => go("privacy")}>{t("What Galla keeps about you")}</button><button className="bad" onClick={() => setAsk("delete")}>{t("Delete account")}</button></div>
      {gone.length > 0 && (
        <>
          <h2>{t("Deleted groups")}</h2>
          <ul className="list">{gone.map((g) => <li className="item" key={g.gid}><span>{g.name}<small>{t("Deleted on {0}. Kept for 30 days", [new Date(g.at).toLocaleDateString(locale(), { day: "numeric", month: "short" })])}</small></span><button className="pill" onClick={async () => { try { await call("POST", `trash/${g.gid}`); setGone(gone.filter((x) => x !== g)); await run(true); say(t("{0} is back", [g.name])) } catch (e) { say(problemText(e)) } }}>{t("Bring back")}</button></li>)}</ul>
        </>
      )}
      {ask === "out" && <Ask text={t("Sign out and remove your data from this phone? It stays in your account.")} yes={t("Sign out")} onYes={() => signOut()} onNo={() => setAsk(null)} />}
      {ask === "lose" && <Ask text={t("Some changes have not reached your account yet. Signing out now loses them.")} yes={t("Sign out and lose them")} risk onYes={() => signOut()} onNo={() => setAsk(null)} />}
      {ask === "delete" && (
        <Ask text={t("Delete your account and everything of yours? In shared groups your name and entries stay, so the sums stay right. This cannot be undone.")} yes={t("Delete my account")} risk onNo={() => setAsk(null)}
          onYes={async () => {
            setAsk(null)
            try {
              await call("DELETE", "me")
              await signOut()
            } catch (e) {
              say(problemText(e))
            }
          }} />
      )}
    </>
  )
}

/** Google refuses to sign people in inside the small browsers of other apps. */
const insideApp = () => /; wv\)|FBAN|FBAV|Instagram|Line\//.test(navigator.userAgent)

/** The page behind an invite link: tap your name, continue with Google, and you are in the group. */
export function Join({ token }: { token: string }) {
  const { ready, known, account, again, run, notice, other, signOut } = useAccount()
  const [unsent, setUnsent] = useState(false)
  useEffect(() => { if (other) snapshot().then((s) => setUnsent(s.outbox.length > 0), () => {}) }, [other])
  const [look, setLook] = useState<{ id: string; name: string; type: Group["type"]; approve: boolean; joined: string | null; free: Person[] } | null>(null)
  const [problem, setProblem] = useState("")
  const [pid, setPid] = useState("")
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(() => joining()?.token === token)
  const [wait, setWait] = useState(false)
  // Only once it is known who is signed in: this phone may hold someone else's account.
  const signedIn = known && !!account && !again && !other
  const went = useRef(false), asked = useRef(false)

  const open = async (id: string, role: string) => {
    const now = await snapshot()
    if (!now.settings) await write({ put: [["kv", { id: "settings", ...visitor(todayStr(), DEFAULT_CATS, WALL) }]] })
    await run(true)
    dispatchEvent(new Event("galladata"))
    if (role === "waiting") {
      setBusy(false)
      return setWait(true)
    }
    location.hash = `group-${id}`
  }
  const join = async (who: { pid?: string; name?: string }) => {
    setBusy(true)
    setProblem("")
    try {
      const r = await call<{ id: string; role: string }>("POST", `join/${token}`, who)
      setJoining(null)
      await open(r.id, r.role)
    } catch (e) {
      setJoining(null)
      setProblem(problemText(e))
      setPid("")
      setBusy(false)
      call<NonNullable<typeof look>>("GET", `join/${token}`).then(setLook, () => {})
    }
  }
  useEffect(() => {
    const j = joining()
    if (signedIn && j?.token === token) {
      if (went.current) return
      went.current = true
      join(j.pid ? { pid: j.pid } : { name: j.name })
      return
    }
    if (known && j && !signedIn) {
      // Came back from Google without signing in.
      setJoining(null)
      setBusy(false)
    }
    if ((j && !known) || (asked.current && !signedIn && !j)) return
    asked.current = true
    call<NonNullable<typeof look>>("GET", `join/${token}`).then((l) => (l.joined && signedIn ? (setBusy(true), open(l.id, l.joined)) : setLook(l)), (e) => { setBusy(false); setProblem(problemText(e)) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, known, token])

  const who = pid === "new" ? { name: name.trim() } : { pid }
  const chosen = pid === "new" ? !!name.trim() : !!pid
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!chosen || busy) return
    if (signedIn) return void join(who)
    setBusy(true)
    setJoining({ token, ...who, at: Date.now() })
    signIn(`/#join-${token}`)
  }
  const later = <button type="button" className="plainbtn" onClick={() => { setJoining(null); location.hash = "" }}>{wait ? t("Open Galla") : t("Not now")}</button>
  const pic = <div className="row" style={{ alignItems: "flex-start" }}><img className={`clay${busy ? " busy" : ""}`} src="/pot.webp" alt="" width="128" height="128" /><div style={{ color: "var(--ink)" }} className="langbox"><LanguageSwitch /></div></div>

  if (other)
    return (
      <form className="app hello">
        {pic}
        <h1 style={{ marginTop: 16 }}>{look ? t("Join {0}", [look.name]) : t("You are invited to a group")}</h1>
        <p style={{ marginTop: 8 }}>{t("This phone belongs to {0}’s account.", [other])} {unsent ? t("It still has changes that were not sent. {0} has to sign in on it once more first.", [other]) : t("Signing {0} out takes their data off this phone. It stays in their account.", [other])}</p>
        {!unsent && <button type="button" className="go" onClick={() => signOut(`/#join-${token}`)}>{t("Sign {0} out and go on", [other])}</button>}
        {later}
      </form>
    )
  if (busy || wait)
    return (
      <form className="app hello">
        {pic}
        <h1 style={{ marginTop: 16 }} aria-live="polite">{wait ? t("Asked to join") : t("Adding you to the group")}</h1>
        <p style={{ marginTop: 8 }}>{wait ? t("A manager has to let you in. Then the group shows in Galla by itself.") : t("This takes a few seconds.")}</p>
        {wait && <div className="foot">{later}</div>}
      </form>
    )
  return (
    <form className="app hello" onSubmit={submit}>
      {pic}
      <h1 style={{ marginTop: 16 }}>{look ? t("Join {0}", [look.name]) : t("You are invited to a group")}</h1>
      {(problem || notice) && <p role="alert" style={{ marginTop: 12 }}><b>{problem || t(notice)}</b></p>}
      {look ? (
        <>
          <p style={{ marginTop: 8 }}>{look.free.length ? t("Tap your name") : t("Write your name")}</p>
          {look.free.length > 0 && <div className="names" role="group" aria-label={t("Tap your name")}>
            {look.free.map((p) => <button type="button" key={p.id} aria-pressed={pid === p.id} onClick={() => setPid(p.id)}>{p.name}</button>)}
            <button type="button" aria-pressed={pid === "new"} onClick={() => setPid("new")}>{t("I am not in the list")}</button>
          </div>}
          {(pid === "new" || !look.free.length) && <label className="field"><span>{t("Your name")}</span><input autoFocus={pid === "new"} value={name} maxLength={40} autoComplete="name" onChange={(e) => { setName(e.target.value); setPid("new") }} /></label>}
          {look.approve && <p style={{ marginTop: 12 }}>{t("A manager will let you in.")}</p>}
          {insideApp() && <p role="alert" style={{ marginTop: 12 }}><b>{t("Google may not work inside this app. Open the link in Chrome or Safari.")}</b></p>}
          <div style={{ height: 24, flex: "none" }} />
          <div className="foot">
            <button className="go" disabled={!chosen || (!signedIn && !ready)}>{signedIn ? t("Join") : t("Continue with Google")}</button>
            {!signedIn && <p style={{ textAlign: "center", marginTop: 8 }}><small>{t("Only so the others know who adds what. Your own money stays private.")}</small></p>}
            <div className="pair">{!signedIn && ready && <button type="button" className="plainbtn" onClick={() => signIn(`/#join-${token}`)}>{t("I joined before")}</button>}{later}</div>
          </div>
        </>
      ) : !problem ? <p style={{ marginTop: 8 }}>{t("Opening")}</p> : later}
    </form>
  )
}

/** Invite link and accounts, in a group's settings. */
export function Sharing({ g }: { g: Group }) {
  const { ready, account, again, run } = useAccount()
  const { say, data } = useGalla()
  const [busy, setBusy] = useState(false)
  const s = g.shared
  const [problem, setProblem] = useState("")
  const act = async (work: () => Promise<unknown>) => {
    setBusy(true)
    setProblem("")
    try {
      await work()
    } catch (e) {
      setProblem(e instanceof Problem && e.status === 0 ? t("No connection. Check your internet, then press again.") : problemText(e))
    }
    dispatchEvent(new Event("galladata"))
    setBusy(false)
    run(true) // the rest can follow on its own
  }
  const trouble = problem && <p className="bad" role="alert" style={{ marginTop: 12 }}>{problem}</p>
  if (!ready) return null
  if (!account || again)
    return (
      <>
        <h2>{t("Everyone adds from their own phone")}</h2>
        <p className="soft"><small>{t("Sign in, then send a link. Others see and add entries live.")}</small></p>
        <button className="go" onClick={() => signIn(`/#group-${g.id}`)}>{t("Sign in with Google")}</button>
      </>
    )
  if (!s)
    return (
      <>
        <h2>{t("Everyone adds from their own phone")}</h2>
        <p className="soft"><small>{t("Puts this group online, then gives you a link to send. Your own money stays private.")}</small></p>
        <button className="go" disabled={busy} onClick={() => act(() => shareGroup(g, data.lines, account.user))}>{busy ? t("Making the link") : t("Make the invite link")}</button>
        {trouble}
      </>
    )
  if (s.role !== "manager") return null
  const link = s.invite ? `${location.origin}/#join-${s.invite}` : ""
  const send = async () => {
    const text = t("Join {0} on Galla", [g.name])
    if (matchMedia("(pointer: coarse)").matches && navigator.share) {
      try {
        return await navigator.share({ title: text, text, url: link })
      } catch (e) {
        if ((e as Error).name === "AbortError") return
      }
    }
    await copy()
  }
  const copy = () => navigator.clipboard.writeText(link).then(() => say(t("Link copied")), () => say(t("Hold the link with your finger to copy it")))
  const invite = (x: object) => act(async () => { await call("POST", `groups/${g.id}/invite`, { on: true, approve: !!s.approve, ...x }); await run(true) })
  return (
    <>
      {link ? (
        <>
          <p className="soft">{t("Anyone with this link can join. Send it only to people in the group.")}</p>
          <p className="link">{link}</p>
          <button className="go" onClick={send}>{t("Send the link")}</button>
          <button className="go calm" onClick={copy}>{t("Copy the link")}</button>
          <label className="check"><span>{t("I approve each person who joins")}</span><input type="checkbox" disabled={busy} checked={!!s.approve} onChange={(e) => invite({ approve: e.target.checked })} /></label>
          <div className="row"><button className="soft" disabled={busy} onClick={() => invite({ renew: true })}>{t("Make a new link")}</button><button className="bad" disabled={busy} onClick={() => invite({ on: false })}>{t("Turn the link off")}</button></div>
        </>
      ) : (
        <button className="go" disabled={busy} onClick={() => invite({})}>{busy ? t("Making the link") : t("Make the invite link")}</button>
      )}
      {trouble}
      {s.members.filter((m) => m.role === "manager").length < 2 && <p className="soft" style={{ marginTop: 8 }}><small>{t("Make someone else a manager too, so the group does not depend on one phone.")}</small></p>}
    </>
  )
}

/** What a person's account may do, next to their name. */
export function MemberActions({ g, id }: { g: Group; id: string }) {
  const { run } = useAccount()
  const { say } = useGalla()
  const [open, setOpen] = useState(false)
  const s = g.shared
  const m = s?.members.find((x) => x.pid === (id === ME ? s.pid : id))
  if (!s || !m) return null
  const set = async (to: string) => {
    setOpen(false)
    try {
      await call("POST", `groups/${g.id}/members`, { pid: m.pid, to })
    } catch (e) {
      say(problemText(e))
    }
    await run(true)
  }
  const label = { manager: t("Manager"), member: t("Has joined"), waiting: t("Wants to join") }[m.role]
  if (s.role !== "manager") return <small className="soft">{label}</small>
  return (
    <span style={{ textAlign: "end", flex: "none" }}>
      <button style={{ fontWeight: 600 }} aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
      {open && (
        <span style={{ display: "grid", justifyItems: "end" }}>
          {m.name && <small className="soft">{t("Google name: {0}", [m.name])}</small>}
          {m.role === "waiting" && <button onClick={() => set("member")}>{t("Let them in")}</button>}
          {m.role === "member" && <button onClick={() => set("manager")}>{t("Make manager")}</button>}
          {m.role === "manager" && id !== ME && <button onClick={() => set("member")}>{t("No longer manager")}</button>}
          {id !== ME && <button className="bad" onClick={() => set("remove")}>{t("Remove their access")}</button>}
        </span>
      )}
    </span>
  )
}

type Event = { n: number; at: number; who: string; what: string; before: Line | string | null; after: Line | string | null }
export function History({ gid }: { gid: string }) {
  const { data } = useGalla()
  const [list, setList] = useState<Event[] | null>(null)
  const [more, setMore] = useState(false)
  const [problem, setProblem] = useState("")
  const g = data.groups.find((x) => x.id === gid)
  const fetchMore = (before = 0) =>
    call<{ history: Event[] }>("GET", `groups/${gid}/history?before=${before}`).then((r) => {
      setList((l) => [...(before ? (l ?? []) : []), ...r.history])
      setMore(r.history.length === 50)
    }, (e) => setProblem(problemText(e)))
  useEffect(() => {
    fetchMore()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gid])
  const person = (pid: unknown) => g?.people.find((p) => p.id === (pid === g.shared?.pid ? ME : pid))?.name ?? "?"
  const words = (h: Event) => {
    const l = (h.after ?? h.before) as Line | null, was = h.before as Line | null
    const thing = l?.kind === "give" ? t("the contribution of {0}", [person(l.by)]) : l?.kind === "pay" ? t("a payment to {0}", [l.to === FUND ? t("fund") : person(l.to)]) : t(l?.what ?? "")
    switch (h.what) {
      case "added": return t("{0} added {1}, {2}", [h.who, thing, inr(l!.amount)])
      case "deleted": return t("{0} deleted {1}, {2}", [h.who, thing, inr(l!.amount)])
      case "changed": return was && was.amount !== l!.amount ? t("{0} changed {1} from {2} to {3}", [h.who, thing, inr(was.amount), inr(l!.amount)]) : t("{0} changed {1}", [h.who, thing])
      case "shared": return t("{0} shared the group", [h.who])
      case "settings": return t("{0} changed the settings", [h.who])
      case "link on": return t("{0} turned the invite link on", [h.who])
      case "link off": return t("{0} turned the invite link off", [h.who])
      case "joined": return t("{0} joined as {1}", [h.who, person(h.after)])
      case "asked to join": return t("{0} asked to join as {1}", [h.who, person(h.after)])
      case "approved": return t("{0} let {1} in", [h.who, person(h.after)])
      case "removed": return t("{0} removed the access of {1}", [h.who, person(h.after)])
      case "restored": return t("{0} brought the group back", [h.who])
      case "made manager": return t("{0} made {1} a manager", [h.who, person(h.after)])
      case "made member": return t("{0} made {1} a member", [h.who, person(h.after)])
      default: return t("{0} left", [h.who])
    }
  }
  return (
    <main className="view plain">
      <Back title={t("Who changed what")} />
      <ul className="list" style={{ marginTop: 10 }}>{list?.map((h) => <li className="item" key={h.n}><span>{words(h)}<small>{new Date(h.at).toLocaleString(locale(), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</small></span></li>)}</ul>
      {!list && !problem && <p className="soft">{t("Opening")}</p>}
      {problem && <p role="alert">{problem}</p>}
      {more && <button className="go calm" onClick={() => fetchMore(list![list!.length - 1].n)}>{t("Show more")}</button>}
    </main>
  )
}

export function Privacy() {
  const points = [
    "Without an account, everything stays on your phone. Nobody else can see it, not even the person who runs Galla.",
    "With an account, Galla keeps your name, your Google account number and the entries you add, so you can open them on another phone. It does not keep your email address.",
    "Your own money is never shown to other people. In a shared group, its members see that group’s names and entries, and nothing else of yours.",
    "Data is stored with Cloudflare. The person who runs Galla could read it there, and uses it only to keep Galla working.",
    "If you switch on reminders, Galla keeps an address for this phone from Google, Apple, Mozilla or Microsoft, who deliver them. What a reminder says is locked, so they cannot read it.",
    "There are no ads and no tracking, and nothing is sold.",
    "You can delete your account at any time under You. Your own entries are deleted. In shared groups your name and entries stay, so the sums stay right for the others.",
    "Galla never asks for a UPI PIN, an OTP or a bank password.",
  ]
  return (
    <main className="view plain">
      <Back title={t("What Galla keeps about you")} />
      <ul style={{ listStyle: "disc", paddingLeft: 20, marginTop: 12 }}>{points.map((p) => <li key={p} style={{ marginBottom: 12 }}>{t(p)}</li>)}</ul>
    </main>
  )
}
