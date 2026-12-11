// Which members of `chrome.*` that the engine under audit lacks are written in the code of each extension of the sample. A reading of the
// text, so a lower bound: a minified alias (`const t = chrome.tabs`) is not seen, and code that is written is not code that runs.
//   node scripts/extension-audit/usage.mjs chrome.json lucium.json --from=<folder of fetch.mjs> --out=usage.json

import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { options } from './engines.mjs'
import { compared, judge } from './judge.mjs'

const [referenceFile, otherFile] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
const { from, out } = options(process.argv.slice(2))
if (!referenceFile || !otherFile || !from || !out) throw new Error('two reports, --from and --out are needed')
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const reference = read(referenceFile).runs.mv3.reports
const mine = read(otherFile).runs.mv3.reports

const gaps = new Map()
for (const [path, member] of Object.entries(reference.background.surface)) {
  if (!['function', 'event'].includes(member.type) || !compared(path, 'mv3')) continue
  const other = mine.background.surface[path]
  const state = judge(path, other?.type === member.type ? other : undefined, reference.behaviour, mine.behaviour)
  if (state !== 'ok') gaps.set(path, state)
}
// Chrome gives chrome.userScripts only once the person allowed it, so the reference does not list it.
for (const method of ['register', 'getScripts', 'configureWorld', 'unregister', 'update', 'execute']) gaps.set(`userScripts.${method}`, 'absent')

const files = (folder) =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(join(folder, entry.name)) : /\.(m?js|html)$/.test(entry.name) ? [join(folder, entry.name)] : []))

const result = {}
for (const extension of read(join(resolve(from), 'index.json'))) {
  const found = new Set()
  for (const file of files(join(resolve(from), extension.id))) {
    for (const [, written] of readFileSync(file, 'utf8').matchAll(/\b(?:chrome|browser)\??\.([a-zA-Z]+(?:\??\.[a-zA-Z]+){1,3})/g)) {
      const parts = written.replaceAll('?', '').split('.')
      for (let length = parts.length; length > 1; length--) {
        const path = parts.slice(0, length).join('.')
        if (gaps.has(path)) found.add(path)
      }
    }
  }
  result[extension.id] = { name: extension.name, gaps: [...found].sort().map((path) => `${path} (${gaps.get(path)})`) }
}
writeFileSync(out, JSON.stringify(result, null, 1))
