// Each extension of a folder made by fetch.mjs, alone in an engine, with no account: its background, a web page with a sign-in form, its
// popup and its options page. Keeps what their consoles said and what the popup showed. The same run in Chrome tells apart what an
// extension does everywhere from what it does here.
//   node scripts/extension-audit/sample.mjs --engine=chrome --chrome=<binary> --from=<folder> --out=sample-chrome.json
//   node scripts/extension-audit/sample.mjs --engine=lucium --from=<folder> --out=sample-lucium.json   (opens windows)
// `--only=<id,id>` limits the run.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { attach, launch, options, serve, sleep, targets } from './engines.mjs'

const args = options(process.argv.slice(2))
if (!args.engine || !args.from || !args.out) throw new Error('--engine, --from and --out are needed')
const from = resolve(args.from)
const index = JSON.parse(readFileSync(join(from, 'index.json'), 'utf8')).filter((entry) => !entry.failed && (!args.only || args.only.split(',').includes(entry.id)))
const results = existsSync(args.out) ? JSON.parse(readFileSync(args.out, 'utf8')) : {}
const server = await serve()

const unique = (list) => [...new Set(list)].slice(0, 25)

async function drive(running, entry, folder) {
  const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8'))
  const mine = `chrome-extension://${entry.id}/`
  const result = { version: entry.version }
  await sleep(Number(args.settle ?? 8000))

  const find = async (test) => (await targets(running.port)).find(test)
  const background = await find((t) => ['service_worker', 'background_page'].includes(t.type) && t.url.startsWith(mine))
  if (!background) return { ...result, background: 'not running', log: unique(running.output.filter((line) => line.includes(entry.id))) }
  const worker = await attach(background)
  result.background = 'running'

  // A tab the extension did not open itself would need the interface of the engine: its own background asks for each page.
  const open = async (url) => {
    const asked = await worker.call("function (url) { return new Promise((done) => chrome.tabs.create({ url, active: true }, (tab) => done(chrome.runtime.lastError ? chrome.runtime.lastError.message : tab ? 'ok' : 'no tab'))) }", url)
    await sleep(6000)
    if (asked.error || asked.value !== 'ok') return { failed: asked.error ?? asked.value }
    // An extension may have sent the tab elsewhere: the newest page that matches is read.
    const target = await find((t) => t.type === 'page' && t.url.split('#')[0].startsWith(url.split('#')[0]))
    if (!target) return { failed: 'the page is not listed' }
    const page = await attach(target)
    const text = await page.evaluate('JSON.stringify({ title: document.title, text: (document.body?.innerText ?? "").replace(/\\s+/g, " ").trim().slice(0, 300), elements: document.querySelectorAll("*").length })')
    await sleep(500)
    const seen = { ...(text.value ? JSON.parse(text.value) : { failed: text.error }), messages: unique(page.messages) }
    page.close()
    return seen
  }

  result.web = await open(`${server.origin}/page?${entry.id}`)
  const popup = manifest.action?.default_popup ?? manifest.browser_action?.default_popup
  if (popup) result.popup = await open(new URL(popup, mine).href)
  const optionsPage = manifest.options_page ?? manifest.options_ui?.page
  if (optionsPage) result.options = await open(new URL(optionsPage, mine).href)

  // Pages the extension opened by itself (a welcome page, an error page).
  result.opened = (await targets(running.port)).filter((t) => t.type === 'page' && /^https?:|^chrome-extension:/.test(t.url) && !t.url.startsWith(server.origin)).map((t) => t.url.slice(0, 120))
  result.backgroundMessages = unique(worker.messages)
  result.log = unique(running.output.filter((line) => /Unknown Extension API|Error occurred in handler|\[extensions?\]|ExtensionLoadWarning|Unchecked/.test(line)))
  worker.close()
  return result
}

for (const entry of index) {
  const folder = join(from, entry.id)
  let running
  try {
    running = await launch({ engine: args.engine, extensions: [folder], chromeBinary: args.chrome, appDir: args.app, electronBinary: args.electron })
    results[entry.id] = { name: entry.name, ...(await drive(running, entry, folder)) }
  } catch (error) {
    console.error(`[audit] ${entry.name}: ${error.message}`)
    results[entry.id] = { name: entry.name, failed: error.message }
  } finally {
    await running?.close()
  }
  writeFileSync(args.out, JSON.stringify(results, null, 1))
  const r = results[entry.id]
  console.log(`[audit] ${entry.name}: ${r.failed ?? r.background}; popup ${r.popup ? (r.popup.failed ?? `${r.popup.elements} elements`) : 'none'}`)
}
server.close()
