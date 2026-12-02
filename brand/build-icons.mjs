// Builds every app icon from one source design (Windows: needs Edge + PowerShell, run from repo root).
//   node brand/build-icons.mjs
// Outputs: brand/icon.svg (master), apps/ui/public/favicon.svg, Tauri desktop icons (via `tauri icon`),
// Android legacy + adaptive launcher icons.
//
// The mark: a small ship on a night sea, one lantern lit at the masthead, its light reflected on calm water.
// Ulysses' ship, tied to its course; the one warm light is the one thing that matters.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { render } from './render.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const tmp = resolve(here, '.out')
rmSync(tmp, { recursive: true, force: true })
mkdirSync(tmp, { recursive: true })

const C = { lantern: '#F0A93B', foam: '#EDE6DA', sand: '#CDB78E', tide: '#3BB8A9', hull: '#232B38' }
const HORIZON = 634 // y of the waterline in the 1024 design

const defs = (horizonFrac, glow) => `
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0C111B"/>
      <stop offset="${horizonFrac}" stop-color="#151D2A"/>
      <stop offset="${horizonFrac}" stop-color="#0A0E15"/>
      <stop offset="1" stop-color="#06080C"/>
    </linearGradient>
    <radialGradient id="glow" cx="${glow.x}" cy="${glow.y}" r="${glow.r}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${C.lantern}" stop-opacity="0.42"/>
      <stop offset="0.35" stop-color="${C.lantern}" stop-opacity="0.12"/>
      <stop offset="1" stop-color="${C.lantern}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="horizon" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${C.tide}" stop-opacity="0"/>
      <stop offset="0.5" stop-color="${C.tide}" stop-opacity="0.95"/>
      <stop offset="1" stop-color="${C.tide}" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="sail" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${C.foam}" stop-opacity="0.95"/>
      <stop offset="1" stop-color="${C.sand}" stop-opacity="0.75"/>
    </linearGradient>
    <clipPath id="tile"><rect width="1024" height="1024" rx="232"/></clipPath>
  </defs>`

const sea = (horizonY) => `
    <rect width="1024" height="1024" fill="url(#sky)"/>
    <rect x="40" y="${horizonY - 3}" width="944" height="7" fill="url(#horizon)"/>`

const glowCircle = (g) => `<circle cx="${g.x}" cy="${g.y}" r="${g.r}" fill="url(#glow)"/>`

// the ship, lantern and reflection (drawn over the sea)
const ship = `
    <path d="M494 318 C 452 400, 396 488, 330 574 L 494 574 Z" fill="${C.foam}" fill-opacity="0.26"/>
    <path d="M530 262 C 616 344, 690 460, 722 574 L 530 574 Z" fill="url(#sail)"/>
    <rect x="501" y="214" width="22" height="384" rx="11" fill="${C.foam}"/>
    <path d="M276 592 H 760 C 738 634, 694 656, 640 656 H 396 C 342 656, 298 634, 276 592 Z" fill="${C.hull}"/>
    <path d="M276 592 H 760 C 757 598, 753 604, 749 609 H 287 C 283 604, 279 598, 276 592 Z" fill="${C.lantern}"/>
    <circle cx="512" cy="192" r="42" fill="${C.lantern}"/>
    <circle cx="500" cy="180" r="12" fill="#FFF3DC" fill-opacity="0.6"/>
    <g fill="${C.lantern}">
      <rect x="446" y="684" width="132" height="12" rx="6" fill-opacity="0.75"/>
      <rect x="466" y="716" width="92" height="11" rx="5.5" fill-opacity="0.55"/>
      <rect x="480" y="754" width="64" height="10" rx="5" fill-opacity="0.4"/>
      <rect x="492" y="790" width="40" height="9" rx="4.5" fill-opacity="0.26"/>
      <rect x="500" y="824" width="24" height="8" rx="4" fill-opacity="0.15"/>
    </g>`

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${body}\n</svg>\n`

// 1) master tile: rounded square with transparent corners (desktop, favicon, legacy launcher)
const BIG = 1.12 // the ship a little larger on the tile so it reads at 32 px
const bigShip = `<g transform="translate(512 ${HORIZON}) scale(${BIG}) translate(-512 -${HORIZON})">${ship}</g>`
const glow = { x: 512, y: Math.round(HORIZON - (HORIZON - 192) * BIG), r: 340 }
const tileSvg = svg(`${defs(HORIZON / 1024, glow)}
  <g clip-path="url(#tile)">${sea(HORIZON)}
    ${glowCircle(glow)}${bigShip}
  </g>`)

// 2) Android adaptive: background = full-bleed sea; foreground = the ship scaled into the 66/108 safe zone
const S = 0.74
const CY = 440 // centre of the ship's bounding box in the design
const map = (y) => Math.round(512 + (y - CY) * S)
const fgGlow = { x: 512, y: map(192), r: Math.round(320 * S) }
const bgSvg = svg(`${defs(map(HORIZON) / 1024, fgGlow)}${sea(map(HORIZON))}
  ${glowCircle(fgGlow)}`)
const fgSvg = svg(`${defs(0.5, glow)}
  <g transform="translate(512 512) scale(${S}) translate(-512 -${CY})">${ship}
  </g>`)

writeFileSync(resolve(here, 'icon.svg'), tileSvg)
writeFileSync(resolve(root, 'apps/ui/public/favicon.svg'), tileSvg)
for (const [name, s] of [['tile', tileSvg], ['fg', fgSvg], ['bg', bgSvg]]) {
  writeFileSync(resolve(tmp, `${name}.svg`), s)
  render(resolve(tmp, `${name}.svg`), resolve(tmp, `${name}.png`), 1024)
}

// High-quality downscale via System.Drawing (keeps alpha).
function resize(src, dst, size) {
  mkdirSync(dirname(dst), { recursive: true })
  const ps = `Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile('${src}')
$bmp = New-Object System.Drawing.Bitmap ${size}, ${size}, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
$g.Clear([System.Drawing.Color]::Transparent)
$g.DrawImage($src, 0, 0, ${size}, ${size})
$bmp.Save('${dst}', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose(); $src.Dispose()`
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'inherit' })
}

// Android round legacy icon: the full sea clipped to a circle
const roundSvg = svg(`${defs(HORIZON / 1024, glow)}
  <clipPath id="disc"><circle cx="512" cy="512" r="512"/></clipPath>
  <g clip-path="url(#disc)">${sea(HORIZON)}
    ${glowCircle(glow)}${bigShip}
  </g>`)
writeFileSync(resolve(tmp, 'round.svg'), roundSvg)
render(resolve(tmp, 'round.svg'), resolve(tmp, 'round.png'), 1024)

const res = resolve(root, 'apps/android/android/app/src/main/res')
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
for (const [d, k] of Object.entries(DENS)) {
  resize(resolve(tmp, 'tile.png'), resolve(res, `mipmap-${d}/ic_launcher.png`), Math.round(48 * k))
  resize(resolve(tmp, 'round.png'), resolve(res, `mipmap-${d}/ic_launcher_round.png`), Math.round(48 * k))
  resize(resolve(tmp, 'fg.png'), resolve(res, `mipmap-${d}/ic_launcher_foreground.png`), Math.round(108 * k))
  resize(resolve(tmp, 'bg.png'), resolve(res, `mipmap-${d}/ic_launcher_background.png`), Math.round(108 * k))
}
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@mipmap/ic_launcher_background"/>
  <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
  <monochrome android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`
writeFileSync(resolve(res, 'mipmap-anydpi-v26/ic_launcher.xml'), adaptive)
writeFileSync(resolve(res, 'mipmap-anydpi-v26/ic_launcher_round.xml'), adaptive)
writeFileSync(resolve(res, 'values/ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0A0E15</color>
</resources>
`)

// Desktop: Tauri generates .ico, .icns and the PNG set from the 1024 tile
copyFileSync(resolve(tmp, 'tile.png'), resolve(here, 'icon-1024.png'))
execFileSync('pnpm', ['--filter', '@sirenless/desktop', 'exec', 'tauri', 'icon', resolve(here, 'icon-1024.png')], { cwd: root, stdio: 'inherit', shell: true })
console.log('icons built')
