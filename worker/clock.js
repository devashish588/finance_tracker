// Cloudflare Pages has no timer of its own. This tiny Worker, "galla-clock", knocks every 15 minutes and Galla does the rest.
export default {
  async scheduled(_event, env) {
    const r = await fetch(`${env.SITE}/api/tick`, { method: "POST", headers: { authorization: `Bearer ${env.TICK_KEY}` } })
    if (!r.ok) throw new Error(`Galla answered ${r.status}`)
  },
}
