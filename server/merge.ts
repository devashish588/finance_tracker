import type { Group } from "../lib/types"

type Row = Record<string, unknown>
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** Lists whose items have a name of their own are merged item by item. */
const KEY: Record<string, string> = { people: "id", repeats: "id", budgets: "item" }

function rows(was: Row[], mine: Row[], theirs: Row[], key: string) {
  const find = (list: Row[], k: unknown) => list.find((x) => x[key] === k)
  const kept = theirs.filter((t) => find(mine, t[key]) || !find(was, t[key])).map((t) => {
    const m = find(mine, t[key])
    return m ? fields(find(was, t[key]) ?? t, m, t) : t
  })
  return [...kept, ...mine.filter((m) => !find(theirs, m[key]) && !same(m, find(was, m[key])))]
}
function fields(was: Row, mine: Row, theirs: Row): Row {
  const out = { ...theirs }
  for (const k of new Set([...Object.keys(was), ...Object.keys(mine)])) {
    if (same(was[k], mine[k])) continue
    if (KEY[k]) out[k] = rows((was[k] ?? []) as Row[], (mine[k] ?? []) as Row[], (theirs[k] ?? []) as Row[], KEY[k])
    else if (mine[k] === undefined) delete out[k]
    else out[k] = mine[k]
  }
  return out
}
/** Puts one person's changes, made since `was`, on top of what the others have now. */
export const mergeSettings = (was: Group, mine: Group, theirs: Group) => fields(was as unknown as Row, mine as unknown as Row, theirs as unknown as Row) as unknown as Group
