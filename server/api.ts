import { callback, sameSite, signOut, start, whoIs } from "./auth"
import { bringBack, emptyTrash, history, join, lookInvite, removeGroup, removeUser, setInvite, setMember, share, trash } from "./groups"
import { dropPhone, keepPhone, type News, tellGroup, tick, tryPhone, type Wish } from "./push"
import { sync } from "./sync"
import { type Env, json, Refused } from "./types"

/** `later` keeps working on something after the answer has gone out. */
export async function api(req: Request, env: Env, later: (work: Promise<unknown>) => void = () => {}): Promise<Response> {
  const site = new URL(req.url).origin
  const path = new URL(req.url).pathname.replace(/^\/api\//, "").split("/").map(decodeURIComponent)
  const db = env.DB
  if (!db || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return json({ ready: false, error: "Accounts are not switched on yet." }, 503)
  const push = env.VAPID_PUBLIC && env.VAPID_PRIVATE ? env.VAPID_PUBLIC : null
  try {
    const go = `${req.method} ${path[0]}`
    if (go === "GET auth" && path[1] === "start") return await start(req, env)
    if (go === "GET auth" && path[1] === "callback") return await callback(req, env, db)
    if (go === "POST tick" && push) {
      if (!env.TICK_KEY || req.headers.get("authorization") !== `Bearer ${env.TICK_KEY}`) throw new Refused(403, "Not found.")
      await emptyTrash(db)
      return json(await tick(db, env, site))
    }
    if (req.method !== "GET") sameSite(req)
    if (go === "POST auth" && path[1] === "out") return await signOut(req, db)
    const user = await whoIs(req, db)
    if (go === "GET me") return json({ ready: true, user, ...(push && { push }) })
    if (!user) throw new Refused(401, "Please sign in.")
    if (Number(req.headers.get("content-length")) > 8e6) throw new Refused(413, "Too much at once.")
    const body = async () => {
      const x = await req.json().catch(() => null)
      if (!x || typeof x !== "object") throw new Refused(400, "That could not be read.")
      return x as never
    }
    if (go === "DELETE me") {
      await removeUser(db, user)
      return await signOut(req, db)
    }
    const news: News[] = []
    const tell = () => push && news.length && later(tellGroup(db, env, site, user, news).catch((e) => console.error(e)))
    if (go === "POST sync") {
      const answer = await sync(db, user, await body(), news)
      tell()
      return json(answer)
    }
    if (push && path[0] === "push") {
      const b = (await body()) as Wish & { endpoint?: string }
      if (req.method === "POST" && path[1] === "try") return json(await tryPhone(db, env, site, user, b.endpoint))
      if (req.method === "POST") return json(await keepPhone(db, user, b))
      if (req.method === "DELETE") return json(await dropPhone(db, user, b.endpoint))
    }
    if (go === "GET join") return json(await lookInvite(db, user, path[1]))
    if (go === "POST join") {
      const answer = await join(db, user, path[1], await body(), news)
      tell()
      return json(answer)
    }
    if (go === "GET trash") return json(await trash(db, user))
    if (go === "POST trash" && path[1]) return json(await bringBack(db, user, path[1]))
    if (go === "POST groups" && !path[1]) return json(await share(db, user, await body()))
    if (go === "DELETE groups" && path[1]) return json(await removeGroup(db, user, path[1]))
    if (go === "POST groups" && path[2] === "invite") return json(await setInvite(db, user, path[1], await body()))
    if (go === "POST groups" && path[2] === "members") {
      const { pid, to } = (await body()) as { pid: string; to: "member" }
      return json(await setMember(db, user, path[1], String(pid), to))
    }
    if (go === "GET groups" && path[2] === "history") return json(await history(db, user, path[1], Number(new URL(req.url).searchParams.get("before"))))
    throw new Refused(404, "Not found.")
  } catch (e) {
    if (e instanceof Refused) return json({ error: e.message }, e.status)
    console.error(e)
    return json({ error: "Something went wrong. Your data on this phone is safe." }, 500)
  }
}
