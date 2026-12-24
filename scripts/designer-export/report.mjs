// Assembles the artefacts of the three systems into one folder: a folder per system with its pictures and manifest.tsv, the checked
// list (COUVERTURE.md), the texts never seen, the differences between systems and one PDF per system.
// `node report.mjs <folder of the artefacts> <output folder> [reasons.json]`. No application is started: the PDF is printed by the
// headless shell of Playwright.

import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { coverage, textsSeen } from './coverage.mjs'

const [source, out, reasonsFile] = process.argv.slice(2)
if (!source || !out) throw new Error('usage: node report.mjs <artefacts> <output> [reasons.json]')
const SYSTEMS = [['macos', 'macOS'], ['windows', 'Windows'], ['linux', 'Linux']]
// reasons.json: [[regular expression on the identifier, reason, system or ""], …]
const reasons = reasonsFile ? JSON.parse(readFileSync(reasonsFile, 'utf8')) : []
const e = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const shell = () => {
  const cache = join(homedir(), 'Library/Caches/ms-playwright')
  const dir = readdirSync(cache).filter((n) => n.startsWith('chromium_headless_shell-')).sort().at(-1)
  const platform = readdirSync(join(cache, dir)).find((n) => n.startsWith('chrome-headless-shell'))
  return join(cache, dir, platform, 'chrome-headless-shell')
}

const results = {}
let inventory
for (const [id, name] of SYSTEMS) {
  const from = join(source, `designer-${id}`)
  const dir = existsSync(join(from, id)) ? join(from, id) : from
  if (!existsSync(join(dir, 'pictures.jsonl'))) { console.warn(`${name}: no artefact in ${from}`); continue }
  inventory = JSON.parse(readFileSync(join(dir, 'inventory.json'), 'utf8'))
  // An artefact taken on Windows before the identifiers were normalised.
  for (const item of inventory.items) item.id = item.id.replaceAll('\\', '/')
  const rows = readFileSync(join(dir, 'pictures.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line))
  const taken = [...new Map(rows.filter((r) => r.file && existsSync(join(dir, r.file))).map((r) => [r.file, r])).values()]
  const target = join(out, id)
  mkdirSync(target, { recursive: true })
  cpSync(join(dir, 'captures'), join(target, 'captures'), { recursive: true })
  for (const file of ['menus.md', 'application.log']) if (existsSync(join(dir, file))) cpSync(join(dir, file), join(target, file))
  writeFileSync(join(target, 'manifest.tsv'), ['groupe\tidentifiant\ttitre\taccès\tthème\tfaçon\tfichier', ...taken.map((r) => [r.group, r.id, r.title, r.path, r.theme, r.kind, r.file].map((v) => String(v ?? '').replace(/[\t\n]+/g, ' ')).join('\t'))].join('\n') + '\n')
  const seenFile = join(dir, 'texts.json')
  const own = reasons.filter(([, , only]) => !only || only === id).map(([pattern, why]) => [new RegExp(pattern), why])
  results[id] = {
    name, rows: taken, all: rows,
    checked: coverage(inventory.items, rows.filter((r) => !r.file || existsSync(join(dir, r.file))), own),
    texts: textsSeen(inventory.strings, existsSync(seenFile) ? JSON.parse(readFileSync(seenFile, 'utf8')) : [])
  }
}
const present = SYSTEMS.filter(([id]) => results[id])

// ---------- the checked list ----------
const families = [...new Set(inventory.items.map((item) => item.family))]
const summary = [`| Famille | Points | ${present.map(([, n]) => n).join(' | ')} |`, `|---|---|${present.map(() => '---').join('|')}|`]
for (const family of families) {
  const total = inventory.items.filter((i) => i.family === family).length
  summary.push(`| ${family} | ${total} | ${present.map(([id]) => results[id].checked.filter((i) => i.family === family && i.captured).length).join(' | ')} |`)
}
summary.push(`| **Total** | ${inventory.items.length} | ${present.map(([id]) => results[id].checked.filter((i) => i.captured).length).join(' | ')} |`)
summary.push(`| **Sans capture** | | ${present.map(([id]) => results[id].checked.filter((i) => !i.captured).length).join(' | ')} |`)
summary.push(`| dont sans raison établie | | ${present.map(([id]) => results[id].checked.filter((i) => !i.captured && !i.reason).length).join(' | ')} |`)
summary.push(`| Textes du catalogue vus | ${Object.keys(inventory.strings).length} | ${present.map(([id]) => results[id].texts.filter((t) => t.seen).length).join(' | ')} |`)

const list = ['# Liste complète, tirée du code, cochée système par système', '', 'La couverture n’est **pas** de 100 % : chaque ligne « ❌ » est un point sans image.', '', ...summary, '']
for (const family of families) {
  list.push(`## ${family}`, '', `| Point | ${present.map(([, n]) => n).join(' | ')} |`, `|---|${present.map(() => '---').join('|')}|`)
  inventory.items.filter((i) => i.family === family).forEach((item) => {
    const cells = present.map(([id]) => {
      const got = results[id].checked.find((i) => i.id === item.id)
      return got.captured ? `✅ ${got.pictures[0].replace(/^captures\//, '').replace(/-(clair|sombre)\.png$/, '')}` : `❌ ${(got.reason || 'aucune raison établie').replace(/\|/g, '/').slice(0, 160)}`
    })
    list.push(`| ${String(item.label || item.id).replace(/\|/g, '/').slice(0, 90)} \`${item.id}\` | ${cells.join(' | ')} |`)
  })
  list.push('')
}
writeFileSync(join(out, 'COUVERTURE.md'), list.join('\n'))

const unseen = ['# Textes du catalogue français qu’aucune capture ne montre', '', 'Un texte absent ici a été lu sur au moins une capture. La lecture est automatique (texte visible des pages de Lucium) : les menus et boîtes du système et les infobulles n’y comptent pas.', '']
for (const [id, name] of present) {
  const missing = results[id].texts.filter((t) => !t.seen)
  unseen.push(`## ${name} : ${missing.length}`, '', ...missing.map((t) => `- \`${t.key}\` ${t.text.replace(/\n/g, ' ')}`), '')
}
writeFileSync(join(out, 'TEXTES-NON-VUS.md'), unseen.join('\n'))

// ---------- differences ----------
const only = ['# Différences entre systèmes (relevées par la capture)', '']
const ids = Object.fromEntries(present.map(([id]) => [id, new Set(results[id].rows.map((r) => `${r.group}/${r.id}`))]))
for (const [id, name] of present) {
  const alone = [...ids[id]].filter((key) => present.every(([other]) => other === id || !ids[other].has(key))).sort()
  only.push(`## Capturé sur ${name} seulement : ${alone.length}`, '', ...alone.map((key) => `- ${key}`), '')
}
only.push(
  '## Ce qui change à l’œil', '',
  '| | macOS | Windows | Linux |', '|---|---|---|---|',
  '| Boutons de fenêtre | pastilles en haut à gauche, dans la barre latérale | réduire, agrandir, fermer en haut à droite | aucun sur les captures (gestionnaire de fenêtres du runner : openbox) |',
  '| Menus de l’application | barre des menus du système, en haut de l’écran | bouton « ☰ Menu » en tête de la barre latérale | barre des menus dans la fenêtre, au-dessus de la barre d’outils |',
  '| Police | San Francisco | Segoe UI | Ubuntu / DejaVu (celles du runner : varie d’une distribution à l’autre) |',
  '| Boîtes et menus du système | style macOS | style Windows | style GTK |',
  '| Densité des images | 2× | 1× | 2× |', '',
  '## Barre des menus', '', 'Le relevé complet de chaque système est dans `<système>/menus.md` (mêmes douze menus sur les trois).')
writeFileSync(join(out, 'DIFFERENCES.md'), only.join('\n'))

// ---------- one PDF per system ----------
for (const [id, name] of present) {
  const work = mkdtempSync(join(tmpdir(), 'designer-pdf-'))
  const screens = new Map()
  for (const row of results[id].rows) {
    const key = `${row.group}/${row.id}`
    screens.set(key, { ...(screens.get(key) ?? {}), [row.theme]: row })
  }
  const image = (row) => {
    const file = join(work, row.file.replace(/\//g, '--').replace(/png$/, 'jpg'))
    execFileSync('magick', [join(out, id, row.file), '-background', 'white', '-flatten', '-resize', '1500x>', '-quality', '82', '-strip', file])
    return pathToFileURL(file).href
  }
  const sorted = [...screens.entries()].sort(([a], [b]) => a.localeCompare(b, 'fr', { numeric: true }))
  let body = `<section class="pg"><h1>Lucium 1.1.28 · ${name}</h1><p>${sorted.length} écrans, ${results[id].rows.length} captures, profil de démonstration. Clair en haut, sombre en bas.</p><p><b>Ce n’est pas la totalité</b> : ${results[id].checked.filter((i) => !i.captured).length} points de la liste sans image (COUVERTURE.md).</p></section>`
  sorted.forEach(([, pair], i) => {
    const row = pair.clair ?? pair.sombre
    body += `<section class="pg"><header><small>${e(row.group)}</small><b>${e(row.title)}</b><small>${e(row.path ?? '')} · ${e(row.kind)}</small></header>`
    for (const theme of ['clair', 'sombre']) body += pair[theme] ? `<div class="im"><img src="${image(pair[theme])}"></div>` : `<div class="im">${theme} : non capturé</div>`
    body += `<footer>${e(row.id)} · ${i + 2}</footer></section>`
  })
  const css = '@page{size:A4;margin:8mm}body{font:10pt -apple-system,sans-serif;margin:0}.pg{break-after:page;height:279mm;overflow:hidden;position:relative}header{height:17mm;overflow:hidden}header b,header small{display:block}header small{color:#555}.im{height:126mm;margin-bottom:2mm;text-align:center}.im img{max-width:100%;max-height:100%;border:1px solid #ccc}footer{position:absolute;bottom:0;font-size:8pt;color:#888}h1{margin-top:60mm}'
  const page = join(work, 'planche.html')
  writeFileSync(page, `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Lucium 1.1.28 ${name}</title><style>${css}</style><body>${body}</body></html>`)
  const pdf = join(out, `Lucium-1.1.28-${id}.pdf`)
  execFileSync(shell(), ['--headless', '--disable-gpu', '--allow-file-access-from-files', `--user-data-dir=${join(work, 'profile')}`, '--no-pdf-header-footer', `--print-to-pdf=${pdf}`, pathToFileURL(page).href], { timeout: 900_000, stdio: 'ignore' })
  rmSync(work, { recursive: true, force: true })
  console.log(name, sorted.length, 'screens', results[id].rows.length, 'pictures', pdf)
}

writeFileSync(join(out, 'LISEZ-MOI.md'), ['# Export de l’interface de Lucium 1.1.28 pour le graphiste', '', 'Produit sur la CI GitHub à partir des sources, en mode démonstration (`--demo-state`, profil jetable, réseau coupé, données fictives, interface en français).', '', ...present.map(([id, n]) => `- \`${id}/\` : ${n}, avec \`manifest.tsv\` ; PDF \`Lucium-1.1.28-${id}.pdf\``), '- `COUVERTURE.md` : la liste complète tirée du code, cochée', '- `TEXTES-NON-VUS.md` : les textes qu’aucune capture ne montre', '- `DIFFERENCES.md` : ce qui change d’un système à l’autre', '', '## Couverture', '', 'Elle n’est **pas** de 100 %.', '', ...summary, '', '## Limites des images', '',
  '- Runners de la CI : pas de matériel réel (ni Touch ID, ni Windows Hello, ni caméra) ; fond d’écran et polices du runner.',
  '- `splitdrop` (voile « Scinder ») est forcé : le pan sombre à gauche vient du rendu simulé, pas de l’interface.',
  '- Windows est en 1× (écran virtuel 1920 × 1080).',
  '- Les infobulles et cartes au survol sont provoquées par un survol simulé.', '',
  '## Façon', '', '- « réel » : ouvert comme une personne l’ouvre ; « forcé » : la vraie feuille dessinée avec des données fictives (serveur, appareil ou réseau nécessaires) ; « système » : menu ou boîte du système.'].join('\n') + '\n')
console.log(summary.join('\n'))
