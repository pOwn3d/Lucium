// Two reports of run.mjs side by side (the reference first): per namespace, what is there, absent, a stand-in or silent in the second.
//   node scripts/extension-audit/compare.mjs chrome.json lucium.json [--out=inventory.md]
// The states of a member:
//   ok       there, and nothing observed says it does less
//   absent   in the reference only
//   silent, empty, fails, stand-in: see judge.mjs

import { readFileSync, writeFileSync } from 'node:fs'
import { options } from './engines.mjs'
import { compared, judge } from './judge.mjs'

const [referenceFile, otherFile] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
if (!referenceFile || !otherFile) throw new Error('two report files are needed: the reference, then the engine under audit')
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const reference = read(referenceFile).runs.mv3.reports
const other = read(otherFile).runs

const members = (surface) => Object.entries(surface ?? {}).filter(([, member]) => ['function', 'event'].includes(member.type))

const lines = []
for (const mv of ['mv3', 'mv2']) {
  const reports = other[mv]?.reports ?? {}
  const rows = new Map()
  const surface = reports.background?.surface ?? {}
  for (const [path, expected] of members(reference.background.surface)) {
    if (!compared(path, mv)) continue
    const namespace = path.split('.')[0]
    const row = rows.get(namespace) ?? { ok: [], absent: [], silent: [], fails: [], empty: [], 'stand-in': [] }
    const state = judge(path, surface[path]?.type === expected.type ? surface[path] : undefined, reference.behaviour, reports.behaviour)
    row[state].push(path.slice(namespace.length + 1) || path)
    rows.set(namespace, row)
  }
  lines.push(`\n### ${mv.toUpperCase()}\n`, '| Espace de noms | présent | absent | factice | muet | répond vide | en erreur |', '|---|---|---|---|---|---|---|')
  const cell = (list) => (list.length === 0 ? '' : `${list.length} : ${list.join(', ')}`)
  const total = { ok: 0, absent: 0, silent: 0, fails: 0, empty: 0, 'stand-in': 0 }
  for (const [namespace, row] of [...rows].sort()) {
    for (const state of Object.keys(total)) total[state] += row[state].length
    lines.push(`| \`${namespace}\` | ${row.ok.length} | ${cell(row.absent)} | ${cell(row['stand-in'])} | ${cell(row.silent)} | ${cell(row.empty)} | ${cell(row.fails)} |`)
  }
  lines.push(`| **total** | ${total.ok} | ${total.absent} | ${total['stand-in']} | ${total.silent} | ${total.empty} | ${total.fails} |`)
}
const text = lines.join('\n')
const { out } = options(process.argv.slice(2))
if (out) writeFileSync(out, text)
else console.log(text)
