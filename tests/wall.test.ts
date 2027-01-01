import { readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { STORY, storyAt } from "../lib/galla"
import { contrast, wallColours, WALLS } from "../lib/wall"

// The twelve houses, and a spread of colours someone could pick for themselves.
const own = Array.from({ length: 64 }, (_, i) => `#${[i >> 4, (i >> 2) & 3, i & 3].map((n) => (n * 85).toString(16).padStart(2, "0")).join("")}`)
it.each(["light", "dark"])("keeps text readable on every wall, %s", (mode) => {
  const m = mode === "light" ? 0 : 1
  const poor = [...WALLS.map(([, c]) => c), ...own].flatMap((x) => {
    const c = wallColours(x)
    return ([["wi", "wall", 4.5], ["onband", "band", 4.5], ["ink", "bg", 7], ["onact", "act", 4.5], ["act", "bg", 3]] as const)
      .filter(([a, b, least]) => contrast(c[a][m], c[b][m]) < least)
      .map(([a, b]) => `${x} ${a} on ${b} ${contrast(c[a][m], c[b][m]).toFixed(2)}`)
  })
  expect(poor).toEqual([])
})
it("tells a month whose sums are right", () => {
  const all = Array.from({ length: 501 }, (_, i) => storyAt(i / 500))
  expect(STORY.daily * STORY.days).toBe(STORY.money)
  expect(all.filter((s) => s.act === 1).at(-1)).toMatchObject({ day: STORY.gone, left: 0 })
  expect(all.at(-1)).toMatchObject({ act: 2, day: STORY.days, left: STORY.daily })
  expect(all.every((s, i) => !i || s.act > all[i - 1].act || s.day >= all[i - 1].day)).toBe(true)
})

it.each(["light", "dark"])("keeps text readable through the glass, %s", (mode) => {
  const m = mode === "light" ? 0 : 1
  const css = readFileSync("app/globals.css", "utf8")
  const clear = Number(css.match(/--glass: color-mix\(in srgb, var\(--bg\) (\d+)%/)![1]) / 100
  const mix = (a: string, b: string, k: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * k + parseInt(b.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, "0")).join("")}`
  const named = (k: string) => css.slice(css.indexOf("Frosted glass")).match(new RegExp(`--${k}: light-dark\\((#\\w+), (#\\w+)\\)`))![m + 1]
  const poor = [...WALLS.map(([, c]) => c), ...own].flatMap((x) => {
    const c = wallColours(x), bg = c.bg[m], ink = c.ink[m]
    // What can be behind: the wall, the band, the lime lines, the pot and its gold.
    return [c.wall[m], c.band[m], "#fff4da", c.paint[m], c.clay[m], "#e0a030", ...(m ? [] : ["#1c0a04"])].flatMap((back) => {
      const glass = mix(bg, back, clear)
      return ([["ink", ink, 7], ["soft", mix(ink, bg, 0.9), 4.5], ["in", named("in"), 4.5], ["bad", named("bad"), 4.5], ["act", c.act[m], 3], ["edge", mix(ink, bg, 0.64), 3]] as [string, string, number][])
        .filter(([, text, least]) => contrast(text, glass) < least).map(([k, text]) => `${x} ${k} over ${back} ${contrast(text, glass).toFixed(2)}`)
    })
  })
  expect([poor.length, ...poor.slice(0, 12)]).toEqual([0])
})
