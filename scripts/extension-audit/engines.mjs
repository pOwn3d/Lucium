// Starts one engine with unpacked extensions, with no account and a data folder of its own, and reads its pages over the DevTools
// protocol. Two engines: `chrome` (Chrome for Testing, headless: opens no window) is the reference; `lucium` (the built application of
// this repository, `electron-vite build` first) opens real windows: run it in a virtual machine, or with the person's agreement.

import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

/** The port a server listens on. */
function portOf(server) {
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('the local server has no port')
  return address.port
}

export function options(argv) {
  const out = {}
  for (const arg of argv) {
    const match = /^--([a-z-]+)=(.*)$/.exec(arg)
    if (match) out[match[1]] = match[2]
  }
  return out
}

/**
 * A local server: a page for the tests, a file to download, a page behind a login, and the reports of the probe.
 * @param {(report: { context: string, data: unknown }) => void} [onReport]
 */
export async function serve(onReport = () => {}) {
  const server = createServer((request, response) => {
    response.setHeader('access-control-allow-origin', '*')
    response.setHeader('cache-control', 'no-store')
    if (request.method === 'POST') {
      const chunks = []
      request.on('data', (chunk) => chunks.push(chunk))
      request.on('end', () => {
        onReport(JSON.parse(Buffer.concat(chunks).toString('utf8')))
        response.end('ok')
      })
      return
    }
    if (request.url?.startsWith('/basic')) {
      if (request.headers.authorization === `Basic ${Buffer.from('probe:probe').toString('base64')}`) return response.end('in')
      response.statusCode = 401
      response.setHeader('www-authenticate', 'Basic realm="probe"')
      return response.end('who?')
    }
    if (request.url?.startsWith('/file')) {
      response.setHeader('content-disposition', 'attachment; filename="probe.txt"')
      return response.end('probe')
    }
    response.setHeader('content-type', 'text/html; charset=utf-8')
    response.end(`<!doctype html><html lang="en"><title>probe page</title><body><h1>Probe page</h1><p>A plain page of text in English.</p>
<form><input type="text" name="username" autocomplete="username"><input type="password" name="password" autocomplete="current-password"><button>Sign in</button></form>
<div class="ad-banner adsbygoogle">ad</div></body></html>`)
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', () => done(undefined)))
  return { origin: `http://127.0.0.1:${portOf(server)}`, close: () => server.close() }
}

const freePort = () =>
  new Promise((done) => {
    const probe = createServer()
    probe.listen(0, '127.0.0.1', () => {
      const port = portOf(probe)
      probe.close(() => done(port))
    })
  })

export async function launch({ engine, extensions, chromeBinary, appDir, electronBinary }) {
  const data = mkdtempSync(join(tmpdir(), `extension-audit-${engine}-`))
  const port = await freePort()
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  let binary
  let args
  if (engine === 'chrome') {
    if (!chromeBinary || !existsSync(chromeBinary)) throw new Error('--chrome=<path to the binary of Chrome for Testing> is needed')
    binary = chromeBinary
    // The mock keychain and the basic store: no dialog of the system, and nothing read from the keychain of the person.
    args = ['--headless=new', `--user-data-dir=${data}`, `--load-extension=${extensions.join(',')}`, '--no-first-run', '--no-default-browser-check', '--use-mock-keychain', '--password-store=basic', '--mute-audio', '--window-size=1200,800', 'about:blank']
  } else {
    const root = resolve(appDir ?? '.')
    binary = electronBinary ?? join(root, 'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron')
    args = [root, `--user-data-dir=${data}`, '--mute-audio']
    env.LUCIUM_EXTENSIONS = extensions.join(':')
  }
  const child = spawn(binary, [...args, `--remote-debugging-port=${port}`], { env, stdio: ['ignore', 'pipe', 'pipe'] })
  const output = []
  const keep = (chunk) => output.push(...String(chunk).split('\n').filter(Boolean))
  child.stdout.on('data', keep)
  child.stderr.on('data', keep)
  const exited = new Promise((done) => child.once('exit', done))
  const close = async () => {
    child.kill('SIGTERM')
    const ended = await Promise.race([exited.then(() => true), sleep(8000).then(() => false)])
    if (!ended) child.kill('SIGKILL')
    await exited
    try {
      rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
    } catch (error) {
      console.warn(`[audit] the data folder ${data} could not be removed: ${error.message}`)
    }
  }
  return { port, output, close }
}

/** The pages and workers the engine lists. */
export async function targets(port) {
  try {
    const answer = await fetch(`http://127.0.0.1:${port}/json/list`)
    return await answer.json()
  } catch (error) {
    console.warn(`[audit] the list of targets is not readable: ${error.message}`)
    return []
  }
}

/** One target, over its own socket: what its console said (also before the attachment) and an expression evaluated in it. */
export async function attach(target) {
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((done, fail) => {
    socket.addEventListener('open', done, { once: true })
    socket.addEventListener('error', () => fail(new Error(`no socket for ${target.url}`)), { once: true })
  })
  const waiting = new Map()
  const messages = []
  let next = 0
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    if (message.id) {
      // The id comes from the other side of the socket: only a function this side put in the map is called.
      const answered = waiting.get(message.id)
      if (typeof answered === 'function') answered(message)
      waiting.delete(message.id)
    } else if (message.method === 'Runtime.exceptionThrown') {
      const details = message.params.exceptionDetails
      messages.push(`exception: ${details.exception?.description ?? details.text}`.slice(0, 400))
    } else if (message.method === 'Runtime.consoleAPICalled' && ['error', 'assert', 'warning'].includes(message.params.type)) {
      const text = message.params.args.map((a) => a.description ?? a.value ?? a.type).join(' ')
      messages.push(`${message.params.type}: ${text}`.slice(0, 400))
    }
  })
  const send = (method, params = {}) =>
    new Promise((done) => {
      const id = ++next
      const timer = setTimeout(() => done({ error: { message: `${method} did not answer` } }), 8000)
      waiting.set(id, (message) => {
        clearTimeout(timer)
        done(message)
      })
      socket.send(JSON.stringify({ id, method, params }))
    })
  await send('Runtime.enable')
  const read = (answer) => {
    if (answer.error || answer.result?.exceptionDetails) return { error: answer.error?.message ?? answer.result.exceptionDetails.exception?.description }
    return { value: answer.result.result.value }
  }
  return {
    messages,
    evaluate: async (expression) => read(await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })),
    // A function of ours run there with values handed as data: nothing an extension wrote (an address of its manifest) becomes code.
    async call(declaration, ...values) {
      const global = await send('Runtime.evaluate', { expression: 'globalThis' })
      const objectId = global.result?.result?.objectId
      if (!objectId) return { error: global.error?.message ?? 'the global object is not reachable' }
      const args = values.map((value) => ({ value }))
      return read(await send('Runtime.callFunctionOn', { objectId, functionDeclaration: declaration, arguments: args, awaitPromise: true, returnByValue: true }))
    },
    close: () => socket.close()
  }
}
