import { currentLang } from "./i18n"
import { call, Problem } from "./sync"

/** What this phone wants to be told. nudge: the hour to ask, or null. */
export type Wishes = { bills: boolean; groups: boolean; nudge: number | null }
export const NONE: Wishes = { bills: false, groups: false, nudge: null }
const KEY = "galla-remind"
type Saved = { wishes: Wishes; sent?: string; at?: number }

const saved = (): Saved => {
  try {
    return { wishes: NONE, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }
  } catch {
    return { wishes: NONE }
  }
}
export const wishes = () => saved().wishes
const any = (w: Wishes) => w.bills || w.groups || w.nudge !== null

export const canRemind = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
/** iPhones allow reminders only for an app on the home screen. */
export const needsInstall = () => !canRemind() && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1))

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))
const worker = async () => {
  const w = await navigator.serviceWorker.getRegistration()
  if (!w) throw new Problem(400, "Close Galla, open it again, and retry.")
  return w
}
async function subscribe(push: string) {
  const { pushManager } = await worker()
  const ask = { userVisibleOnly: true, applicationServerKey: bytes(push) }
  try {
    return await pushManager.subscribe(ask)
  } catch {
    // An address made for an older key has to go first.
    await (await pushManager.getSubscription())?.unsubscribe()
    return pushManager.subscribe(ask)
  }
}
async function tell(push: string, w: Wishes, force: boolean) {
  const sub = (await subscribe(push)).toJSON()
  const body = { sub: { endpoint: sub.endpoint, keys: sub.keys }, lang: currentLang(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...w }
  const sent = JSON.stringify(body), old = saved()
  if (!force && old.sent === sent && Date.now() - (old.at ?? 0) < 864e5) return
  await call("POST", "push", body)
  localStorage.setItem(KEY, JSON.stringify({ wishes: w, sent, at: Date.now() }))
}

/** Saves a choice. The first one makes the phone ask for permission. */
export async function remind(push: string, w: Wishes) {
  if (!any(w)) return stopReminders()
  if ((await Notification.requestPermission()) !== "granted") throw new Problem(400, "Notifications are blocked for Galla. Allow them in your phone’s settings, then try again.")
  try {
    await tell(push, w, true)
  } catch (e) {
    throw e instanceof Problem ? e : new Problem(400, "This phone could not be set up for reminders.")
  }
}
/** On opening: the phone may have a new address, language or time zone. */
export async function refreshReminders(push: string) {
  const w = wishes()
  if (any(w) && canRemind() && Notification.permission === "granted") await tell(push, w, false)
}
export async function stopReminders() {
  localStorage.removeItem(KEY)
  if (!canRemind()) return
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()
  if (!sub) return
  await call("DELETE", "push", { endpoint: sub.endpoint }).catch(() => {})
  await sub.unsubscribe().catch(() => {}) // without this address nothing can arrive, even if the server was not reached
}
export async function tryReminder(push: string) {
  await tell(push, wishes(), true) // the server may have dropped this phone: put it back first
  const sub = await (await worker()).pushManager.getSubscription()
  await call("POST", "push/try", { endpoint: sub?.endpoint })
}
