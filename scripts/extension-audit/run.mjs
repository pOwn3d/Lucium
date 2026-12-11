// Surface and behaviour of `chrome.*` in one engine, for a Manifest V3 and a Manifest V2 probe. Writes one JSON file.
//   node scripts/extension-audit/run.mjs --engine=chrome --chrome=<Chrome for Testing binary> --out=chrome.json
//   node scripts/extension-audit/run.mjs --engine=lucium --out=lucium.json     (opens windows: a virtual machine, or ask first)
// Then: node scripts/extension-audit/compare.mjs chrome.json lucium.json

import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { launch, options, serve, sleep } from './engines.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))

// Every permission an ordinary extension can ask for (Chromium's _permission_features.json), the private and ChromeOS-only ones left out.
// An engine that does not know one only warns.
export const PERMISSIONS = [
  'activeTab', 'alarms', 'audio', 'background', 'bookmarks', 'browsingData', 'certificateProvider', 'clipboardRead', 'clipboardWrite', 'contentSettings',
  'contextMenus', 'cookies', 'debugger', 'declarativeContent', 'declarativeNetRequest', 'declarativeNetRequestFeedback', 'declarativeNetRequestWithHostAccess',
  'desktopCapture', 'dns', 'downloads', 'downloads.open', 'downloads.ui', 'favicon', 'fontSettings', 'gcm', 'geolocation', 'history', 'identity', 'identity.email',
  'idle', 'loginState', 'management', 'nativeMessaging', 'notifications', 'offscreen', 'pageCapture', 'power', 'printerProvider', 'printing', 'printingMetrics',
  'privacy', 'processes', 'proxy', 'readingList', 'scripting', 'search', 'sessions', 'sidePanel', 'storage', 'system.cpu', 'system.display', 'system.memory',
  'system.storage', 'tabCapture', 'tabGroups', 'tabs', 'topSites', 'tts', 'ttsEngine', 'unlimitedStorage', 'userScripts', 'vpnProvider', 'webAuthenticationProxy',
  'webNavigation', 'webRequest', 'webRequestAuthProvider'
]

// A 1x1 PNG.
const ICON = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

function manifest(mv) {
  const common = {
    name: `Extension Audit Probe MV${mv}`,
    version: '1.0',
    description: 'Says what chrome.* holds in an engine.',
    icons: { 128: 'icon.png' },
    content_scripts: [
      { matches: ['http://127.0.0.1/*'], js: ['config-content.js', 'probe.js'], run_at: 'document_idle' }
    ],
    commands: { probe: { suggested_key: { default: 'Ctrl+Shift+Y' }, description: 'probe' } },
    omnibox: { keyword: 'probe' },
    // The other keys of a manifest an extension may rely on: an engine that does not know one says so when it loads the folder.
    options_page: 'page.html',
    devtools_page: 'page.html',
    chrome_url_overrides: { newtab: 'page.html' },
    chrome_settings_overrides: { homepage: 'http://127.0.0.1/' },
    externally_connectable: { matches: ['http://127.0.0.1/*'] },
    oauth2: { client_id: 'probe.apps.googleusercontent.com', scopes: [] },
    storage: { managed_schema: 'schema.json' },
    tts_engine: { voices: [{ voice_name: 'probe', event_types: ['end'] }] }
  }
  if (mv === 3)
    return {
      ...common,
      manifest_version: 3,
      background: { service_worker: 'worker.js' },
      action: { default_title: 'probe', default_popup: 'page.html' },
      side_panel: { default_path: 'page.html' },
      permissions: PERMISSIONS,
      optional_permissions: [],
      host_permissions: ['<all_urls>']
    }
  return {
    ...common,
    manifest_version: 2,
    background: { scripts: ['config.js', 'probe.js'], persistent: true },
    browser_action: { default_title: 'probe', default_popup: 'page.html' },
    permissions: [...PERMISSIONS.filter((p) => !['offscreen', 'scripting', 'sidePanel', 'userScripts'].includes(p)), 'webRequestBlocking', '<all_urls>']
  }
}

function writeProbe(folder, mv, origin) {
  const config = (extra) => `globalThis.PROBE = ${JSON.stringify({ report: `${origin}/report`, page: `${origin}/page`, mv, ...extra })}\n`
  writeFileSync(join(folder, 'manifest.json'), JSON.stringify(manifest(mv), null, 2))
  copyFileSync(join(HERE, 'probe/probe.js'), join(folder, 'probe.js'))
  writeFileSync(join(folder, 'icon.png'), ICON)
  writeFileSync(join(folder, 'config.js'), config({ background: true }))
  writeFileSync(join(folder, 'config-content.js'), config({ context: 'content' }))
  writeFileSync(join(folder, 'config-page.js'), config({ context: 'page' }))
  writeFileSync(join(folder, 'config-offscreen.js'), config({ context: 'offscreen' }))
  writeFileSync(join(folder, 'schema.json'), '{ "type": "object", "properties": {} }')
  writeFileSync(join(folder, 'dynamic.js'), '// registered by chrome.scripting.registerContentScripts\n')
  writeFileSync(join(folder, 'worker.js'), "importScripts('config.js', 'probe.js')\n")
  for (const name of ['page', 'offscreen'])
    writeFileSync(join(folder, `${name}.html`), `<!doctype html><meta charset="utf-8"><title>${name}</title><script src="config-${name}.js"></script><script src="probe.js"></script>\n`)
}

const args = options(process.argv.slice(2))
if (!args.engine || !args.out) throw new Error('--engine=chrome|lucium and --out=<file.json> are needed')
const result = { engine: args.engine, date: new Date().toISOString(), runs: {} }
for (const mv of [3, 2]) {
  const reports = {}
  let finished = false
  const server = await serve((report) => {
    // The first report of a context is kept: a content script reports once per page it runs in.
    reports[report.context] ??= report.data
    if (report.context === 'done' || report.context === 'failure') finished = true
  })
  const folder = mkdtempSync(join(tmpdir(), `extension-audit-probe-mv${mv}-`))
  writeProbe(folder, mv, server.origin)
  const running = await launch({ engine: args.engine, extensions: [folder], chromeBinary: args.chrome, appDir: args.app, electronBinary: args.electron })
  const deadline = Date.now() + Number(args.timeout ?? 300_000)
  while (!finished && Date.now() < deadline) await sleep(1000)
  await running.close()
  server.close()
  rmSync(folder, { recursive: true, force: true })
  result.runs[`mv${mv}`] = { reports, complete: finished, log: running.output.filter((line) => /extension|probe|unknown|unrecognized|manifest/i.test(line)).slice(0, 300) }
  console.log(`[audit] MV${mv}: ${finished ? 'complete' : 'NOT complete'}, contexts: ${Object.keys(reports).join(', ') || 'none'}`)
}
writeFileSync(args.out, JSON.stringify(result, null, 1))
if (Object.values(result.runs).some((run) => !run.complete)) process.exitCode = 1
