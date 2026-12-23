// A message Lucium throws or answers to an extension is counted as Lucium's in the journal of the Extensions page only when it starts
// with our words (`fromLucium`, src/shared/extension-journal.ts). A message that names Lucium further on is counted as the extension's
// own error, so every one of them is swept here from the sources.

import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseSync } from 'vite'
import { describe, expect, it } from 'vitest'
import { fromLucium } from '@shared/extension-journal'

const SRC = fileURLToPath(new URL('..', import.meta.url))

/** Thrown to Lucium's own code, never to an extension. */
const INTERNAL = ['not a keychain service of Lucium']

interface Node {
  type?: string
  value?: unknown
  quasis?: Array<{ value: { cooked?: string | null } }>
  callee?: { name?: string }
}

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? sources(join(dir, entry.name)) : [join(dir, entry.name)]))

const textOf = (node: Node): string | undefined => {
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value
  return node.type === 'TemplateLiteral' ? node.quasis!.map((quasi) => quasi.value.cooked ?? '').join('…') : undefined
}

/** The texts naming Lucium that may reach an extension: every one of an extension's file, and the message of every error anywhere else. */
function messages(path: string): string[] {
  const found: string[] = []
  const everyText = basename(path).includes('extension') && !basename(path).startsWith('i18n')
  const walk = (value: unknown, thrown: boolean): void => {
    if (!value || typeof value !== 'object') return
    if (Array.isArray(value)) return value.forEach((item) => walk(item, thrown))
    const node = value as Node
    const inside = thrown || (node.type === 'NewExpression' && /(Error|Exception)$/.test(node.callee?.name ?? ''))
    const text = textOf(node)
    if (text !== undefined && (inside || everyText) && /\bLucium\b/.test(text)) found.push(text)
    for (const [key, child] of Object.entries(node)) if (key !== 'type') walk(child, inside)
  }
  walk(parseSync(path, readFileSync(path, 'utf8')).program, false)
  return found
}

describe('the messages of Lucium to an extension', () => {
  it('all start with the words the journal of the Extensions page knows as ours', () => {
    const files = sources(SRC).filter((path) => /\.tsx?$/.test(path) && !/\.test|smoke|\.d\.ts$/.test(basename(path)))
    const all = files.flatMap((path) => messages(path).map((message) => ({ file: path.slice(SRC.length), message })))
    // Witness: the sweep reads the sources (an empty list would pass for the wrong reason).
    expect(all.length).toBeGreaterThan(20)
    // As a console line of ours (`[lucium] …`), or as Chromium prints it once thrown.
    const known = (line: string): boolean => fromLucium({ source: 'worker', message: line })
    const unknown = all.filter(({ message }) => !INTERNAL.includes(message) && !known(message) && !known(`Uncaught (in promise) Error: ${message}`))
    expect(unknown).toEqual([])
  }, 30_000)
})
