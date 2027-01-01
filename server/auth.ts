import { type Database, type Env, json, Refused, type User } from "./types"

const DAY = 864e5
const SESSION = "__Host-galla"
const TRIP = "__Host-galla-signin"

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "")
export const secret = (bytes = 32) => b64(crypto.getRandomValues(new Uint8Array(bytes)))
const sha = async (s: string) => b64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))
const cookie = (name: string, value: string, age: number) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`
const read = (req: Request, name: string) => req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1)

export async function whoIs(req: Request, db: Database): Promise<User | null> {
  const token = read(req, SESSION)
  if (!token) return null
  return db.prepare("SELECT u.id, u.name FROM sessions s JOIN users u ON u.id = s.user WHERE s.hash = ? AND s.until > ?").bind(await sha(token), Date.now()).first<User>()
}

/** Only paths inside Galla, so the link cannot send people to another site. */
const inside = (to: string | null) => (to && /^\/(?![/\\])[\w\-/#?=&.%]*$/.test(to) ? to : "/")

export async function start(req: Request, env: Env) {
  const url = new URL(req.url)
  const state = secret(), verifier = secret(48), nonce = secret()
  const google = new URL("https://accounts.google.com/o/oauth2/v2/auth")
  google.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!, redirect_uri: `${url.origin}/api/auth/callback`, response_type: "code", scope: "openid profile",
    state, nonce, code_challenge: await sha(verifier), code_challenge_method: "S256", prompt: "select_account",
  }).toString()
  const trip = encodeURIComponent(JSON.stringify({ state, verifier, nonce, to: inside(url.searchParams.get("to")) }))
  return new Response(null, { status: 302, headers: { location: google.toString(), "set-cookie": cookie(TRIP, trip, 600), "cache-control": "no-store" } })
}

export async function callback(req: Request, env: Env, db: Database) {
  const url = new URL(req.url)
  const home = (why: string) => new Response(null, { status: 302, headers: { location: `/?signin=${why}`, "set-cookie": cookie(TRIP, "", 0), "cache-control": "no-store" } })
  let trip: { state: string; verifier: string; nonce: string; to: string }
  try {
    trip = JSON.parse(decodeURIComponent(read(req, TRIP)!))
  } catch {
    return home("expired")
  }
  const code = url.searchParams.get("code")
  if (!code) return home("cancelled")
  if (!trip.state || url.searchParams.get("state") !== trip.state) return home("expired")
  const answer = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, redirect_uri: `${url.origin}/api/auth/callback`, grant_type: "authorization_code", code_verifier: trip.verifier }),
  })
  if (!answer.ok) return home("failed")
  // This comes straight from Google over HTTPS, so the contents are checked but not the signature (OpenID Connect Core 3.1.3.7).
  const { id_token } = (await answer.json()) as { id_token: string }
  const body = id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")
  const id = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0)))) as { iss: string; aud: string; exp: number; nonce: string; sub: string; name?: string }
  if (!/^(https:\/\/)?accounts\.google\.com$/.test(id.iss) || id.aud !== env.GOOGLE_CLIENT_ID || id.exp * 1000 < Date.now() || id.nonce !== trip.nonce || !id.sub) return home("failed")
  const name = (id.name ?? "").trim().slice(0, 40) || "Galla user"
  await db.prepare("INSERT INTO users (id, google, name, at) VALUES (?, ?, ?, ?) ON CONFLICT (google) DO NOTHING").bind(crypto.randomUUID(), id.sub, name, Date.now()).run()
  const user = (await db.prepare("SELECT id, name FROM users WHERE google = ?").bind(id.sub).first<User>())!
  const token = secret()
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE until < ?").bind(Date.now()),
    db.prepare("INSERT INTO sessions (hash, user, until) VALUES (?, ?, ?)").bind(await sha(token), user.id, Date.now() + 180 * DAY),
  ])
  const headers = new Headers({ location: trip.to, "cache-control": "no-store" })
  headers.append("set-cookie", cookie(TRIP, "", 0))
  headers.append("set-cookie", cookie(SESSION, token, (180 * DAY) / 1000))
  return new Response(null, { status: 302, headers })
}

export async function signOut(req: Request, db: Database) {
  const token = read(req, SESSION)
  if (token) await db.prepare("DELETE FROM sessions WHERE hash = ?").bind(await sha(token)).run()
  return json({ ok: true }, 200, { "set-cookie": cookie(SESSION, "", 0) })
}

/** Other sites cannot send this header, or a matching Origin, with the person's cookie. */
export function sameSite(req: Request) {
  const origin = req.headers.get("origin")
  if (req.headers.get("x-galla") !== "1" || (origin && origin !== new URL(req.url).origin)) throw new Refused(403, "Please open Galla again and retry.")
}
