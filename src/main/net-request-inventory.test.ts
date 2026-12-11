import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

// The answer of a `net.request` can emit `error` after it arrived (a proxy that refuses an https tunnel with a 407 does): unheard, it is an
// uncaught exception of the main process, and Electron's modal dialog stops everything. A new `net.request` listens to `error` on the
// request and on the answer, has a test that shows it, and is then added to this list.
const COVERED = [
  'engine/web-store.ts', // handed to createSessionTransport (web-store-transport.test.ts)
  'shell/favicon-service.ts' // favicon-service.test.ts
]

const root = __dirname
const sources = (readdirSync(root, { recursive: true }) as string[]).filter((file) => /\.ts$/.test(file) && !/\.test\.ts$/.test(file))

describe('every net.request of the main process', () => {
  it('is one whose test shows that the errors of the answer are heard', () => {
    const found = sources
      .filter((file) => /\bnet\.request\(|new ClientRequest\(/.test(readFileSync(join(root, file), 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '')))
      .map((file) => relative(root, join(root, file)).split(sep).join('/'))
      .sort()
    expect(found).toEqual(COVERED)
  })
})
