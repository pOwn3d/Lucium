// The table « Connections Lucium makes by itself » of the README is presented as complete. This inventory keeps it honest: every file of the main
// process that can open a connection is named here with the row(s) that describe what it sends, so that a new call fails the test until somebody
// writes its row (or says why the connection leaves nothing of the person).

import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..', '..')

/** What opens a connection: Chromium's network stack, a session's `fetch`, an injected `fetch`, or a socket or resolver of Node. */
const NETWORK = /\bnet\.(?:fetch|request)\(|\.fetch\(|['"]node:(?:net|tls|dns|dgram|http|https|http2)(?:\/promises)?['"]|new WebSocket\b|\bsendBeacon\(/

/** File of src/main → the starts of the rows of the README that describe it. */
const CALLS: Readonly<Record<string, readonly string[]>> = {
  'blocking/index.ts': ['Filter lists of the blocker'],
  'blocking/list-updater.ts': ['Filter lists of the blocker'],
  'engine/electron-engine-downloads.ts': ['Interrupted downloads'],
  'engine/electron-engine-network.ts': ['Icons in the sidebar'],
  'engine/electron-page-navigation.ts': ['Markdown export with the images'],
  'engine/ephemeral-scope.ts': ['Icons in the sidebar'],
  'engine/network.ts': ['Proxy test'],
  'engine/site-icons.ts': ['Icons in the sidebar'],
  'engine/web-store.ts': ['Chrome Web Store'],
  'shell/appimage-update.ts': ['Lucium’s updates', "Lucium's updates"],
  'shell/auto-update.ts': ['Lucium’s updates', "Lucium's updates"],
  'shell/browser-dialogs.ts': ['Search engine of a site'],
  'shell/deb-update-real.ts': ['Lucium’s updates', "Lucium's updates"],
  'shell/favicon-resolver.ts': ['Icons of sites, looked up'],
  'shell/favicon-service.ts': ['Icons of sites, looked up'],
  'shell/ipc.ts': ['Search suggestions'],
  'shell/menu-actions.ts': ['Lucium’s updates', "Lucium's updates"],
  'shell/ollama-fetch.ts': ['Page summary by a local model'],
  'shell/translate-ipc.ts': ['Translation models'],
  'shell/windows-update-real.ts': ['Lucium’s updates', "Lucium's updates"],
  'sync/address-policy.ts': ['Synchronization with your own iPhone'],
  'sync/listener.ts': ['Synchronization with your own iPhone'],
  'translate/controller.ts': ['Translation models'],
  'translate/transfer.ts': ['Translation models'],
  'update-installer-file.ts': ['Lucium’s updates', "Lucium's updates"]
}

/** Servers and clients of the tests themselves: they are not part of the application. */
const NOT_SHIPPED = /(?:\.test\.ts|\.test-support\.ts|^blocking\/test-server\.ts|^smoke)/

function filesThatConnect(): string[] {
  const base = join(root, 'src', 'main')
  return (readdirSync(base, { recursive: true }) as string[])
    .map((file) => relative(base, join(base, file)).replaceAll('\\', '/'))
    .filter((file) => file.endsWith('.ts') && !NOT_SHIPPED.test(file))
    .filter((file) => readFileSync(join(base, file), 'utf8').split('\n').some((line) => !/^\s*(?:\/\/|\*|\/\*\*)/.test(line) && NETWORK.test(line)))
    .sort()
}

describe('the inventory of the connections of the main process', () => {
  it('names every file that can open one', () => {
    expect(filesThatConnect()).toEqual(Object.keys(CALLS).sort())
  })

  it('has a row of the README for each', () => {
    const rows = readFileSync(join(root, 'README.md'), 'utf8').split('\n').filter((line) => line.startsWith('| **'))
    for (const [file, names] of Object.entries(CALLS)) expect(rows.some((row) => names.some((name) => row.startsWith(`| **${name}`))), file).toBe(true)
  })

  it('sees the forms a connection is written in', () => {
    for (const line of ['await net.fetch(url)', 'net.request({ url })', 'ses.fetch(url, init)', "import { connect } from 'node:net'", "import { lookup } from 'node:dns/promises'", 'new WebSocket(url)']) expect(NETWORK.test(line), line).toBe(true)
    expect(NETWORK.test('prefetch(tab)')).toBe(false)
  })
})
