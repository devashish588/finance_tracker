import "fake-indexeddb/auto"
import { expect, it } from "vitest"
import { load } from "../lib/store"

it("keeps everything saved by version 1", async () => {
  await new Promise<void>((ok) => {
    const r = indexedDB.open("galla", 1)
    r.onupgradeneeded = () => ["entries", "bills", "goals", "kv"].forEach((s) => r.result.createObjectStore(s, { keyPath: "id" }))
    r.onsuccess = () => {
      const tx = r.result.transaction(["entries", "kv"], "readwrite")
      tx.objectStore("entries").put({ id: "a", amount: 5 })
      tx.objectStore("kv").put({ id: "settings", payday: 1 })
      tx.oncomplete = () => (r.result.close(), ok())
    }
  })
  expect(await load()).toMatchObject({ entries: [{ id: "a" }], groups: [], lines: [], settings: { payday: 1 } })
})
