#!/usr/bin/env node
// The line coverage of the last `pnpm test:coverage`, by folder of the product, as a Markdown table (coverage.yml puts it on the page of the run). No threshold:
// the figure is there to see an area go back.
//
//   node scripts/coverage-by-folder.mjs [coverage/coverage-summary.json]

import { readFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const summary = JSON.parse(readFileSync(resolve(process.argv[2] ?? `${root}/coverage/coverage-summary.json`), 'utf8'))

/** `src/<part>/<folder>`, or `src/<part>` for a file that sits right in it. */
const folderOf = (file) => {
  const parts = relative(root, file).split(/[\\/]/)
  return parts.slice(0, Math.min(3, parts.length - 1)).join('/')
}

const folders = new Map()
for (const [file, figures] of Object.entries(summary)) {
  if (file === 'total') continue
  const name = folderOf(file)
  const sum = folders.get(name) ?? { covered: 0, total: 0 }
  folders.set(name, { covered: sum.covered + figures.lines.covered, total: sum.total + figures.lines.total })
}
const percent = ({ covered, total }) => (total === 0 ? '—' : `${((100 * covered) / total).toFixed(1)} %`)
console.log('| Folder | Lines | Covered |\n|---|---:|---:|')
for (const [name, sum] of [...folders].sort(([a], [b]) => a.localeCompare(b))) console.log(`| ${name} | ${sum.total} | ${percent(sum)} |`)
console.log(`| **All** | ${summary.total.lines.total} | ${percent(summary.total.lines)} |`)
