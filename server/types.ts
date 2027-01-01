/** The part of Cloudflare D1 that Galla uses. */
export interface Statement {
  bind(...values: (string | number | null)[]): Statement
  first<T>(): Promise<T | null>
  all<T>(): Promise<{ results: T[] }>
  run(): Promise<unknown>
}
export interface Database {
  prepare(sql: string): Statement
  /** Runs every statement, or none. */
  batch(statements: Statement[]): Promise<unknown>
}
export interface Env {
  DB?: Database
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  /** Reminders stay hidden until these three exist. TICK_KEY is known only to the timer. */
  VAPID_PUBLIC?: string
  VAPID_PRIVATE?: string
  TICK_KEY?: string
}
export interface User { id: string; name: string }
export type Role = "manager" | "member" | "waiting"

/** An answer for the person using the app. */
export class Refused extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}
export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } })
