import { convertOld } from "./backup"
import { newId } from "./galla"
import type { Bill, Data, Entry, Goal, Group, Line, Settings } from "./types"

const STORES = ["entries", "bills", "goals", "groups", "lines", "kv", "outbox"] as const
export const ROWS = ["entries", "bills", "goals", "groups", "lines"] as const
type Store = (typeof STORES)[number]
/** Who is signed in on this phone, and how much of each part has been fetched. */
export type Account = { id: "account"; user: { id: string; name: string }; since: number; groups: Record<string, number>; synced?: number }
/** A record changed here that the server has not seen. `n` changes with every edit. */
export type Mark = { id: string; store: Exclude<Store, "outbox">; rid: string; gid?: string; n: string }
type Row = Entry | Bill | Goal | Group | Line | (Settings & { id: "settings" }) | Account | Mark

const done = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, no) => {
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
const finished = (tx: IDBTransaction) =>
  new Promise<void>((ok, no) => {
    tx.oncomplete = () => ok()
    tx.onabort = tx.onerror = () => no(tx.error)
  })

let opening: Promise<IDBDatabase> | null = null
function open() {
  opening ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("galla", 3)
    r.onupgradeneeded = () => STORES.forEach((s) => r.result.objectStoreNames.contains(s) || r.result.createObjectStore(s, { keyPath: "id" }))
    r.onsuccess = () => {
      r.result.onversionchange = () => {
        r.result.close()
        opening = null
      }
      r.result.onclose = () => (opening = null)
      ok(r.result)
    }
    r.onerror = () => no(r.error)
  }).catch((e) => {
    opening = null
    throw e
  })
  return opening
}

/** Tells other open tabs to reload their copy. */
export const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("galla")

async function readAll() {
  const tx = (await open()).transaction(STORES)
  const [entries, bills, goals, groups, lines, kv, outbox] = await Promise.all(STORES.map((s) => done(tx.objectStore(s).getAll())))
  const row = kv.find((r) => r.id === "settings")
  let settings: Settings | null = null
  if (row) {
    const { id: _, ...rest } = row
    settings = rest
  }
  return { entries, bills, goals, groups, lines, settings, account: (kv.find((r) => r.id === "account") as Account) ?? null, outbox: outbox as Mark[] }
}
export async function load(): Promise<Data | null> {
  const { settings, account: _, outbox: __, ...rows } = await readAll()
  return settings ? { ...rows, settings } : null
}
export const snapshot = readAll

export type Change = { put?: [Store, Row][]; del?: [Store, string][] }

let token = 0
const mark = (store: Mark["store"], rid: string, gid?: string): Mark => ({ id: `${store}/${rid}`, store, rid, n: `${Date.now()}-${token++}-${Math.random()}`, ...(gid && { gid }) })

/** Writes every change or none of them. When someone is signed in, notes what still has to go online. */
export async function write({ put = [], del = [] }: Change) {
  const tx = (await open()).transaction(STORES, "readwrite")
  const signedIn = await done(tx.objectStore("kv").getKey("account"))
  const marks: Mark[] = []
  for (const [s, r] of put) {
    tx.objectStore(s).put(r)
    if (s !== "outbox" && r.id !== "account") marks.push(mark(s, r.id, s === "lines" ? (r as Line).gid : undefined))
  }
  for (const [s, id] of del) {
    const store = tx.objectStore(s)
    const old = s === "lines" && signedIn ? ((await done(store.get(id))) as Line | undefined) : undefined
    store.delete(id)
    if (s !== "outbox" && id !== "account") marks.push(mark(s, id, old?.gid))
  }
  if (signedIn) marks.forEach((m) => tx.objectStore("outbox").put(m))
  await finished(tx)
  channel?.postMessage("changed")
}

/** What came from the server. Anything changed here since `seen` was read is left alone. */
export async function receive(change: Change, seen: Mark[], account: Account | null) {
  const tx = (await open()).transaction(STORES, "readwrite")
  const box = tx.objectStore("outbox")
  const now = new Map(((await done(box.getAll())) as Mark[]).map((m) => [m.id, m.n]))
  for (const m of seen) {
    if (now.get(m.id) !== m.n) continue
    box.delete(m.id)
    now.delete(m.id)
  }
  for (const [s, r] of change.put ?? []) if (!now.has(`${s}/${r.id}`)) tx.objectStore(s).put(r)
  for (const [s, id] of change.del ?? []) if (!now.has(`${s}/${id}`)) tx.objectStore(s).delete(id)
  if (account) tx.objectStore("kv").put(account)
  await finished(tx)
  channel?.postMessage("changed")
}

/** Signs this phone in. `push` lists what it already had that should go to the account; `clear` empties it first. */
export async function adopt(account: Account, push: "all" | "records" | "none") {
  const tx = (await open()).transaction(STORES, "readwrite")
  if (push === "none") STORES.forEach((s) => tx.objectStore(s).clear())
  else {
    for (const s of ROWS) {
      for (const r of (await done(tx.objectStore(s).getAll())) as { id: string; kind?: string; gid?: string }[]) {
        // The account has its own starting amount; adding this phone's would count money twice.
        if (push === "records" && s === "entries" && r.kind === "adjust") tx.objectStore(s).delete(r.id)
        else tx.objectStore("outbox").put(mark(s, r.id, s === "lines" ? r.gid : undefined))
      }
    }
    if (push === "all") tx.objectStore("outbox").put(mark("kv", "settings"))
  }
  tx.objectStore("kv").put(account)
  await finished(tx)
  channel?.postMessage("changed")
}

/** Groups in a backup that were online. Those still online stay as they are; any other comes back as a group of this phone. */
function offline(d: Data, online: Set<string>): Data {
  const ids = new Map(d.groups.filter((g) => g.shared && !online.has(g.id)).map((g) => [g.id, newId()]))
  return {
    ...d,
    groups: d.groups.filter((g) => !online.has(g.id)).map(({ shared: _, ...g }) => ({ ...g, id: ids.get(g.id) ?? g.id })),
    lines: d.lines.filter((l) => !online.has(l.gid)).map(({ v: _, mine: __, ...l }) => (ids.has(l.gid) ? { ...l, id: newId(), gid: ids.get(l.gid)! } : l)),
    // What was kept when such a group went away is in the group again.
    entries: d.entries.filter((e) => !(e.id.startsWith("kept-") && d.lines.some((l) => `kept-${l.id}` === e.id))),
  }
}

/** Replaces everything except groups that are online. */
export async function replaceAll(all: Data) {
  const tx = (await open()).transaction(STORES, "readwrite")
  const signedIn = await done(tx.objectStore("kv").getKey("account"))
  const online = new Set(((await done(tx.objectStore("groups").getAll())) as Group[]).filter((g) => g.shared).map((g) => g.id))
  const d = offline(all, online)
  const box = tx.objectStore("outbox")
  for (const s of ROWS) {
    for (const r of (await done(tx.objectStore(s).getAll())) as (Group & Line)[]) {
      if (online.has(s === "groups" ? r.id : s === "lines" ? r.gid : "")) continue
      tx.objectStore(s).delete(r.id)
      if (signedIn) box.put(mark(s, r.id, r.gid))
    }
    for (const r of d[s]) {
      tx.objectStore(s).put(r)
      if (signedIn) box.put(mark(s, r.id, (r as Line).gid))
    }
  }
  tx.objectStore("kv").put({ id: "settings", ...d.settings })
  if (signedIn) box.put(mark("kv", "settings"))
  await finished(tx)
  channel?.postMessage("changed")
}

/** Empties this phone. Nothing is deleted online. */
export async function eraseAll() {
  const tx = (await open()).transaction(STORES, "readwrite")
  STORES.forEach((s) => tx.objectStore(s).clear())
  await finished(tx)
  channel?.postMessage("changed")
}

/** Opens the database of the app that came before Galla, or null if this device never had one. */
function openOld() {
  return new Promise<IDBDatabase | null>((ok) => {
    const r = indexedDB.open("finance-tracker-db")
    r.onupgradeneeded = () => r.transaction!.abort() // it did not exist: do not create it
    r.onsuccess = () => ok(r.result)
    r.onerror = () => ok(null)
  })
}

/** Old transactions and goals. The old database is kept, except its plain-text passwords. */
export async function importOld() {
  const db = await openOld()
  if (!db) return { entries: [], goals: [] }
  const has = (s: string) => db.objectStoreNames.contains(s)
  const read = async (s: string) => (has(s) ? done(db.transaction(s).objectStore(s).getAll()) : [])
  try {
    const old = convertOld(await read("transactions"), await read("goals"))
    if (has("users")) {
      const tx = db.transaction("users", "readwrite")
      tx.objectStore("users").clear()
      await finished(tx)
    }
    localStorage.removeItem("finance_tracker_user")
    return old
  } finally {
    db.close()
  }
}
