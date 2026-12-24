// Puts the artefacts of several runs into one folder and prints one document, cut into parts of less than 10 MB. A later run replaces
// the scenes it took again; a scene that failed everywhere stays a failure. `node assemble.mjs <runs folder> <output folder>`, where
// <runs folder> holds one folder per run, named in the order of runs.json. Runs on a CI runner: it prints with a headless browser.

import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'

const HERE = import.meta.dirname
const [source, out] = process.argv.slice(2)
if (!source || !out) throw new Error('usage: node assemble.mjs <runs> <output>')
const runs = JSON.parse(readFileSync(join(HERE, 'runs.json'), 'utf8'))
const merged = join(source, 'merged')
// Scenes of a first run that a later script replaced by others: left out.
const STALE = new Set(['01-fenetre/video-onglet-quitte', '13-annotation/forme'])
// A movement is not told by a still picture: the four moments taken of it came out alike.
const STILL = /^animation-/
const lines = (file) => readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line))

for (const system of ['macos', 'windows', 'linux']) {
  const to = join(merged, `designer-${system}`, system)
  mkdirSync(to, { recursive: true })
  const rows = new Map()
  const texts = new Set()
  for (const run of runs) {
    const base = join(source, String(run), `designer-${system}`)
    const from = existsSync(join(base, system)) ? join(base, system) : base
    if (!existsSync(join(from, 'pictures.jsonl'))) continue
    for (const row of lines(join(from, 'pictures.jsonl'))) {
      if (STALE.has(`${row.group}/${row.id}`) || (row.group === '16-etats' && STILL.test(row.id))) continue
      // macOS writes the accents of a file name apart from their letter (NFD): the runner of this job tells the two spellings apart.
      const file = row.file && [row.file, row.file.normalize('NFD'), row.file.normalize('NFC')].map((name) => join(from, name)).find((path) => existsSync(path))
      if (row.file && !file) { console.warn(`${system}, run ${run}: no file ${row.file}`); continue }
      // The first runs wrote one identifier with a space.
      if (row.covers) row.covers = row.covers.map((id) => id.replace(/^(state:annotation-.*?) /, '$1-'))
      // A picture is kept by its file; a failure or a skip never hides a picture of the same scene and theme.
      const key = `${row.group}/${row.id}/${row.theme ?? ''}`
      if (!row.file && rows.get(key)?.file) continue
      if (row.file) {
        mkdirSync(join(to, row.file, '..'), { recursive: true })
        cpSync(file, join(to, row.file))
      }
      rows.set(key, row)
    }
    if (existsSync(join(from, 'texts.json'))) for (const text of JSON.parse(readFileSync(join(from, 'texts.json'), 'utf8'))) texts.add(text)
    for (const name of ['inventory.json', 'menus.md']) if (existsSync(join(from, name))) cpSync(join(from, name), join(to, name))
  }
  if (rows.size === 0) throw new Error(`no picture of ${system} in any run`)
  writeFileSync(join(to, 'pictures.jsonl'), [...rows.values()].map((row) => JSON.stringify(row)).join('\n') + '\n')
  writeFileSync(join(to, 'texts.json'), JSON.stringify([...texts]))
}

mkdirSync(out, { recursive: true })
// The movements, told in words: every animation and transition of the style sheets.
const sheets = readdirSync(join(HERE, '../../src/renderer'), { recursive: true }).filter((name) => name.endsWith('.css')).sort()
const moves = sheets.flatMap((name) => {
  const css = readFileSync(join(HERE, '../../src/renderer', name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const found = [...css.matchAll(/(@keyframes\s+[\w-]+)|((?:^|[;{\s])(?:transition|animation)\s*:\s*[^;}]+)/g)].map((m) => (m[1] ?? m[2]).replace(/^[;{\s]+/, '').replace(/\s+/g, ' ').trim())
  return found.length > 0 ? [`## ${name}`, '', ...[...new Set(found)].map((line) => `- \`${line}\``), ''] : []
})
writeFileSync(join(out, 'ANIMATIONS.md'), ['# Animations et transitions, relevées dans les feuilles de style', '', 'Une image fixe ne montre pas un mouvement : voici ce que le code en dit. Les durées écrites par variable (`var(--…)`) sont définies dans `tokens.css`.', '', ...moves].join('\n'))

execFileSync('node', [join(HERE, 'report.mjs'), merged, out, join(HERE, 'reasons.json')], { stdio: 'inherit' })

// ---------- the document ----------
const LIMIT = 9_500_000
const e = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const systems = JSON.parse(readFileSync(join(out, 'pages.json'), 'utf8'))
const work = join(source, 'print')
mkdirSync(work, { recursive: true })
let images = 0
const shrink = (file) => {
  const jpg = join(work, `${++images}.jpg`)
  execFileSync('convert', [file, '-background', 'white', '-flatten', '-resize', '1150x1000>', '-quality', '70', '-strip', jpg])
  return { url: pathToFileURL(jpg).href, size: statSync(jpg).size }
}

const screens = systems.flatMap((system) => {
  const map = new Map()
  for (const row of system.rows) map.set(`${row.group}/${row.id}`, { ...map.get(`${row.group}/${row.id}`), [row.theme]: row })
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b, 'fr', { numeric: true })).map(([key, pair]) => {
    const row = pair.clair ?? pair.sombre
    const taken = ['clair', 'sombre'].filter((theme) => pair[theme]).map((theme) => ({ theme, ...shrink(join(out, system.id, pair[theme].file)) }))
    return { system: system.name, key, row, taken, size: taken.reduce((sum, each) => sum + each.size, 0) + 3000 }
  })
})

// Parts by weight: the pictures make almost all of a file.
const parts = [[]]
let weight = 900_000
for (const screen of screens) {
  if (weight + screen.size > LIMIT - 800_000) { parts.push([]); weight = 0 }
  parts.at(-1).push(screen)
  weight += screen.size
}
screens.forEach((screen, i) => { screen.page = i + 1 })
parts.forEach((part, i) => part.forEach((screen) => { screen.part = i + 1 }))

const css = '@page{size:A4;margin:8mm}body{font:10pt "DejaVu Sans",sans-serif;margin:0}.pg{break-after:page;height:277mm;overflow:hidden;position:relative}header{height:17mm;overflow:hidden}header b,header small{display:block}header small{color:#555}.im{height:126mm;margin-bottom:2mm;text-align:center}.im img{max-width:100%;max-height:100%;border:1px solid #ccc}footer{position:absolute;bottom:0;font-size:8pt;color:#888}h1{margin-top:30mm}table{width:100%;border-collapse:collapse;font-size:7pt}td{border-bottom:1px solid #ddd;padding:0 3px}h2{font-size:12pt}'
const index = () => `<h1>Lucium 1.1.28 : toute l’interface</h1><p>${screens.length} écrans, ${screens.reduce((n, s) => n + s.taken.length, 0)} images, ${parts.length} parties. Profil de démonstration, données fictives. Clair en haut, sombre en bas. « Écran n » est le numéro porté en pied de page.</p><p>« forcé » : vraie interface, état inventé. « système (reproduite) » : vraie boîte du système rouverte avec les textes du code. « reproduction dessinée » : pas une capture.</p>`
  + systems.map((system) => `<h2>Index ${e(system.name)}</h2><table>${screens.filter((s) => s.system === system.name).map((s) => `<tr><td>${s.page}</td><td>partie ${s.part}</td><td>${e(s.row.title)}</td><td>${e(s.row.group)}</td><td>${e(s.row.kind)}</td></tr>`).join('')}</table><h2>Sans capture, ${e(system.name)} : ${system.missing.length}</h2><table>${system.missing.map((m) => `<tr><td>${e(m.label)}</td><td>${e(m.reason || 'aucune raison établie')}</td></tr>`).join('')}</table>`).join('')

const browser = await chromium.launch()
const page = await browser.newPage()
const print = async (name, body) => {
  const html = join(work, `${name}.html`)
  writeFileSync(html, `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Lucium 1.1.28 ${e(name)}</title><style>${css}</style><body>${body}</body></html>`)
  await page.goto(pathToFileURL(html).href, { waitUntil: 'load', timeout: 600_000 })
  const file = join(out, 'pdf', `${name}.pdf`)
  await page.pdf({ path: file, format: 'A4', printBackground: true, preferCSSPageSize: true })
  if (statSync(file).size >= 10_000_000) throw new Error(`${name}.pdf weighs ${statSync(file).size} bytes, 10 MB or more`)
  console.log(name, statSync(file).size)
}
mkdirSync(join(out, 'pdf'), { recursive: true })
const total = String(parts.length + 1).padStart(2, '0')
await print(`Lucium-1.1.28-partie-01-sur-${total}-index`, `<section>${index()}</section>`)
screens.forEach((screen) => { screen.part += 1 })
for (const [i, part] of parts.entries()) {
  const body = part.map((s) => `<section class="pg"><header><small>${e(s.system)} · ${e(s.row.group)}</small><b>${e(s.row.title)}</b><small>${e(s.row.path ?? '')} · ${e(s.row.kind)}</small></header>${s.taken.map((t) => `<div class="im"><img src="${t.url}"></div>`).join('')}<footer>écran ${s.page} · ${e(s.row.id)} · partie ${i + 2}</footer></section>`).join('')
  await print(`Lucium-1.1.28-partie-${String(i + 2).padStart(2, '0')}-sur-${total}`, body)
}
// The index was written before the shift of one part: it is printed again with the final numbers.
await print(`Lucium-1.1.28-partie-01-sur-${total}-index`, `<section>${index()}</section>`)
await browser.close()
rmSync(join(out, 'pages.json'))

// ---------- the list of files is checked ----------
for (const system of systems) {
  const manifest = readFileSync(join(out, system.id, 'manifest.tsv'), 'utf8').trim().split('\n').slice(1)
  const absent = manifest.filter((line) => !existsSync(join(out, system.id, line.split('\t')[6])))
  if (absent.length > 0) throw new Error(`${system.id}: ${absent.length} lines of the manifest point at nothing`)
  console.log(system.id, 'manifest', manifest.length, 'lines, all files present')
}
