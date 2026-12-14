// Loaded before the application inside the test virtual machine (`electron -r probe.cjs .`, vm/run-vm.mjs). Nothing of the application is
// changed: the probe listens to Electron, profiles the main process and reads the figures of every process, then ends the application.
//   PROBE_MODE  seed (first start, lets the blocker fetch its lists) | startup | navigate
//   PROBE_URLS  addresses opened one after the other in `navigate`, separated by spaces
'use strict'
const { app } = require('electron')
const { writeFileSync } = require('node:fs')
const { Session } = require('node:inspector')

const mode = process.env.PROBE_MODE
const urls = (process.env.PROBE_URLS ?? '').split(' ').filter(Boolean)
// The system keychain would ask its question to a screen nobody looks at.
app.commandLine.appendSwitch('use-mock-keychain')

const session = new Session()
session.connect()
const post = (method, params) =>
  new Promise((resolve, reject) => session.post(method, params, (error, result) => (error ? reject(error) : resolve(result))))
session.post('Profiler.enable')
session.post('Profiler.setSamplingInterval', { interval: 200 })
session.post('Profiler.start')

/**
 * Milliseconds of the main process by who ran. A sample inside a function that has no script of its own (a built-in of V8, a call into Node,
 * Electron or Chromium) is native code: it is counted apart, under the script that called it (`native:application`…).
 */
function summarize(profile) {
  const nodes = new Map(profile.nodes.map((node) => [node.id, node]))
  const parent = new Map()
  for (const node of profile.nodes) for (const child of node.children ?? []) parent.set(child, node.id)
  const own = (node) => {
    const { functionName, url } = node.callFrame
    if (functionName === '(idle)') return 'idle'
    if (functionName === '(program)') return 'native'
    if (functionName === '(garbage collector)') return 'garbageCollector'
    if (url === '') return null
    if (url.includes('adblocker') || url.includes('ghostery')) return 'blocker'
    if (url.includes('probe.cjs')) return 'probe'
    if (url.includes('/node_modules/')) return 'dependencies'
    if (url.includes('/out/main/')) return 'application'
    return 'nodeAndElectronScripts'
  }
  const bucket = (id) => {
    for (let at = id; at !== undefined; at = parent.get(at)) {
      const found = own(nodes.get(at))
      if (found) return at === id ? found : `native:${found}`
    }
    return 'native'
  }
  const buckets = {}
  const functions = {}
  let blockerWithCallees = 0
  profile.samples.forEach((id, i) => {
    const ms = (profile.timeDeltas[i] ?? 0) / 1000
    const name = bucket(id)
    buckets[name] = (buckets[name] ?? 0) + ms
    for (let at = id; at !== undefined; at = parent.get(at)) {
      if (own(nodes.get(at)) === 'blocker') {
        blockerWithCallees += ms
        break
      }
    }
    const { functionName, url } = nodes.get(id).callFrame
    if (name.endsWith('application') || name.endsWith('blocker') || name.endsWith('dependencies')) {
      const key = `${name.startsWith('native:') ? 'native ' : ''}${functionName || '(anonymous)'} ${url.split('/').pop()}`
      functions[key] = (functions[key] ?? 0) + ms
    }
  })
  const top = Object.entries(functions)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
  return { buckets, blockerWithCallees, top }
}

const processes = () =>
  app.getAppMetrics().map((m) => ({ type: m.type, name: m.serviceName ?? m.name ?? '', cpuSeconds: m.cpu.cumulativeCPUUsage ?? null, residentMb: m.memory.workingSetSize / 1024 }))

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const report = { mode, marks: {} }
const mark = (name) => (report.marks[name] ??= Math.round(process.uptime() * 1000))

app.once('ready', () => mark('appReady'))
/** @type {unknown} */
let first = null
app.on('browser-window-created', (_event, window) => {
  if (first) return
  first = window
  mark('windowCreated')
  window.once('ready-to-show', () => {
    mark('shown')
    after().catch((error) => {
      console.log(`PROBE_ERROR ${error.stack}`)
      app.exit(1)
    })
  })
})

async function after() {
  const { profile } = await post('Profiler.stop')
  report.untilShown = summarize(profile)
  await post('Profiler.start')
  if (mode === 'seed') await wait(90_000)
  else if (mode === 'startup') await wait(10_000)
  else {
    await wait(5000)
    report.processesBefore = processes()
    for (const url of urls) {
      app.emit('open-url', { preventDefault() {} }, url)
      await wait(5000)
    }
    await wait(5000)
  }
  report.afterShown = summarize((await post('Profiler.stop')).profile)
  report.processes = processes()
  report.mainMemory = process.memoryUsage()
  writeFileSync(process.env.PROBE_OUT ?? '', JSON.stringify(report))
  if (mode === 'seed') app.quit()
  else app.exit(0)
}

// A window that never shows must not leave the application running in the machine.
setTimeout(() => {
  console.log('PROBE_ERROR the window was not shown or the measure did not end')
  app.exit(1)
}, 240_000).unref()
