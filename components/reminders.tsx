"use client"

import { locale, t } from "@/lib/i18n"
import { useState } from "react"
import { canRemind, needsInstall, remind, tryReminder, wishes, type Wishes } from "@/lib/remind"
import { problemText, useAccount } from "./account"
import { useGalla } from "./state"

const hour = (h: number) => new Date(2027, 0, 1, h).toLocaleTimeString(locale(), { hour: "numeric", hour12: true })

export function Reminders() {
  const { push, account, again } = useAccount()
  const { say } = useGalla()
  const [now, setNow] = useState(wishes)
  const [busy, setBusy] = useState(false)
  if (!push || !account || again) return null
  const act = async (run: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await run()
    } catch (e) {
      say(problemText(e))
    }
    setNow(wishes())
    setBusy(false)
  }
  const pick = (change: Partial<Wishes>) => {
    const next = { ...now, ...change }
    setNow(next)
    act(() => remind(push, next))
  }
  const on = now.bills || now.groups || now.nudge !== null
  return (
    <>
      <h2>{t("Reminders")}</h2>
      {!canRemind() ? (
        <p className="soft">{needsInstall() ? t("On an iPhone, install Galla first. Then open it from its icon and come back here.") : t("This browser cannot show reminders.")}</p>
      ) : (
        <>
          <label className="check"><span>{t("Bills, the day before they are due")}</span><input type="checkbox" disabled={busy} checked={now.bills} onChange={(e) => pick({ bills: e.target.checked })} /></label>
          <label className="check"><span>{t("When someone adds to a shared group")}</span><input type="checkbox" disabled={busy} checked={now.groups} onChange={(e) => pick({ groups: e.target.checked })} /></label>
          <label className="check"><span>{t("If I have not added anything that day")}</span><input type="checkbox" disabled={busy} checked={now.nudge !== null} onChange={(e) => pick({ nudge: e.target.checked ? 21 : null })} /></label>
          {now.nudge !== null && (
            <label className="field" style={{ marginTop: 4 }}><span>{t("Ask me at")}</span>
              <select value={now.nudge} disabled={busy} onChange={(e) => pick({ nudge: Number(e.target.value) })}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hour(h)}</option>)}</select>
            </label>
          )}
          {on && <button className="go calm" disabled={busy} onClick={() => act(async () => { await tryReminder(push); say(t("Sent. It should show in a few seconds")) })}>{t("Send me one now")}</button>}
          <p className="soft" style={{ marginTop: 8 }}><small>{t("Only for this phone.")}</small></p>
        </>
      )}
    </>
  )
}
