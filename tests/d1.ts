import { readFileSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"
import type { Database, Statement } from "../server/types"

/** Cloudflare D1, played by the same SQLite engine in memory. */
export function fakeD1(): Database {
  const db = new DatabaseSync(":memory:")
  db.exec(readFileSync("server/schema.sql", "utf8"))
  const now = new WeakMap<Statement, () => unknown>()
  const make = (sql: string, values: (string | number | null)[] = []): Statement => {
    const s: Statement = {
      bind: (...v) => make(sql, v),
      first: async <T,>() => (db.prepare(sql).get(...values) as T) ?? null,
      all: async <T,>() => ({ results: db.prepare(sql).all(...values) as T[] }),
      run: async () => db.prepare(sql).run(...values),
    }
    now.set(s, () => db.prepare(sql).run(...values))
    return s
  }
  return {
    prepare: (sql) => make(sql),
    async batch(statements) {
      db.exec("BEGIN")
      try {
        for (const s of statements) now.get(s)!()
        db.exec("COMMIT")
      } catch (e) {
        db.exec("ROLLBACK")
        throw e
      }
    },
  }
}
