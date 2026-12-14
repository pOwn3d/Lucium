// The engine audit of accessibility (smoke-a11y.ts) reads each surface of the interface. The mini window (its bar, its space picker, its downloads tray)
// and the Glance were missing from it (docs/accessibilite.md, « À corriger »). The launcher opens real windows and is not run by this test: this test reads
// its source, so that the two surfaces cannot be taken out without a failure.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const launcher = readFileSync(fileURLToPath(new URL('./smoke-a11y.ts', import.meta.url)), 'utf8')

describe('the surfaces audited by smoke-a11y.ts', () => {
  it.each(['mini window bar', 'mini window page', 'mini window space picker', 'Glance'])('include the %s', (name) => {
    expect(launcher).toContain(`'${name}'`)
  })

  it('read them through the same audit as the other surfaces', () => {
    expect(launcher).toMatch(/surface\('mini window bar'/)
    expect(launcher).toMatch(/surface\('Glance'/)
  })
})
