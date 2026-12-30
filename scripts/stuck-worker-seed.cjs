// Leaves on disk what a browser leaves when it quits while the update of a service worker waits: the engine suite `stuck-worker` (src/main/smoke-stuck-worker.ts)
// opens the folder afterwards. It is an application of its own because the state only exists once the process that made it has ended: Chromium keeps one version of a
// registration on disk, the newest. Its window is never shown.
// Run by the suite as `electron scripts/stuck-worker-seed.cjs --user-data-dir=<throw-away> <folder of the session> <address of the page>`
// (the address last: Electron refuses an argument that follows an address).
const { app, BrowserWindow, session } = require('electron')

const [folder = '', url = ''] = process.argv.slice(-2)

/** In the page: version 1 becomes active and is kept busy (a frame of its scope, and an event that never ends, so that closing the window frees nothing), then version 2 is installed behind it. */
const LEAVE_WAITING = `(async () => {
  const until = async (holds) => { for (let i = 0; i < 200 && !holds(); i++) await new Promise((resolve) => setTimeout(resolve, 100)); return holds() }
  const registration = await navigator.serviceWorker.register('/sw/worker.js', { scope: '/sw/' })
  await until(() => registration.active?.state === 'activated')
  const frame = document.createElement('iframe')
  await new Promise((resolve) => { frame.onload = resolve; frame.src = '/sw/frame'; document.body.append(frame) })
  registration.active.postMessage('hold')
  await fetch('/next')
  await registration.update()
  await until(() => registration.waiting?.state === 'installed')
  return { active: registration.active?.state ?? null, waiting: registration.waiting?.state ?? null }
})()`

// macOS: no icon in the Dock and no focus taken from the application under test.
if (process.platform === 'darwin') app.setActivationPolicy('accessory')

void app
  .whenReady()
  .then(async () => {
    const window = new BrowserWindow({ show: false, webPreferences: { session: session.fromPath(folder), backgroundThrottling: false } })
    await window.loadURL(url)
    console.log(`stuck-worker-seed: ${JSON.stringify(await window.webContents.executeJavaScript(LEAVE_WAITING))}`)
    app.exit(0)
  })
  .catch((error) => {
    // The suite says the reason in its first check.
    console.error('stuck-worker-seed: the worker was not left waiting:', error)
    app.exit(1)
  })
