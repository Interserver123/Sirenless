// Render an SVG to a PNG of a given size with headless Edge (transparent background). Windows only.
// Usage: node brand/render.mjs <in.svg> <out.png> <size>
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

export function render(svgPath, outPath, size) {
  const svg = readFileSync(svgPath, 'utf8')
  const html = resolve(dirname(svgPath), `.render-${size}.html`)
  writeFileSync(
    html,
    `<!doctype html><html><head><style>html,body{margin:0;background:transparent;overflow:hidden}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svg}</body></html>`,
  )
  mkdirSync(dirname(resolve(outPath)), { recursive: true })
  const profile = resolve(dirname(svgPath), '.edge-profile')
  execFileSync(EDGE, [
    '--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--default-background-color=00000000', `--window-size=${size},${size}`,
    `--screenshot=${resolve(outPath)}`, pathToFileURL(html).href,
  ], { stdio: 'ignore', timeout: 30000 })
  rmSync(html, { force: true })
}

if (process.argv[2] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  render(process.argv[2], process.argv[3], Number(process.argv[4] ?? 1024))
}
