import { convertOld } from "./backup"
import type { Bill, Data, Entry, Goal, Group, Line, Settings } from "./types"

const STORES = ["entries", "bills", "goals", "groups", "lines", "kv"] as const
export const ROWS = ["entries", "bills", "goals", "groups", "lines"] as const
type Store = (typeof STORES)[number]
type Row = Entry | Bill | Goal | Group | Line | (Settings & { id: "settings" })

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
    const r = indexedDB.open("galla", 2)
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

export async function load(): Promise<Data | null> {
  const tx = (await open()).transaction(STORES)
  const [entries, bills, goals, groups, lines, kv] = await Promise.all(STORES.map((s) => done(tx.objectStore(s).getAll())))
  const row = kv.find((r) => r.id === "settings")
  if (!row) return null
  const { id: _, ...settings } = row
  return { entries, bills, goals, groups, lines, settings }
}

export type Change = { put?: [Store, Row][]; del?: [Store, string][] }

/** Writes every change or none of them. */
export async function write({ put = [], del = [] }: Change) {
  const tx = (await open()).transaction(STORES, "readwrite")
  put.forEach(([s, r]) => tx.objectStore(s).put(r))
  del.forEach(([s, id]) => tx.objectStore(s).delete(id))
  await finished(tx)
  channel?.postMessage("changed")
}

export async function replaceAll(d: Data) {
  const tx = (await open()).transaction(STORES, "readwrite")
  STORES.forEach((s) => tx.objectStore(s).clear())
  for (const s of ROWS) d[s].forEach((r) => tx.objectStore(s).put(r))
  tx.objectStore("kv").put({ id: "settings", ...d.settings })
  await finished(tx)
  channel?.postMessage("changed")
}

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
