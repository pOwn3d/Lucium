import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? sources(join(dir, entry.name)) : /(?<!\.test)\.ts$/.test(entry.name) ? [join(dir, entry.name)] : []))

describe('the isolated worlds of Lucium', () => {
  it('each have a number of their own: two scripts in one world share their names', () => {
    const worlds = sources(join(__dirname, '../..')).flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/const (\w+_WORLD(?:_ID)?) = (\d[\d_]*)/g)].map((m) => ({ name: m[1]!, id: Number(m[2]!.replaceAll('_', '')) })))
    expect(worlds.length).toBeGreaterThan(15)
    expect(new Set(worlds.map((w) => w.id)).size, JSON.stringify(worlds.map((w) => `${w.name}=${w.id}`))).toBe(worlds.length)
  })
})
