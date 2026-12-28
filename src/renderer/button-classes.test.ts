// A button whose class has no rule looks like plain text (the style sheet resets every button). The classes « btn » never had one.

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? sources(join(dir, entry.name)) : entry.name.endsWith('.tsx') ? [join(dir, entry.name)] : []))

describe('the class of a button', () => {
  it('is never « btn » or « btn-ghost », which no sheet styles', () => {
    const offenders = sources(__dirname).filter((file) => /className="(?:[^"]* )?btn(?:-ghost)?(?: [^"]*)?"/.test(readFileSync(file, 'utf8')))
    expect(offenders).toEqual([])
  })
})
