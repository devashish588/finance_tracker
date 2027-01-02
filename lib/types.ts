/** All amounts are whole paise. All dates are local YYYY-MM-DD strings. */
export type Kind = "out" | "in" | "save" | "adjust"

export interface Entry {
  id: string
  date: string
  kind: Kind
  /** Positive, except "adjust", which may be negative. */
  amount: number
  cat: string
  note?: string
  goalId?: string
  /** Set on entries derived from a group; these are never saved. */
  groupId?: string
  /** What an earlier month left over. The amount is worked out again from that month, with the rules it had. See carried(). */
  then?: { from: string; payday: number; income: number; save: number; aside: number }
  at: number
}

export interface Bill {
  id: string
  name: string
  amount: number
  every: "month" | "year"
  /** 1-31; a day past the end of a month means its last day. */
  day: number
  /** 1-12, yearly bills only. */
  month?: number
  /** Date the bill was added: earlier due dates are already paid for. */
  from: string
  /** Last due date, for loans. */
  until?: string
  /** Stopped by the owner. Kept so that what was already paid stays counted. */
  ended?: boolean
}

export interface Goal {
  id: string
  name: string
  target: number
  /** Saved before Galla. */
  start: number
  done?: boolean
}

export interface Settings {
  payday: number
  /** Usual income per cycle; 0 means irregular. */
  income: number
  save: number
  /** A plan that starts at the next payday. */
  next?: { from: string; income: number; save: number }
  wall: string
  cats: string[]
  hide: boolean
  /** Start of the last cycle the app was opened in. */
  cycle: string
  /** More than one payday was missed: ask what money is really left. */
  ask?: boolean
  /** Cycle whose usual income is not assumed, because the user counted their money before it came. */
  counted?: string
  backupAt?: number
  /** Joined a group by link, and has not set up their own money yet. */
  unset?: boolean
}

export const ME = "me"
export const FUND = "fund"

export interface Person {
  id: string
  name: string
  /** No longer in the group; old lines keep their name. */
  left?: boolean
}

/** A bill a flat pays every month. Lines are added by themselves. */
export interface Repeat {
  id: string
  what: string
  amount: number
  by: string
  split: Record<string, number>
  day: number
  /** Month the next line is due, YYYY-MM. */
  next: string
}

export interface Group {
  id: string
  name: string
  type: "trip" | "flat" | "fest"
  /** The owner is always first, with id ME. */
  people: Person[]
  /** Who keeps the common money. Unset in a trip or flat without a pot. */
  holder?: string
  repeats: Repeat[]
  /** Festivals: contribution per person per month, and the months, YYYY-MM. */
  monthly?: number
  from?: string
  to?: string
  budgets?: { item: string; amount: number }[]
  closed?: boolean
  at: number
  /** Set while the group is online. On this phone the owner is still ME; `pid` is their id online, `was` the group as last seen there. */
  shared?: { pid: string; role: "manager" | "member"; members: { pid: string; role: "manager" | "member" | "waiting"; name: string | null }[]; invite?: string | null; approve?: boolean; was?: Group }
}

/** One line of a group's ledger. */
export interface Line {
  id: string
  gid: string
  date: string
  at: number
  /** give: person to fund. pay: money handed from `by` to `to`. */
  kind: "spend" | "give" | "pay"
  amount: number
  what: string
  /** A person, or FUND. */
  by: string
  to?: string
  /** Weights per person: 1 each for equal, paise for exact amounts. Not used by festivals. */
  split?: Record<string, number>
  /** Month a contribution is for. */
  month?: string
  /** Shared groups: version online, and whether I added it. */
  v?: number
  mine?: boolean
  /** Added by this phone for a monthly bill, and not touched since. */
  auto?: boolean
}

export interface Data {
  groups: Group[]
  lines: Line[]
  entries: Entry[]
  bills: Bill[]
  goals: Goal[]
  settings: Settings
}
