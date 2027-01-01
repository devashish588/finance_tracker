import { hi } from "./hi"

export type Lang = "en" | "hi"
let lang: Lang = "en"
const KEY = "galla-lang"

/** The saved language, or Hindi when the phone itself is in Hindi. */
export function savedLang(): Lang {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === "en" || saved === "hi") return saved
  } catch {}
  return navigator.language.startsWith("hi") ? "hi" : "en"
}
export function setLang(next: Lang) {
  lang = next
  document.documentElement.lang = next === "hi" ? "hi-IN" : "en-IN"
  try {
    localStorage.setItem(KEY, next)
  } catch {}
}
export const currentLang = () => lang
/** For dates. Digits stay 0-9 in both languages. */
export const locale = () => (lang === "hi" ? "hi-IN-u-nu-latn" : "en-GB")

type Part = string | number | false | null | undefined
/** The phrase in the chosen language. {0}, {1} are filled from `parts`. English is the key, and the fallback. */
export function t(phrase: string, parts: Part[] = []) {
  const text = lang === "hi" ? (hi[phrase] ?? phrase) : phrase
  return text.replace(/\{(\d)\}/g, (_, n) => { const p = parts[Number(n)]; return p == null || p === false ? "" : String(p) })
}
