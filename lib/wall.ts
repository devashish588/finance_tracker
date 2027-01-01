export const WALL = "#ff8426"
/** Like an old painted house: one colour above, a second in a band below. Name, wall, band, paint on the pot, clay. */
const HOUSES: [string, string, string, string, string][] = [
  ["Genda orange", WALL, "#b0185a", "#0f6a5a", "#a5492b"],
  ["Haldi yellow", "#f7b500", "#23408f", "#12735d", "#b4532f"],
  ["Surkh red", "#cf3a30", "#0e4a48", "#ffb000", "#f2e2d2"],
  ["Rani pink", "#f0609a", "#ffb81c", "#0f6a5a", "#a5492b"],
  ["Gulabi pink", "#f7b4b6", "#8c1c2e", "#0f6a5a", "#b4532f"],
  ["Jamun plum", "#6b2d52", "#f0a030", "#0f6a5a", "#a5492b"],
  ["Neel indigo", "#2f4fa3", "#ff9a1f", "#12624f", "#a5492b"],
  ["Jodhpur blue", "#7db4ea", "#1d3c93", "#ffb000", "#a5492b"],
  ["Feroza turquoise", "#35b9b0", "#a8231c", "#ffb000", "#f2e2d2"],
  ["Neem green", "#4fa866", "#ffc21a", "#8c1c2e", "#a5492b"],
  ["Chuna limewash", "#e4e7e1", "#2b50a8", "#ffb000", "#a5492b"],
  ["Kajal black", "#2a2526", "#cf3a30", "#ffb000", "#f2e2d2"],
]
export const WALLS = HOUSES.map(([name, wall]) => [name, wall] as [string, string])

const rgb = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255)
function hsl(x: string) {
  const [a, b, c] = rgb(x)
  const M = Math.max(a, b, c), m = Math.min(a, b, c), l = (M + m) / 2, d = M - m
  const h = !d ? 0 : M === a ? (b - c) / d + 6 : M === b ? (c - a) / d + 2 : (a - b) / d + 4
  return [(h * 60) % 360, d ? (d / (1 - Math.abs(2 * l - 1))) * 100 : 0, l * 100]
}
function hex(h: number, s: number, l: number) {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  return `#${[0, 8, 4].map((n) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12
    return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0")
  }).join("")}`
}
const luminance = (x: string) =>
  rgb(x).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const better = (on: string, a: string, b: string) => (contrast(on, a) >= contrast(on, b) ? a : b)

/** The second colour for any wall. */
export function bandOf(x: string) {
  const [h, s, l] = hsl(x)
  return HOUSES.find(([, w]) => w === x.toLowerCase())?.[2] ?? (l > 45 ? hex(h + 190, Math.max(35, Math.min(s, 65)), 27) : hex(h + 190, 88, 60))
}

/** Every colour of the app for a wall, as [in light, in dark]. */
export function wallColours(x: string): Record<string, [string, string]> {
  const house = HOUSES.find(([, w]) => w === x.toLowerCase())
  const band = bandOf(x)
  const [h, s, l] = hsl(x), [bh, bs] = hsl(band)
  const t = Math.min(s, 60), deep = hex(h, t, 2)
  // Dimmed yellow and orange turn to mud, so at night those houses take the hue of their band.
  const [nh, ns] = h > 15 && h < 75 && s > 30 ? [bh, Math.min(bs, 60)] : [h, t]
  const nightWall = hex(nh, ns, l < 25 ? 13 : 17), nightBg = hex(nh, ns * 0.5, 7)
  // The ink is a dark of whichever colour is deeper, so text belongs to the house.
  const ink = hex(...(l > 30 && hsl(band)[2] < 45 ? [bh, Math.min(bs, 62), 15] : [h, t, 14]) as [number, number, number])
  const act = contrast(band, "#ffffff") >= 4.5 ? band : ink
  let bl = 33
  while (contrast(hex(bh, Math.min(bs, 66), bl), "#ffffff") < 4.5) bl--
  const nightBand = hex(bh, Math.min(bs, 66), bl)
  const nightAct = hex(bh, Math.min(bs, 85), 74)
  const wi = contrast(x, ink) >= 4.5 ? ink : better(x, deep, "#ffffff")
  const paint = house?.[3] ?? (s > 25 && h > 12 && h < 75 ? "#12624f" : "#ffb000")
  const clay = house?.[4] ?? (s > 40 && l < 66 && (h < 33 || h > 348) ? "#f2e2d2" : "#a5492b")
  return {
    wall: [x, nightWall], wi: [wi, hex(nh, Math.min(ns, 50), 93)],
    band: [band, nightBand], onband: [contrast(band, ink) >= 4.5 ? ink : better(band, hex(bh, 60, 3), "#ffffff"), "#ffffff"],
    bg: ["#ffffff", nightBg], ink: [ink, hex(nh, ns * 0.5, 95)],
    act: [act, nightAct], onact: ["#ffffff", hex(bh, Math.min(bs, 60), 9)],
    paint: [paint, paint], clay: [clay, clay],
  }
}

export function paintWall(x: string) {
  const css = Object.entries(wallColours(x)).map(([k, [day, night]]) => [`--${k}`, day === night ? day : `light-dark(${day}, ${night})`])
  for (const [k, v] of css) document.documentElement.style.setProperty(k, v)
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute("content", x)
  // So the next opening starts in the right colours. See earlyPaint.
  try { localStorage.setItem("galla-paint", JSON.stringify(css)) } catch {}
}
/** Runs in the page before the app loads. */
export const earlyPaint = `try{for(const[k,v]of JSON.parse(localStorage.getItem("galla-paint"))||[])document.documentElement.style.setProperty(k,v)}catch{}`
