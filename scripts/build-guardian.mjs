// Builds guardian-svc (release) and places it where Tauri expects the sidecar:
// apps/desktop/src-tauri/binaries/guardian-svc-<target-triple>.exe
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const crate = join(root, 'apps', 'guardian-svc')
const triple = execFileSync('rustc', ['--print', 'host-tuple'], { encoding: 'utf8' }).trim()

execFileSync('cargo', ['build', '--release'], { cwd: crate, stdio: 'inherit' })

const ext = process.platform === 'win32' ? '.exe' : ''
const outDir = join(root, 'apps', 'desktop', 'src-tauri', 'binaries')
mkdirSync(outDir, { recursive: true })
copyFileSync(join(crate, 'target', 'release', `guardian-svc${ext}`), join(outDir, `guardian-svc-${triple}${ext}`))
console.log(`guardian-svc → binaries/guardian-svc-${triple}${ext}`)
