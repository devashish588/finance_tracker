export const HALDI = "#f7b500"
export const WALLS: [string, string][] = [
  ["Haldi yellow", HALDI], ["Genda orange", "#ff8426"], ["Surkh red", "#cf3a30"], ["Rani pink", "#f0609a"],
  ["Gulabi pink", "#f7b4b6"], ["Jamun plum", "#6b2d52"], ["Neel indigo", "#2f4fa3"], ["Jodhpur blue", "#7db4ea"],
  ["Feroza turquoise", "#35b9b0"], ["Neem green", "#4fa866"], ["Chuna limewash", "#e4e7e1"], ["Kajal black", "#2a2526"],
]

const rgb = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255)
function hsl(x: string) {
  const [a, b, c] = rgb(x)
  const M = Math.max(a, b, c), m = Math.min(a, b, c), l = (M + m) / 2, d = M - m
  const h = !d ? 0 : M === a ? (b - c) / d + 6 : M === b ? (c - a) / d + 2 : (a - b) / d + 4
  return [(h * 60) % 360, d ? (d / (1 - Math.abs(2 * l - 1))) * 100 : 0, l * 100]
}
const luminance = (x: string) =>
  rgb(x).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)

/** CSS colours for any wall, in light and dark. Haldi uses the hand-picked values in globals.css. */
export function wallVars(x: string): Record<string, string> {
  const keys = ["wall", "wi", "bg", "ink", "act", "onact", "paint", "clay"]
  if (x.toLowerCase() === HALDI) return Object.fromEntries(keys.map((k) => [`--${k}`, ""]))
  const [h, s, l] = hsl(x)
  const t = Math.min(s, 60), y = luminance(x), darkText = (y + 0.05) / 0.051 > 1.05 / (y + 0.05)
  return {
    "--wall": `light-dark(${x}, hsl(${h} ${t}% ${l < 25 ? 17 : 21}%))`,
    "--wi": `light-dark(${darkText ? `hsl(${h} ${t}% 2%)` : "#fff"}, hsl(${h} ${Math.min(s, 80)}% 90%))`,
    "--bg": `light-dark(#fff, hsl(${h} ${t * 0.6}% 7%))`,
    "--ink": `light-dark(hsl(${h} ${t}% 13%), hsl(${h} ${t * 0.6}% 94%))`,
    "--act": `light-dark(hsl(${h} ${t}% 15%), hsl(${h} ${Math.min(s, 85)}% 72%))`,
    "--onact": `light-dark(#fff, hsl(${h} ${t}% 10%))`,
    "--paint": s > 25 && h > 12 && h < 75 ? "#12624f" : "#ffb000",
    "--clay": s > 40 && l < 66 && (h < 33 || h > 348) ? "#f2e2d2" : "#a5492b",
  }
}

export function paintWall(x: string) {
  for (const [k, v] of Object.entries(wallVars(x))) document.documentElement.style.setProperty(k, v)
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute("content", x)
}
