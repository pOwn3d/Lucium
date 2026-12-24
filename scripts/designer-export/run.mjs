// Takes every scene of scenes.mjs, light then dark, on the system it runs on, and writes the pictures, pictures.jsonl (one line per
// picture or failure), texts.json (the words seen) and menus.md into out-designer/<system>/. Runs from the built sources (out/).
// `EXPORT_ONLY=group,group` limits a run. It opens windows and sends keys: for a throw-away runner only.

import { execFileSync } from 'node:child_process'
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createServer as createSecureServer } from 'node:https'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { inventory, PANE_OF } from './inventory.mjs'
import { Lucium, OS, OUT, ROOT, log, sleep, stopSystem, systemEscape, within } from './lib.mjs'
import * as S from './scenes.mjs'

// The same hook as inventory.mjs lets Node read src/shared: it is loaded before extra.mjs asks for it.
const X = await import('./extra.mjs')

if (!process.env.CI) throw new Error('designer-export opens windows and sends keys to the whole system: it runs on a CI runner only')

// ---------- the demonstration site ----------

const SITE_DIR = join(ROOT, 'scripts/designer-export/site')
const work = mkdtempSync(join(tmpdir(), 'lucium-export-site-'))

function wav() {
  const samples = Buffer.alloc(8000)
  const head = Buffer.alloc(44)
  head.write('RIFF'); head.writeUInt32LE(36 + samples.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(8000, 24); head.writeUInt32LE(16000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(samples.length, 40)
  return Buffer.concat([head, samples])
}

function pdf() {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  const text = 'BT /F1 24 Tf 72 760 Td (Document de demonstration) Tj ET'
  objects[3] = `<< /Length ${text.length} >>\nstream\n${text}\nendstream`
  let body = '%PDF-1.4\n'
  const offsets = objects.map((object, i) => { const at = body.length; body += `${i + 1} 0 obj\n${object}\nendobj\n`; return at })
  const xref = body.length
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(body, 'latin1')
}

const page = (title, body) => `<!doctype html><html lang="fr"><meta charset="utf-8"><title>${title}</title><body style="font:16px system-ui,sans-serif;max-width:640px;margin:30px auto"><h1>${title}</h1>${body}</body></html>`

const GENERATED = {
  '/demo.pdf': ['application/pdf', pdf()],
  '/demo.wav': ['audio/wav', wav()],
  '/donnees.json': ['application/json', JSON.stringify({ atelier: 'Lumière', ouvert: true, salles: [{ nom: 'Est', places: 12 }, { nom: 'Ouest', places: 8 }] })],
  '/notes.md': ['text/markdown; charset=utf-8', '# Notes de démonstration\n\nUn paragraphe avec du **gras** et un [lien](index.html).\n\n- premier point\n- second point\n\n```\nconst x = 1\n```\n'],
  '/menus.html': ['text/html; charset=utf-8', page('Menus', '<p><a id="lien" href="article.html">Lire l’article</a></p><p><img id="image" src="demo.png" width="200" alt="Image"> <a href="article.html"><img id="image-liee" src="demo.png?2" width="200" alt="Image liée"></a></p><p><video id="video" controls width="320" src="demo.mp4"></video></p><p><audio id="audio" controls src="demo.wav"></audio></p><p><input id="champ" value="Texte du champ"> <input id="secret" type="password" value="demonstration"></p><p id="texte">Un texte à sélectionner.</p><p><textarea id="faute" lang="fr" spellcheck="true">Bonjoure le monde</textarea></p><iframe id="cadre" src="article.html" width="400" height="120"></iframe>')],
  '/demandes.html': ['text/html; charset=utf-8', page('Demandes d’une page', ['alerte:alert("Message de démonstration.")', 'confirmer:confirm("Confirmer la démonstration ?")', 'saisir:prompt("Nom de l’atelier ?", "Lumière")', 'position:navigator.geolocation.getCurrentPosition(()=>{},()=>{})', 'notifications:Notification.requestPermission()', 'camera:navigator.mediaDevices.getUserMedia({video:true}).catch(()=>{})', 'micro:navigator.mediaDevices.getUserMedia({audio:true}).catch(()=>{})', 'pressepapiers:navigator.clipboard.readText().catch(()=>{})', 'partage:navigator.mediaDevices.getDisplayMedia({video:true}).catch(()=>{})', 'fichier:document.getElementById("f").click()'].map((entry) => { const [id, ...code] = entry.split(':'); return `<button id="${id}" onclick='${code.join(':').replace(/'/g, '&#39;')}'>${id}</button> ` }).join('') + '<input type="file" id="f" hidden>')],
  '/retient.html': ['text/html; charset=utf-8', page('Page qui retient', '<p>Des changements non enregistrés.</p><script>addEventListener("beforeunload", (e) => { e.preventDefault(); e.returnValue = "" })</script>')]
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.csv': 'text/csv', '.mp4': 'video/mp4' }

function serve(request, response) {
  const path = new URL(request.url, S.SITE).pathname
  if (path === '/lente') return
  if (path === '/ferme') return request.socket.destroy()
  if (path === '/boucle') return response.writeHead(302, { location: '/boucle' }).end()
  if (path === '/auth') return response.writeHead(401, { 'www-authenticate': 'Basic realm="Atelier de démonstration"' }).end()
  if (path === '/vide-404' || path === '/vide-500') return response.writeHead(Number(path.slice(-3))).end()
  if (GENERATED[path]) return response.writeHead(200, { 'content-type': GENERATED[path][0] }).end(GENERATED[path][1])
  try {
    const file = path === '/' ? 'index.html' : path.slice(1).replace(/[^\w.-]/g, '')
    const body = file === 'demo.mp4' ? readFileSync(join(ROOT, 'resources/backgrounds/lucium-dunes.mp4')) : readFileSync(join(SITE_DIR, file))
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', ...(file.endsWith('.csv') ? { 'content-disposition': 'attachment' } : {}) }).end(body)
  } catch (error) {
    if (error.code !== 'ENOENT') log(`site: ${path}: ${error.message}`)
    response.writeHead(404, { 'content-type': TYPES['.html'] }).end(page('Page introuvable', '<p>Cette page n’existe pas sur le site de démonstration.</p>'))
  }
}

const servers = [createServer(serve).listen(8780, '127.0.0.1')]
try {
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(work, 'key.pem'), '-out', join(work, 'cert.pem'), '-days', '2', '-subj', '/CN=localhost'], { stdio: 'ignore' })
  servers.push(createSecureServer({ key: readFileSync(join(work, 'key.pem')), cert: readFileSync(join(work, 'cert.pem')) }, serve).listen(8781, '127.0.0.1'))
} catch (error) {
  log(`no https server, the certificate page will be a refused connection: ${error.message}`)
}

// ---------- the run ----------

mkdirSync(OUT, { recursive: true })
const found = await inventory()
writeFileSync(join(OUT, 'inventory.json'), JSON.stringify(found))
const seen = new Set()
const record = (row) => appendFileSync(join(OUT, 'pictures.jsonl'), JSON.stringify({ os: OS, ...row }) + '\n')
const only = process.env.EXPORT_ONLY ? process.env.EXPORT_ONLY.split(',') : undefined
const THEMES = [['clair', 'light'], ['sombre', 'dark']]

let app = null
/** Variables of the next launch (the demonstration extension). */
let launchEnv = {}
/** The language of the next launch, restarts after a failure included. */
let language = 'fr'
async function session(kind) {
  if (app) return app
  app = await Lucium.start({ language, env: launchEnv })
  await app.ui('window.lucium.closeOverlay()')
  if (kind === 'seeded') await S.seed(app)
  return app
}

async function drop() {
  if (app) await app.stop().catch((error) => log(`stop: ${error.message}`))
  app = null
}

async function alive() {
  try {
    await app.main(() => 1, null, 6000)
    await app.ui('1')
    return true
  } catch (error) {
    log(`not answering: ${error.message.split('\n')[0]}`)
    await systemEscape()
    await sleep(800)
    return app.ui('1').then(() => true, () => false)
  }
}

async function photograph(scene, theme, id, title, extra = {}) {
  const file = `captures/${scene.group}/${id}-${theme}.png`
  mkdirSync(join(OUT, 'captures', scene.group), { recursive: true })
  if (scene.draw) await scene.draw(app, join(OUT, file))
  else await app.picture(join(OUT, file), scene.target ?? 'main')
  for (const text of await app.texts().catch((error) => { log(`texts: ${error.message}`); return [] })) seen.add(text)
  const box = app.boxes.at(-1)
  record({ group: scene.group, id, title, path: scene.path, theme, file, covers: scene.covers ?? [], kind: scene.kind ?? (box ? 'système' : extra.kind ?? 'réel'), tip: scene.tip, box })
}

/** Each entry of the drawn menu that opens a submenu, opened and photographed. */
async function submenus(scene, theme) {
  const count = await app.page('drawn-menu.html', `document.querySelectorAll('[role=menu] [aria-haspopup=menu]').length`).catch((error) => { log(`no drawn menu for ${scene.id}: ${error.message.split('\n')[0]}`); return 0 })
  for (let i = 0; i < count; i++) {
    const label = await app.page('drawn-menu.html', `(() => { const e = document.querySelectorAll('[role=menu] [aria-haspopup=menu]')[${i}]; if (!e) return ''; e.click(); return e.querySelector('.lu-menu-label')?.textContent ?? '' })()`)
    if (!label) continue
    await sleep(700)
    await photograph(scene, theme, `${scene.id}-sous-menu-${i + 1}`, `${scene.title} › ${label}`)
    await scene.open(app)
  }
}

/** A scene that fails is tried once more on a new profile: what an earlier scene left behind is not its fault. */
async function run(scene) {
  for (const [theme, appearance] of THEMES) {
    let failed = await attempt(scene, theme, appearance)
    if (failed) {
      await drop()
      await session('seeded')
      failed = await attempt(scene, theme, appearance)
    }
    if (failed) record({ group: scene.group, id: scene.id, title: scene.title, theme, covers: scene.covers ?? [], error: failed })
  }
}

/** Scenes that open a window of the system (print, choose a file): it does not leave with Escape on every system. */
const LEAVES_A_WINDOW = /imprimer|enregistrer|ouvrir|importer|exporter|restaurer|fusionner|empaqueter|charger|fichier|choisir|pdf/i

/** One try in one theme; the message of its failure, or '' when it was photographed. */
async function attempt(scene, theme, appearance) {
    let failure = ''
    app.boxes.length = 0
    try {
      await within((async () => {
        await S.reset(app)
        await app.set({ interfaceAppearance: appearance }, 600)
        const kind = await scene.open(app)
        if (scene.scroll) {
          const size = await app.page('settings.html', `(() => { const e = [...document.querySelectorAll('*')].filter((e) => e.scrollHeight - e.clientHeight > 30 && /auto|scroll/.test(getComputedStyle(e).overflowY)).sort((a, b) => b.clientHeight - a.clientHeight)[0]; window.__scroll = e ?? document.scrollingElement; window.__scroll.scrollTop = 0; return { max: window.__scroll.scrollHeight - window.__scroll.clientHeight, view: window.__scroll.clientHeight } })()`)
          const steps = size.max < 30 ? 1 : Math.min(10, Math.ceil(size.max / (size.view * 0.85)) + 1)
          for (let k = 0; k < steps; k++) {
            if (steps > 1) { await app.page('settings.html', `window.__scroll.scrollTop = ${Math.round((size.max * k) / (steps - 1))}`); await sleep(350) }
            await photograph(scene, theme, steps > 1 ? `${scene.id}-${k + 1}` : scene.id, steps > 1 ? `${scene.title} (${k + 1} sur ${steps})` : scene.title, { kind })
          }
        } else {
          await photograph(scene, theme, scene.id, scene.title, { kind })
          if (scene.submenus) await submenus(scene, theme)
        }
      })(), 90_000, `${scene.group}/${scene.id}`)
    } catch (error) {
      const message = error.message.split('\n')[0]
      log(`FAILED ${scene.group}/${scene.id} (${theme}): ${message}`)
      failure = message
    }
    // A box of the system does not always leave with Escape, and would be in every picture after: the application is restarted.
    const windowed = ['03-demandes-des-pages', '11-actions-des-menus'].includes(scene.group) && LEAVES_A_WINDOW.test(scene.id)
    if ((app.boxes.length > 0 && (!scene.keepsBox || failure)) || windowed) {
      await systemEscape()
      await drop()
      await session('seeded')
      return failure
    }
    try {
      await (scene.close ?? S.reset)(app)
    } catch (error) {
      log(`close ${scene.id}: ${error.message.split('\n')[0]}`)
      if (scene.restartOnFailedClose) { await drop(); await session('seeded') }
    }
    if (!(await alive())) { log('restarting the application'); await drop(); await session('seeded') }
    return failure
}

async function group(name, kind, scenes) {
  if (only && !only.includes(name)) return
  log(`=== ${name}`)
  try {
    await session(kind)
    const list = typeof scenes === 'function' ? await scenes(app) : scenes
    log(`${list.length} scenes`)
    // `EXPORT_SCENES` is a regular expression on the identifiers: a few scenes of a group are taken again.
    const wanted = process.env.EXPORT_SCENES ? new RegExp(process.env.EXPORT_SCENES) : null
    for (const scene of list) if (!wanted || wanted.test(scene.id)) await run(scene)
  } catch (error) {
    log(`GROUP FAILED ${name}: ${error.stack}`)
    record({ group: name, id: name, title: name, error: error.message.split('\n')[0], covers: [] })
    await drop()
  }
}

await group('espace-vide', 'fresh', [{ group: '01-fenetre', id: 'espace-vide', title: 'Espace vide (aucun onglet)', path: 'Profil neuf', covers: ['state:espace-vide', 'surface:index'], open: async () => {} }])
await drop()
await group('fenetre', 'seeded', S.windowScenes())
await drop()
await group('pages', 'seeded', S.pageScenes())
await group('commandes', 'seeded', S.commandScenes())
await group('panneaux', 'seeded', S.panelScenes())
await group('forcees', 'seeded', S.forcedScenes())
await group('infobulles', 'seeded', S.tooltipScenes)
await drop()
await group('demandes', 'seeded', S.promptScenes())
await drop()
await group('menus', 'seeded', S.contextMenuScenes())
await group('menus-de-page', 'seeded', S.pageMenuScenes())
await group('barre-des-menus', 'seeded', async (app) => {
  const tree = await app.main(({ Menu }) => {
    const lines = []
    const walk = (items, depth) => { for (const item of items) { if (item.visible === false) continue; if (item.type === 'separator') { lines.push(`${'  '.repeat(depth)}- ———`); continue } lines.push(`${'  '.repeat(depth)}- ${item.label}${item.accelerator ? ` (${item.accelerator})` : ''}${item.enabled ? '' : ' [grisé]'}${item.checked ? ' [coché]' : ''}`); if (item.submenu) walk(item.submenu.items, depth + 1) } }
    walk(Menu.getApplicationMenu().items, 0)
    return lines
  })
  writeFileSync(join(OUT, 'menus.md'), `# Barre des menus (${OS})\n\n${tree.join('\n')}\n`)
  return S.menuBarScenes(app)
})
await drop()
await group('actions', 'seeded', async (app) => {
  const { scenes, skipped } = await S.menuActionScenes(app)
  for (const { id, why } of skipped) record({ group: '11-actions-des-menus', id, title: id, covers: [id], skipped: why })
  return scenes
})
await drop()
await group('annotation', 'seeded', S.annotationScenes())
await drop()
const settings = (variant) => S.settingsScenes(found.settingsPages, found.subpages, variant, (anchor) => PANE_OF[anchor])
for (const [code, name] of [['en', 'anglais'], ['es', 'espagnol']]) {
  language = code
  await group('langues', 'seeded', S.languageScenes(code, name))
  await drop()
}
language = 'fr'
await group('reglages', 'seeded', settings(''))
await group('reglages-fonctions', 'seeded', async (app) => { await app.set(S.FEATURES_ON, 1500); return settings('-fonctions') })
await group('panneaux-fonctions', 'seeded', async (app) => { await app.set(S.FEATURES_ON, 1500); return S.panelScenes().filter((s) => /^(notes|bookmarks|tabgrid|json|passwords|capture|qr|translatepop|workview|workviews|findreplace|boost)$/.test(s.id)).map((s) => ({ ...s, id: `${s.id}-fonctions` })) })
await drop()

if (!only || only.includes('demo')) {
  for (const [zone, title, target] of S.DEMO_ZONES) {
    const id = zone.replace(':', '-')
    for (const [theme, appearance] of THEMES) {
      const scene = { group: '14-mode-demo', id, title, path: `Mode démo : ${zone}`, target, covers: [`demo:${zone}`, ...(zone.startsWith('sync-conflict') ? ['panel:syncconflict', 'surface:overlay'] : [])] }
      try {
        app = await Lucium.start({ demo: zone })
        // The update is offered by the main process a moment after the launch, and only once: each theme has its own launch.
        await app.set({ interfaceAppearance: appearance }, 1800)
        await sleep(2500)
        await photograph(scene, theme, id, title)
        if (zone === 'import:done') {
          await app.page('overlay.html', 'document.querySelector("input[type=radio]")?.click()')
          for (const [step, button] of [['apercu', 'Importer'], ['termine', 'Confirmer']]) {
            await sleep(600)
            await app.page('overlay.html', `[...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(button)}))?.click()`)
            await sleep(1500)
            await photograph(scene, theme, `${id}-${step}`, `${title} : ${step}`)
          }
        }
        if (zone === 'security:to-review') {
          await app.page('settings.html', `[...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith('Relire'))?.click()`)
          await sleep(1500)
          await photograph(scene, theme, `${id}-detail`, `${title} : détail`)
        }
      } catch (error) {
        log(`FAILED demo ${zone}: ${error.message.split('\n')[0]}`)
        record({ ...scene, theme, error: error.message.split('\n')[0] })
      }
      await drop()
    }
  }
}

const needsExtra = !only || only.some((name) => ['etats', 'boites', 'extension'].includes(name))
if (needsExtra) {
  const made = await X.prepare()
  await group('etats', 'seeded', X.stateScenes(made.dir))
  await drop()
  await group('boites', 'seeded', X.boxScenes(made.dir))
  await drop()
  launchEnv = { LUCIUM_EXTENSIONS: made.extension }
  await group('extension', 'seeded', X.extensionScenes())
  await drop()
}

writeFileSync(join(OUT, 'texts.json'), JSON.stringify([...seen]))
for (const server of servers) { server.closeAllConnections(); server.close() }
stopSystem()
rmSync(work, { recursive: true, force: true })
const rows = readFileSync(join(OUT, 'pictures.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line))
log(`${rows.filter((r) => r.file).length} pictures, ${rows.filter((r) => r.error).length} failures`)
copyFileSync(join(ROOT, 'package.json'), join(OUT, 'package.json'))
// A run that photographs almost nothing is a failed run.
process.exit(rows.filter((r) => r.file).length > 100 || only ? 0 : 1)
