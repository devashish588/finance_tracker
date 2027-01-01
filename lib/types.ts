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
}

export interface Data {
  entries: Entry[]
  bills: Bill[]
  goals: Goal[]
  settings: Settings
}
