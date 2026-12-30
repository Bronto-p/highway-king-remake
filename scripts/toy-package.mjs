import { readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { extname, relative, resolve } from "node:path"
import { zipSync, unzipSync } from "fflate"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const dist = resolve(root, "dist")
const output = resolve(root, "release/highway-king-remake-toy.zip")
const extensions = new Set([
  ".html",
  ".js",
  ".css",
  ".json",
  ".mp3",
  ".png",
  ".svg",
  ".webp",
  ".glb",
  ".wasm",
  ".woff2",
])
const sdk = "//s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js"
const files = {}
const expect = (pass, message) => {
  if (!pass) throw new Error(message)
}
function collect(path) {
  for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    const absolute = resolve(path, entry.name)
    const key = relative(dist, absolute).replaceAll("\\", "/")
    expect(!entry.name.startsWith(".") && !entry.isSymbolicLink(), "Hidden or linked artifact: " + key)
    if (entry.isDirectory()) {
      collect(absolute)
      continue
    }
    expect(entry.isFile() && extensions.has(extname(entry.name)), "Unexpected Toy extension: " + key)
    const bytes = readFileSync(absolute)
    expect(bytes.length > 0, "Empty file: " + key)
    if (/\.(js|css|html)$/.test(key)) {
      const body = bytes.toString()
      expect(
        !/localhost|127\.0\.0\.1|ws:\/\/|\.ktx2\b|sourceMappingURL=/i.test(body),
        "Development-only or unsupported URL in " + key,
      )
    }
    files[key] = bytes
  }
}
collect(dist)
const index = files["index.html"]?.toString()
expect(
  index?.includes('<script src="' + sdk + '" async></script>'),
  "Missing asynchronous Bilibili Toy SDK",
)
for (const [, ref] of index.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (ref === sdk || ref === "data:,") continue
  expect(
    ref.startsWith("./") && files[ref.slice(2)] !== undefined,
    "Broken or non-relative entry URL: " + ref,
  )
}
expect(Object.keys(files).length <= 2000, "Too many Toy files")
expect(files["audio/tidal-drive.mp3"], "Missing original driving loop")
const size = Object.values(files).reduce((n, b) => n + b.length, 0)
const data = zipSync(files, { level: 9, mtime: new Date(2020, 0, 1) })
expect(size < 50_000_000 && data.length < 50_000_000, "50 MB limit exceeded")
const unpacked = unzipSync(data)
for (const [name, bytes] of Object.entries(files))
  expect(bytes.equals(unpacked[name]), "Zip roundtrip failed for " + name)
mkdirSync(resolve(root, "release"), { recursive: true })
writeFileSync(output, data)
const hash = createHash("sha256").update(data).digest("hex")
console.log(
  "Toy ZIP",
  JSON.stringify({ files: Object.keys(files), bytes: data.length, unpacked: size, sha256: hash }),
)
