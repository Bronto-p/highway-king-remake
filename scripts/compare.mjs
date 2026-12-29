// Assemble a local-only comparison page without altering the reference screenshots.
import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
const stage = process.argv[2]
if (!/^m[1-9][0-9]*$/.test(stage)) throw new Error("Use node scripts/compare.mjs m1")
const sizes = ["390x420", "390x844", "844x390", "1280x720"]
const dest = resolve("docs/compare/private")
mkdirSync(dest, { recursive: true })
const pairs = sizes.map((size) => {
  const ref = resolve("docs/original/" + (size.startsWith("390") ? "portrait-" : "host-") + size + ".png")
  const game = resolve("docs/compare/" + stage + "/" + stage + "-drive-" + size + ".jpg")
  if (!existsSync(ref) || !existsSync(game)) throw new Error("Missing local evidence at " + size)
  return `<section><h2>${size.replace("x", " × ")} <small>CSS px</small></h2><div class="pair">
  <figure><figcaption>参考体验 · B 站桌面宿主</figcaption><img alt="桌面宿主参考实拍" src="${ref}"></figure>
  <figure><figcaption>潮汐公路 · 本地游戏</figcaption><img alt="潮汐公路实拍" src="${game}"></figure></div></section>`
})
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>视口实测 · ${stage.toUpperCase()}</title><style>
body{margin:0;font-family:var(--font-sans,system-ui,sans-serif)}
h2{font-size:16px;margin:10px 0 4px}
small,figcaption,p{font-size:12px;color:var(--muted-foreground,#657584);font-weight:500}
p{line-height:1.65;margin:4px 0 10px}
section{break-inside:avoid;margin-bottom:16px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:9px}
figure{margin:0;min-width:0}figcaption{margin-bottom:6px}img{width:100%;display:block;border-radius:6px}
</style><body><p>同一外窗的原始截图。左侧含网页工具栏，实际游戏框比外窗窄 70 像素、矮 12 像素。右侧使用完整游戏视口。两次驾驶的车速、天气与路线不同。</p>${pairs.join("")}</body></html>`
writeFileSync(resolve(dest, stage + ".html"), html)
