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
