// Runs the two checks a built application makes on its own scripts when it starts, on a packaged .app, without starting it: a package that would refuse
// itself is seen here. It opens no window.
//
//   ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/Electron.app/Contents/MacOS/Electron scripts/check-packaged-launch.mjs dist/mac-arm64/Lucium.app
//
// It runs in the Electron of the project, as Node, because the check reads app.asar with Electron's `original-fs`: plain Node has no such module, and
// the difference between the two is what kept 1.1.25 from opening. Never give that variable to the packaged application itself: its fuse `runAsNode`
// is off, so it would start as a browser.
// Exit code: 0 the package passes, 1 it would be refused at launch (or cannot be read), 2 the arguments are wrong.
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const { checkUnpackedFiles } = await import('../src/main/unpacked-integrity.ts')
const { refuseAlteredScripts, unpackedScripts } = await import('../src/main/engine/unpacked-integrity.ts')

/**
 * What the launch of the packaged application `app` would refuse; empty when it passes.
 * @param {string} app
 * @param {(id: string) => unknown} load how `original-fs` is obtained
 * @returns {string[]}
 */
export function packagedLaunchProblems(app, load) {
  const resources = join(app, 'Contents', 'Resources')
  // The first check of the launch (main/index.ts).
  const problems = checkUnpackedFiles(resources, 'darwin', load)
  if (problems.length > 0) return problems
  const fs = /** @type {import('../src/main/engine/unpacked-integrity.ts').PlainFs} */ (load('original-fs'))
  const archive = join(resources, 'app.asar')
  try {
    // A package with no script outside the archive would pass both checks while its preloads are not where the application reads them.
    if (unpackedScripts(archive, fs).length === 0) return [`${archive} leaves no script outside itself: the preloads are not where the application reads them`]
    // The second one (the constructor of the engine).
    refuseAlteredScripts({ codePath: join(archive, 'out', 'main'), fs: () => fs, tell: () => {}, warn: (message) => console.warn(message) })
  } catch (error) {
    return [error.message]
  }
  return []
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = process.argv[2]
  if (!app) {
    console.error('Usage: check-packaged-launch.mjs <Lucium.app>')
    process.exit(2)
  }
  const problems = packagedLaunchProblems(resolve(app), createRequire(import.meta.url))
  for (const problem of problems) console.error(`FAIL ${problem}`)
  if (problems.length === 0) console.log(`ok   ${app}: the scripts outside app.asar are the ones it was built with`)
  process.exit(problems.length === 0 ? 0 : 1)
}
