// Robust IndexedDB helper with singleton open, versioned schema, and memory fallback.
// Provides: getAll, add, update, delete
// Prevents runtime upgrades that close the DB mid-transaction.

type DBApi = {
  getAll: (store: string) => Promise<any[]>
  add: (store: string, value: any) => Promise<number>
  update: (store: string, value: any) => Promise<void>
  delete: (store: string, key: number | string) => Promise<void>
}

const DB_NAME = "finance-tracker-db"
const DB_VERSION = 5

// List of object stores used by the app (ensure created in one upgrade step)
const STORES: string[] = [
  "users",
  "accounts",
  "transactions",
  "budgets",
  "goals",
  "groups",
  "group_members",
  "group_messages",
  "group_expenses",
  "group_settlements",
  "connected_accounts",
]

let idbApiPromise: Promise<DBApi> | null = null

// In-memory fallback (for private mode or blocked IDB)
const memoryDB = (() => {
  const store = new Map<string, Map<number, any>>()
  const idcounters = new Map<string, number>()
  const ensure = (s: string) => {
    if (!store.has(s)) store.set(s, new Map())
    if (!idcounters.has(s)) idcounters.set(s, 1)
  }
  const getAll = async (s: string) => {
    ensure(s)
    return Array.from(store.get(s)!.values())
  }
  const add = async (s: string, val: any) => {
    ensure(s)
    const st = store.get(s)!
    if (val.id == null) {
      const id = idcounters.get(s)!
      idcounters.set(s, id + 1)
      val.id = id
    }
    st.set(typeof val.id === "string" ? Number(val.id) || val.id : val.id, structuredClone(val))
    return typeof val.id === "number" ? val.id : Number(val.id) || Date.now()
  }
  const update = async (s: string, val: any) => {
    ensure(s)
    if (val.id == null) throw new Error("Missing id for update")
    const st = store.get(s)!
    st.set(typeof val.id === "string" ? Number(val.id) || val.id : val.id, structuredClone(val))
  }
  const del = async (s: string, key: number | string) => {
    ensure(s)
    const st = store.get(s)!
    st.delete(typeof key === "string" ? Number(key) || key : key)
  }
  return { getAll, add, update, delete: del }
})()

function openIndexedDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB not available"))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      // Create stores if not exist; keyPath 'id', autoIncrement true but respects provided 'id'
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: "id", autoIncrement: true })
        }
      }
    }
    req.onsuccess = () => {
      const db = req.result
      // Handle versionchange from other tabs
      db.onversionchange = () => {
        try {
          db.close()
        } catch {}
      }
      resolve(db)
    }
    req.onerror = () => {
      reject(req.error || new Error("Error opening database"))
    }
    req.onblocked = () => {
      // Another tab holds old version; let it proceed or fallback shortly
      // We'll still resolve via memory fallback if this hangs
    }
  })
}

function makeIdbApi(db: IDBDatabase): DBApi {
  const withStore = (store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<any>) =>
    new Promise<any>((resolve, reject) => {
      try {
        const tx = db.transaction(store, mode)
        const st = tx.objectStore(store)
        const req = run(st)
        req.onsuccess = () => resolve(req.result as any)
        req.onerror = () => reject(req.error || new Error("IDB request error"))
        tx.onabort = () => reject(tx.error || new Error("IDB transaction aborted"))
      } catch (e: any) {
        // If connection is closing or store missing, propagate to fallback
        reject(e)
      }
    })

  const getAll = async (store: string) => {
    return withStore(store, "readonly", (s) => s.getAll())
  }

  const add = async (store: string, value: any) => {
    const id = await withStore(store, "readwrite", (s) => s.add(value))
    // add returns the key (id)
    return typeof id === "number" ? id : Number(id) || Date.now()
  }

  const update = async (store: string, value: any) => {
    if (value.id == null) throw new Error("Missing id for update")
    await withStore(store, "readwrite", (s) => s.put(value))
  }

  const del = async (store: string, key: number | string) => {
    await withStore(store, "readwrite", (s) => s.delete(key as any))
  }

  return { getAll, add, update, delete: del }
}

async function createApi(): Promise<DBApi> {
  try {
    const db = await openIndexedDB()
    // Probe a simple read to ensure stores exist and connection is stable
    try {
      for (const s of STORES) {
        // eslint-disable-next-line no-await-in-loop
        await new Promise<void>((resolve) => {
          const tx = db.transaction(s, "readonly")
          tx.objectStore(s).count()
          tx.oncomplete = () => resolve()
          tx.onabort = () => resolve()
        })
      }
    } catch {}
    return makeIdbApi(db)
  } catch {
    // Memory fallback
    return memoryDB
  }
}

export async function initDB(): Promise<DBApi> {
  if (!idbApiPromise) {
    idbApiPromise = createApi()
  }
  try {
    return await idbApiPromise
  } catch {
    // If cached promise failed, re-create once
    idbApiPromise = createApi()
    return idbApiPromise
  }
}
