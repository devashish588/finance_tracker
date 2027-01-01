import { callback, sameSite, signOut, start, whoIs } from "./auth"
import { history, join, lookInvite, removeGroup, removeUser, setInvite, setMember, share } from "./groups"
import { sync } from "./sync"
import { type Env, json, Refused } from "./types"

export async function api(req: Request, env: Env): Promise<Response> {
  const path = new URL(req.url).pathname.replace(/^\/api\//, "").split("/").map(decodeURIComponent)
  const db = env.DB
  if (!db || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return json({ ready: false, error: "Accounts are not switched on yet." }, 503)
  try {
    const go = `${req.method} ${path[0]}`
    if (go === "GET auth" && path[1] === "start") return await start(req, env)
    if (go === "GET auth" && path[1] === "callback") return await callback(req, env, db)
    if (req.method !== "GET") sameSite(req)
    if (go === "POST auth" && path[1] === "out") return await signOut(req, db)
    const user = await whoIs(req, db)
    if (go === "GET me") return json({ ready: true, user })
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
    if (go === "POST sync") return json(await sync(db, user, await body()))
    if (go === "GET join") return json(await lookInvite(db, user, path[1]))
    if (go === "POST join") return json(await join(db, user, path[1], await body()))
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
