// Builds the Android debug APK: apps/android/android/app/build/outputs/apk/debug/app-debug.apk
// Needs JAVA_HOME (JDK 17+) and the Android SDK (sdk.dir in android/local.properties or ANDROID_HOME).
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const project = join(root, 'apps', 'android', 'android')
// absolute path: Windows may not search the current directory (NoDefaultCurrentDirectoryInExePath)
const gradlew = join(project, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew')
execFileSync(process.platform === 'win32' ? `"${gradlew}"` : gradlew, ['assembleDebug', '--console=plain'], { cwd: project, stdio: 'inherit', shell: process.platform === 'win32' })
console.log('APK → apps/android/android/app/build/outputs/apk/debug/app-debug.apk')
