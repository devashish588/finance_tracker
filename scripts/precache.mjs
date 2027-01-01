// After the build: tells the service worker exactly which files to keep for offline use.
import { createHash } from "node:crypto"
import { readdirSync, readFileSync, writeFileSync } from "node:fs"

const files = readdirSync("out/_next/static", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => `${f.parentPath}/${f.name}`.replace(/^out/, ""))
const list = ["/", "/manifest.webmanifest", "/icon-192.png", "/pot.webp", ...files].sort()
const version = createHash("sha256").update(JSON.stringify(list)).update(readFileSync("out/index.html")).digest("hex").slice(0, 12)
const sw = readFileSync("out/sw.js", "utf8")
const ready = sw.replace('"dev"', `"${version}"`).replace("const FILES = []", `const FILES = ${JSON.stringify(list)}`)
if (ready === sw) throw new Error("sw.js has no FILES list to fill")
writeFileSync("out/sw.js", ready)
console.log(`Offline: ${list.length} files, version ${version}`)
