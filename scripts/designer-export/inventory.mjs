// The list of what there is to photograph, read from the sources of the application: panels, settings, windows, menus, boxes of the
// system, tooltips, demonstration states and the whole French catalogue of the texts. `node inventory.mjs <out.json>`.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const read = (path) => readFileSync(join(ROOT, path), 'utf8')

/** The imports of src/shared carry no extension: Node needs one to load the catalogue. */
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context)
    } catch (error) {
      if (!specifier.startsWith('.')) throw error
      return next(`${specifier}.ts`, context)
    }
  }
})

const list = (source, name) => [...new RegExp(`${name} = \\[([\\s\\S]*?)\\] as const`).exec(source)[1].matchAll(/'([^']+)'/g)].map((m) => m[1])

function files(dir, keep) {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(`${dir}/${entry.name}`, keep) : keep(entry.name) ? [`${dir}/${entry.name}`] : []))
}

export async function inventory() {
  const ipc = read('src/shared/ipc.ts')
  const union = ipc.slice(ipc.indexOf('OverlayPanelRequest ='), ipc.indexOf('export type OverlayRequest ='))
  const panels = [...new Set([...union.matchAll(/\{ panel: '([a-z]+)'/g)].map((m) => m[1]))]
  const settingsPages = list(ipc, 'SETTINGS_PAGES')
  const subpages = list(ipc, 'SETTINGS_SUBPAGES')
  const surfaces = [...read('src/main/shell/surface-load.ts').match(/page: ('[^;]*?');? hash/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
  const menuBlock = ipc.slice(ipc.indexOf('export type MenuTarget ='), ipc.indexOf('export type DownloadCommand'))
  const menus = [...new Set([...menuBlock.matchAll(/kind: '([a-z]+)'/g)].map((m) => m[1]))].filter((kind) => kind !== 'toolbar' && kind !== 'part')
  const parts = list(ipc, 'SIDEBAR_PARTS')
  const { fr } = await import(pathToFileURL(join(ROOT, 'src/shared/i18n-fr.ts')).href)

  const boxes = []
  for (const file of files('src/main', (name) => name.endsWith('.ts') && !/test|smoke/.test(name))) {
    const lines = read(file).split('\n')
    lines.forEach((line, i) => {
      const call = /(showMessageBox(?:Sync)?|showOpenDialog|showSaveDialog|showErrorBox)\(/.exec(line)
      if (!call || /^\s*(\/\/|\*)|=>\s*Promise<|^\s*showMessageBox\(window/.test(line)) return
      const key = /t\('([a-z0-9.-]+)'/.exec(lines.slice(i, i + 4).join(' '))?.[1]
      boxes.push({ file, line: i + 1, call: call[1], key: key ?? '', text: key ? fr[key] ?? '' : '' })
    })
  }

  const tips = new Set()
  for (const file of files('src/renderer', (name) => name.endsWith('.tsx') && !name.includes('test'))) {
    for (const line of read(file).split('\n')) {
      if (!/data-tip/.test(line)) continue
      for (const [, key] of line.matchAll(/t\('([a-z0-9.-]+)'/g)) tips.add(key)
    }
  }

  const items = [
    ...panels.map((p) => ({ id: `panel:${p}`, family: 'Panneaux et feuilles', label: p })),
    ...settingsPages.map((p) => ({ id: `settings:${p}`, family: 'Réglages : pages', label: p })),
    ...subpages.map((p) => ({ id: `settings:*/${p}`, family: 'Réglages : sous-pages', label: p })),
    ...surfaces.map((p) => ({ id: `surface:${p}`, family: 'Fenêtres et surfaces', label: p })),
    ...menus.map((p) => ({ id: `menu:${p}`, family: 'Menus contextuels de l’interface', label: p })),
    ...['more', 'capture'].map((p) => ({ id: `menu:toolbar/${p}`, family: 'Menus contextuels de l’interface', label: `barre d’outils ${p}` })),
    ...parts.map((p) => ({ id: `menu:part/${p}`, family: 'Menus contextuels de l’interface', label: `barre latérale ${p}` })),
    ...['fond', 'lien', 'image', 'image-liee', 'video', 'audio', 'champ', 'mot-de-passe', 'selection', 'faute', 'cadre'].map((p) => ({ id: `menu:page/${p}`, family: 'Menus contextuels des pages', label: p })),
    ...['page-et-barre', 'dossier-replie', 'barre-masquee', 'barre-flottante', 'barre-outils-masquee', 'mode-compact', 'barre-repliee', 'barre-a-droite', 'barre-repliee-droite', 'plein-ecran', 'fenetre-etroite', 'vue-scindee-2', 'vue-scindee-3', 'vue-scindee-4', 'chargement', 'mode-lecture', 'message', 'apercu-mobile', 'zoom', 'telechargement', 'onglet-en-veille', 'fenetre-privee', 'nouvelle-fenetre', 'mini-fenetre', 'gestionnaire-de-taches', 'a-propos', 'fenetre-flottante', 'video-flottante', 'lecteur-media', 'erreur-connexion-refusee', 'erreur-dns', 'erreur-certificat', 'erreur-404', 'erreur-404-vide', 'erreur-500-vide', 'erreur-reponse-vide', 'erreur-redirections', 'erreur-adresse', 'erreur-details', 'page-plantee', 'visionneuse-pdf', 'page-json', 'page-markdown', 'page-video', 'page-image', 'survol-onglet', 'survol-favori', 'survol-dossier', 'annotation-curseur', 'annotation-stylo', 'annotation-surligneur', 'annotation-formes', 'annotation-formes-rectangle', 'annotation-formes-ovale', 'annotation-formes-losange', 'annotation-formes-trait', 'annotation-formes-flèche', 'annotation-gomme', 'annotation-laser', 'annotation-couleur', 'bouton-menu', 'espace-vide',
      // States known to need more than the script does: they stay on the list so that the report says why.
      'glisser-deposer', 'redimensionner-la-barre', 'survol-appui-desactive-focus', 'animations', 'anglais-espagnol', 'onglet-son-coupe', 'verrou-de-lucium', 'espace-verrouille', 'fenetre-invite', 'hors-ligne', 'navigation-bloquee-securite', 'appel-video', 'partage-fenetre-annotee', 'touch-id-ou-windows-hello', 'appairage-iphone', 'synchronisation-active', 'extension-installee', 'notification-systeme', 'menu-dock-ou-barre-des-taches', 'icone-application', 'installeur'].map((p) => ({ id: `state:${p}`, family: 'États', label: p })),
    ...['vault:unlocked', 'update:offered', 'import:done', 'security:to-review', 'sync-conflict:settled'].map((p) => ({ id: `demo:${p}`, family: 'Écrans du mode démo', label: p })),
    ...boxes.map((b) => ({ id: `box:${relative('src/main', b.file).replaceAll('\\', '/')}:${b.line}`, family: 'Boîtes du système (appels du code)', label: `${b.call} ${b.text || b.key}`.trim(), text: b.text })),
    ...[...tips].filter((k) => fr[k]).map((k) => ({ id: `tipkey:${k}`, family: 'Infobulles (textes du code)', label: fr[k], text: fr[k] }))
  ]
  return { items, panels, settingsPages, subpages, strings: fr }
}

/** The page a subpage of the Settings hangs from. */
export const PANE_OF = { contrast: 'appearance', awake: 'tabs', containers: 'features', sitesearches: 'navigation', linkroutes: 'navigation', exceptions: 'protection', clearonclose: 'protection', permissions: 'protection', lockoptions: 'protection', filterlists: 'protection', network: 'protection', extensionfolders: 'tools', translatelists: 'tools', userscripts: 'features', pagewatches: 'features', focus: 'features', shortcuts: 'keyboard', gestureshapes: 'keyboard', siteexclusions: 'keyboard', sync: 'files', securitycheck: 'protection' }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = await inventory()
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(found, null, 1))
  const counts = {}
  for (const item of found.items) counts[item.family] = (counts[item.family] ?? 0) + 1
  console.log(counts, 'textes', Object.keys(found.strings).length)
}
