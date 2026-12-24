// Every screen, sheet, menu, tooltip and state the export goes after. A scene opens something; run.mjs photographs it light then dark.
// `covers` are the identifiers of inventory.mjs a picture proves. `kind`: « réel » (opened the way a person opens it), « forcé » (the
// real panel drawn with made-up data handed to it, because only a server, a device or the network would ask for it), « système » (a menu
// or a box of the system).

import { OS, sleep, systemEscape } from './lib.mjs'

export const SITE = 'http://127.0.0.1:8780/'
export const SITE_TLS = 'https://127.0.0.1:8781/'

const ANCHOR = { x: 120, y: 120, width: 28, height: 28 }

export async function reset(app) {
  await app.ui('window.lucium.closeOverlay()')
  await app.main(({ webContents, BrowserWindow }) => {
    for (const contents of webContents.getAllWebContents()) {
      if (!contents.isDestroyed() && contents.getURL().includes('drawn-menu.html')) for (const type of ['keyDown', 'keyUp']) contents.sendInputEvent({ type, keyCode: 'Escape' })
    }
    const all = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed())
    const main = all.filter((w) => /\/index\.html/.test(w.webContents.getURL())).sort((a, b) => a.id - b.id)[0]
    for (const window of all) if (window !== main && window.isVisible()) window.close()
    if (main) { if (main.isFullScreen()) main.setFullScreen(false); main.webContents.sendInputEvent({ type: 'mouseMove', x: 700, y: 500 }) }
  })
  await sleep(350)
}

async function tab(app, part, wait = 900) {
  let found = (await app.snapshot()).tabs.find((t) => t.url.includes(part))
  if (!found) {
    await go(app, SITE + part, 1300)
    found = (await app.snapshot()).tabs.find((t) => t.url.includes(part))
  }
  if (!found) throw new Error(`no tab ${part}`)
  await app.dispatch({ type: 'tab/select', id: found.id }, wait)
  return found
}

async function go(app, url, wait = 1800) {
  await app.ui(`window.lucium.submitUrl(${JSON.stringify(url)}, 'new')`)
  await sleep(wait)
}

async function closeActive(app) {
  const state = await app.snapshot()
  const id = state.activeTabBySpace[state.activeSpaceId]
  if (id) await app.dispatch({ type: 'tab/close', id }, 400)
  await tab(app, 'formulaire.html', 500)
}

/** The layer of panels shows something: it was asked for by a way the main process accepted. */
const layerShows = (app) => app.main(async ({ BrowserWindow }) => {
  for (const window of BrowserWindow.getAllWindows()) {
    for (const view of window.contentView.children) {
      if (view.webContents?.getURL().split('#')[0].endsWith('/overlay.html') && view.getVisible() && view.getBounds().width > 1) return view.webContents.executeJavaScript('document.body.innerText.trim().length > 0 || document.querySelector("input, textarea, canvas") !== null')
    }
  }
  return false
})

/** A panel: asked for as the interface asks; drawn with its request when the main process keeps it for itself. */
const panel = (request, extra = {}) => ({
  async open(app) {
    const value = typeof request === 'function' ? await request(app) : request
    await app.open(value, extra.wait ?? 1200)
    if (value.panel === 'settings' || value.panel === 'extensions') return 'réel'
    if (await layerShows(app)) return 'réel'
    await app.force(value)
    if (!(await layerShows(app))) throw new Error(`the panel ${value.panel} draws nothing, neither asked for nor forced`)
    return 'forcé'
  }
})

const forced = (request) => ({
  async open(app) {
    const value = typeof request === 'function' ? await request(app) : request
    await app.force(value)
    if (!(await layerShows(app))) throw new Error(`the panel ${value.panel} draws nothing`)
    return 'forcé'
  }
})

const menuClick = (path, wait) => ({ async open(app) { await app.menu(path, wait) } })

// ---------- the profile the pictures are taken on ----------

export async function seed(app) {
  await app.set({ annotateBarHintSeen: true, warnBeforeQuitting: true })
  for (const page of ['index.html', 'composants.html']) await go(app, SITE + page, 1500)
  let state = await app.snapshot()
  const by = (part) => state.tabs.find((t) => t.url.includes(part))
  await app.dispatch({ type: 'favorite/add', url: SITE + 'index.html', title: 'Atelier Lumière' })
  await app.dispatch({ type: 'favorite/add', url: SITE + 'article.html', title: 'Le journal' })
  await app.dispatch({ type: 'tab/pin', id: by('index.html').id })
  for (const page of ['article.html?2', 'demo.png', 'article.html', 'formulaire.html']) await go(app, SITE + page, 1300)
  state = await app.snapshot()
  await app.dispatch({ type: 'folder/create-with', tabIds: [by('article.html?2').id, by('demo.png').id], name: 'Inspirations' })
  await app.dispatch({ type: 'folder/create', name: 'Lectures' })
  await tab(app, 'formulaire.html')
}

// ---------- scenes ----------

export function windowScenes() {
  const s = []
  const add = (id, title, path, scene) => s.push({ group: '01-fenetre', id, title, path, ...scene })
  const bar = (id, title, patch, back) => add(id, title, 'Affichage', { async open(app) { await app.set(patch, 1200) }, async close(app) { await app.set(back, 900) }, covers: [`state:${id}`] })
  add('page-et-barre', 'Fenêtre avec une page, favoris, épinglé, dossiers', 'Démarrage', { async open(app) { await tab(app, 'formulaire.html') }, covers: ['surface:index', 'state:page-et-barre'] })
  add('dossier-replie', 'Dossier replié', 'Clic sur un dossier', { async open(app) { const state = await app.snapshot(); await app.dispatch({ type: 'folder/toggle', id: state.folders.find((f) => f.name === 'Inspirations').id }, 700) }, async close(app) { const state = await app.snapshot(); await app.dispatch({ type: 'folder/toggle', id: state.folders.find((f) => f.name === 'Inspirations').id }, 500) }, covers: ['state:dossier-replie'] })
  bar('barre-masquee', 'Barre latérale masquée', { sidebarVisible: false }, { sidebarVisible: true })
  add('barre-flottante', 'Barre latérale flottante (pointeur au bord gauche)', 'Barre masquée, pointeur au bord', {
    async open(app) { await app.set({ sidebarVisible: false }, 1200); await app.pointer({ x: 2, y: 300 }); await app.ui('window.lucium.hotEdge(true)'); await sleep(2000) },
    async close(app) { await app.ui('window.lucium.hotEdge(false)'); await app.pointer(null); await app.set({ sidebarVisible: true }, 900) }, covers: ['state:barre-flottante'] })
  bar('barre-outils-masquee', 'Barre d’outils masquée', { showToolbar: false }, { showToolbar: true })
  bar('mode-compact', 'Mode compact', { compactMode: true }, { compactMode: false, sidebarVisible: true, showToolbar: true })
  add('barre-repliee', 'Barre latérale repliée', 'Affichage › Barre latérale', { async open(app) { await app.ui('window.lucium.windowSidebar({ op: "toggle-dock" })'); await sleep(1200) }, async close(app) { await app.ui('window.lucium.windowSidebar({ op: "toggle-dock" })'); await sleep(900) }, covers: ['state:barre-repliee'] })
  add('barre-a-droite', 'Barre latérale à droite', 'Affichage › Barre latérale', { async open(app) { await app.ui('window.lucium.windowSidebar({ op: "toggle-side" })'); await sleep(1200) }, async close(app) { await app.ui('window.lucium.windowSidebar({ op: "toggle-side" })'); await sleep(900) }, covers: ['state:barre-a-droite'] })
  add('barre-repliee-droite', 'Barre repliée, à droite', 'Affichage › Barre latérale', {
    async open(app) { await app.ui('window.lucium.windowSidebar({ op: "toggle-side" })'); await sleep(600); await app.ui('window.lucium.windowSidebar({ op: "toggle-dock" })'); await sleep(1200) },
    async close(app) { await app.ui('window.lucium.windowSidebar({ op: "toggle-dock" })'); await sleep(600); await app.ui('window.lucium.windowSidebar({ op: "toggle-side" })'); await sleep(900) }, covers: ['state:barre-repliee-droite'] })
  add('plein-ecran', 'Plein écran', 'Affichage › Plein écran', { async open(app) { await app.main(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('/index.html')).setFullScreen(true)); await sleep(2500) }, async close(app) { await reset(app); await sleep(2000) }, target: 'screen', covers: ['state:plein-ecran'] })
  for (const [width, height] of [[800, 600], [1100, 700]]) {
    let before
    add(`fenetre-${width}`, `Fenêtre étroite ${width} × ${height}`, 'Redimensionner', {
      async open(app) { before = await app.main(({ BrowserWindow }, size) => { const w = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('/index.html')); const old = w.getBounds(); w.setBounds({ ...old, ...size }); return old }, { width, height }); await sleep(1500) },
      async close(app) { await app.main(({ BrowserWindow }, bounds) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('/index.html')).setBounds(bounds), before); await sleep(900) },
      covers: [`state:fenetre-etroite`] })
  }
  const split = (id, title, parts) => add(id, title, 'Vue scindée', {
    async open(app) {
      const first = await tab(app, parts[0])
      for (const part of parts.slice(1)) { const state = await app.snapshot(); await app.dispatch({ type: 'split/create', tabId: first.id, withTabId: state.tabs.find((t) => t.url.includes(part)).id }, 900) }
      await sleep(900)
    },
    async close(app) { const state = await app.snapshot(); for (const part of parts.slice(1)) await app.dispatch({ type: 'split/remove', tabId: state.tabs.find((t) => t.url.includes(part)).id }, 400) },
    covers: [`state:${id}`] })
  split('vue-scindee-2', 'Vue scindée, deux volets', ['formulaire.html', 'composants.html'])
  split('vue-scindee-3', 'Vue scindée, trois volets', ['formulaire.html', 'composants.html', 'article.html?2'])
  split('vue-scindee-4', 'Vue scindée, quatre volets', ['formulaire.html', 'composants.html', 'article.html?2', 'demo.png'])
  add('chargement', 'Page en cours de chargement', 'Adresse lente', { async open(app) { await go(app, SITE + 'lente', 900) }, close: closeActive, covers: ['state:chargement'] })
  add('mode-lecture', 'Mode lecture', 'Affichage › Mode lecture', { async open(app) { await tab(app, 'article.html', 1200); await app.menu(['Affichage', 'Mode lecture'], 2500) }, async close(app) { await app.menu(['Affichage', 'Mode lecture'], 1000); await tab(app, 'formulaire.html') }, covers: ['state:mode-lecture'] })
  add('mode-lecture-impossible', 'Message : pas d’article à lire', 'Affichage › Mode lecture', { async open(app) { await tab(app, 'formulaire.html'); await app.menu(['Affichage', 'Mode lecture'], 1500) }, covers: ['state:message', 'surface:messages'] })
  add('apercu-mobile', 'Aperçu mobile', 'Affichage › Aperçu mobile', { async open(app) { await app.menu(['Affichage', 'Aperçu mobile'], 1800) }, async close(app) { await app.menu(['Affichage', 'Aperçu mobile'], 900) }, covers: ['state:apercu-mobile'] })
  add('zoom', 'Zoom de page et son repère', 'Affichage › Zoom avant', { async open(app) { await app.menu(['Affichage', 'Zoom avant'], 800) }, async close(app) { await app.menu(['Affichage', 'Taille réelle'], 500) }, covers: ['state:zoom'] })
  add('lire-plus-tard', 'Message après « Lire plus tard »', 'Page › Lire plus tard', { async open(app) { await app.menu(['Page', 'Lire plus tard'], 800) }, covers: ['state:message'] })
  add('telechargement', 'Téléchargement terminé, carte dans la barre', 'Lien de téléchargement', { async open(app) { await tab(app, 'composants.html'); await app.main(({ webContents }, url) => webContents.getAllWebContents().find((c) => c.getURL().startsWith(url)).executeJavaScript('document.querySelector("a[download]").click()', true), SITE + 'composants.html'); await sleep(1800) }, covers: ['state:telechargement'] })
  add('onglet-en-veille', 'Onglet en veille', 'Menu d’un onglet › Mettre en veille', { async open(app) { const state = await app.snapshot(); await tab(app, 'formulaire.html'); await app.ui(`window.lucium.sleepTab(${JSON.stringify(state.tabs.find((t) => t.url.includes('composants.html')).id)})`); await sleep(1500) }, covers: ['state:onglet-en-veille'] })
  const window = (id, title, path, menu, target, surface, wait = 2800) => add(id, title, path, { ...menuClick(menu, wait), target, covers: [`surface:${surface}`, `state:${id}`] })
  window('fenetre-privee', 'Fenêtre privée', 'Fichier › Nouvelle fenêtre privée', ['Fichier', 'Nouvelle fenêtre privée'], 'screen', 'index')
  window('nouvelle-fenetre', 'Deuxième fenêtre', 'Fichier › Nouvelle fenêtre', ['Fichier', 'Nouvelle fenêtre'], 'screen', 'index')
  window('mini-fenetre', 'Mini-fenêtre', 'Fichier › Nouvelle mini-fenêtre', ['Fichier', 'Nouvelle mini-fenêtre'], 'littlearc.html', 'littlearc')
  window('gestionnaire-de-taches', 'Gestionnaire de tâches', 'Outils › Gestionnaire de tâches', ['Outils', 'Gestionnaire de tâches'], 'taskmanager.html', 'taskmanager')
  add('a-propos', 'Fenêtre À propos', 'Menu › À propos', { async open(app) { await app.menu(['Lucium', 'À propos'], 2800) }, target: 'about.html', covers: ['surface:about', 'state:a-propos'] })
  add('fenetre-flottante', 'Fenêtre flottante d’une page', 'Menu d’un onglet › Afficher en fenêtre flottante', {
    async open(app) { const state = await app.snapshot(); await tab(app, 'formulaire.html'); await app.ui(`window.lucium.showMenu(${JSON.stringify({ kind: 'tab', id: state.tabs.find((t) => t.url.includes('composants.html')).id })})`); await sleep(900); await app.page('drawn-menu.html', `(() => { const e = [...document.querySelectorAll('[role=menuitem], button')].find((e) => e.textContent.includes('fenêtre flottante')); if (!e) throw new Error('no entry'); e.click() })()`); await sleep(2800) },
    target: 'screen', covers: ['surface:call-window', 'state:fenetre-flottante'] })
  add('video-flottante', 'Image dans l’image', 'Page › Image dans l’image', {
    async open(app) { await tab(app, 'composants.html', 1200); await app.main(({ webContents }, url) => webContents.getAllWebContents().find((c) => c.getURL().startsWith(url)).executeJavaScript('(async () => { const v = document.querySelector("video"); v.muted = true; v.loop = true; await v.play() })()', true), SITE + 'composants.html'); await app.menu(['Page', 'Image dans l’image'], 2800) },
    async close(app) { await app.menu(['Page', 'Image dans l’image'], 900) }, target: 'screen', covers: ['surface:floating-video', 'state:video-flottante'] })
  add('video-onglet-quitte', 'Vidéo quittée : lecteur dans la barre', 'Changer d’onglet pendant une vidéo', {
    async open(app) { await tab(app, 'composants.html', 1200); await app.main(({ webContents }, url) => webContents.getAllWebContents().find((c) => c.getURL().startsWith(url)).executeJavaScript('(async () => { const v = document.querySelector("video"); v.loop = true; v.muted = false; v.volume = 0.01; await v.play() })()', true), SITE + 'composants.html'); await sleep(1500); await tab(app, 'formulaire.html', 2000) },
    target: 'screen', covers: ['state:lecteur-media'] })
  add('fenetre-invite', 'Fenêtre invité', 'Fichier › Plus de fenêtres › Nouvelle fenêtre invité', {
    async open(app) {
      await app.set({ guestProfile: true }, 1500)
      const before = (await app.windows()).filter((w) => w.url === 'index.html').length
      await app.menu(['Fichier', 'Plus de fenêtres', 'Nouvelle fenêtre invité'], 4000)
      if ((await app.windows()).filter((w) => w.url === 'index.html').length <= before) throw new Error('no guest window')
    },
    async close(app) { await reset(app); await app.set({ guestProfile: false }, 600) }, target: 'screen', covers: ['surface:index', 'state:fenetre-invite'] })
  add('onglet-son-coupe', 'Onglet dont le son est coupé', 'Menu d’un onglet › Couper le son', {
    async open(app) {
      await tab(app, 'composants.html', 1200)
      await app.main(({ webContents }, url) => webContents.getAllWebContents().find((c) => c.getURL().startsWith(url)).executeJavaScript('(async () => { const v = document.querySelector("video"); v.loop = true; v.muted = false; v.volume = 0.01; await v.play() })()', true), SITE + 'composants.html')
      await sleep(1000)
      const playing = await tab(app, 'composants.html', 300)
      await app.ui(`window.lucium.toggleMute(${JSON.stringify(playing.id)})`)
      await tab(app, 'formulaire.html', 1500)
    },
    async close(app) { const state = await app.snapshot(); await app.ui(`window.lucium.toggleMute(${JSON.stringify(state.tabs.find((t) => t.url.includes('composants.html')).id)})`) }, covers: ['state:onglet-son-coupe'] })
  for (const [id, title, width] of [['barre-etroite', 'Barre latérale au plus étroit', 100], ['barre-large', 'Barre latérale au plus large', 900]]) {
    let before
    add(id, title, 'Glisser le bord de la barre', {
      async open(app) { before = (await app.snapshot()).settings.sidebarWidth; await app.set({ sidebarWidth: width }, 1200) },
      async close(app) { await app.set({ sidebarWidth: before }, 900) }, covers: ['state:redimensionner-la-barre'] })
  }
  return s
}

/** The same screens in another language of the interface; the application is launched in it. */
export function languageScenes(language, name) {
  const s = []
  {
    const add = (id, title, open, extra = {}) => s.push({ group: '15-langues', id: `${language}-${id}`, title: `${title} (${name})`, path: 'Réglages › Langue', covers: ['state:anglais-espagnol'],
      open, async close(app) { await systemEscape(); await reset(app) }, ...extra })
    add('fenetre', 'Fenêtre', async (app) => { await tab(app, 'formulaire.html') })
    add('commandes', 'Barre de commandes', async (app) => { await app.open({ panel: 'commandbar', mode: 'new', initial: '' }, 1500) })
    add('raccourcis', 'Aide des raccourcis', async (app) => { await app.open({ panel: 'shortcuts' }, 1500) })
    add('menu-onglet', 'Menu d’un onglet', async (app) => { const st = await app.snapshot(); await app.pointer({ x: 220, y: 320 }); await app.ui(`window.lucium.showMenu(${JSON.stringify({ kind: 'tab', id: st.tabs.find((t) => t.url.includes('formulaire')).id })})`); await sleep(1000) }, { target: 'screen' })
    add('reglages', 'Réglages', async (app) => { await app.open({ panel: 'settings', pane: 'appearance' }, 1800) }, { target: 'settings.html' })
  }
  return s
}

export function pageScenes() {
  const s = []
  const add = (id, title, path, scene) => s.push({ group: '02-pages', id, title, path, close: closeActive, ...scene })
  const visit = (id, title, url, wait = 2500) => add(id, title, url, { async open(app) { await go(app, url, wait) }, covers: [`state:${id}`] })
  visit('erreur-connexion-refusee', 'Erreur : connexion refusée', 'http://127.0.0.1:8799/')
  visit('erreur-dns', 'Erreur : nom introuvable', 'http://nom-inconnu.example/')
  visit('erreur-certificat', 'Erreur : certificat non reconnu', SITE_TLS + 'index.html')
  visit('erreur-404', 'Réponse 404 du serveur', SITE + 'introuvable.html')
  visit('erreur-404-vide', 'Réponse 404 sans contenu', SITE + 'vide-404')
  visit('erreur-500-vide', 'Réponse 500 sans contenu', SITE + 'vide-500')
  visit('erreur-reponse-vide', 'Erreur : réponse vide', SITE + 'ferme')
  visit('erreur-redirections', 'Erreur : trop de redirections', SITE + 'boucle', 4000)
  visit('erreur-adresse', 'Erreur : adresse non valide', 'http://[::]:1/')
  visit('visionneuse-pdf', 'Visionneuse PDF', SITE + 'demo.pdf', 3500)
  visit('page-json', 'Page JSON', SITE + 'donnees.json')
  visit('page-markdown', 'Fichier Markdown', SITE + 'notes.md')
  visit('page-video', 'Vidéo seule', SITE + 'demo.mp4')
  visit('page-image', 'Image seule', SITE + 'demo.png')
  add('erreur-details', 'Page d’erreur dépliée', 'Plus d’options, Détails', {
    async open(app) { await go(app, 'http://127.0.0.1:8799/', 2000); await app.main(async ({ webContents, BrowserWindow }) => { for (const c of webContents.getAllWebContents()) await c.executeJavaScript('if (document.querySelector("details")) { document.querySelectorAll("details").forEach((d) => d.open = true) } [...document.querySelectorAll("button")].filter((b) => /options|détails/i.test(b.textContent)).forEach((b) => b.click()); 1').catch((error) => console.warn('details:', error.message)) }); await sleep(900) },
    covers: ['state:erreur-details'] })
  add('page-plantee', 'Page plantée', 'Processus de la page arrêté', { async open(app) { await go(app, SITE + 'article.html?plante', 1500); await app.main(({ webContents }) => webContents.getAllWebContents().find((c) => c.getURL().includes('?plante')).forcefullyCrashRenderer()); await sleep(2000) }, covers: ['state:page-plantee'] })
  return s
}

export function promptScenes() {
  const s = []
  const add = (id, title, path, scene) => s.push({ group: '03-demandes-des-pages', id, title, path, ...scene })
  const click = (id, title, button, covers) => add(id, title, `Bouton « ${button} » d’une page`, {
    async open(app) {
      await go(app, SITE + 'demandes.html?' + id, 1500)
      await app.main(({ webContents }, { part, button }) => { webContents.getAllWebContents().find((c) => c.getURL().includes(part)).executeJavaScript(`document.getElementById(${JSON.stringify(button)}).click()`, true) }, { part: '?' + id, button })
      await sleep(1800)
    },
    target: 'screen', async close(app) { await systemEscape(); await reset(app); await closeActive(app) }, covers })
  click('alerte', 'alert() d’une page', 'alerte', ['panel:dialog'])
  click('confirmation', 'confirm() d’une page', 'confirmer', ['panel:dialog'])
  click('saisie', 'prompt() d’une page', 'saisir', ['panel:dialog'])
  click('position', 'Demande de position', 'position', ['panel:permission'])
  click('notifications', 'Demande de notifications', 'notifications', ['panel:permission'])
  click('camera', 'Demande de caméra', 'camera', ['panel:permission'])
  click('micro', 'Demande de micro', 'micro', ['panel:permission'])
  click('presse-papiers', 'Demande de lecture du presse-papiers', 'pressepapiers', ['panel:permission'])
  click('partage-ecran', 'Partage d’écran demandé par une page', 'partage', ['panel:share'])
  click('fichier', 'Choix d’un fichier par une page', 'fichier', ['panel:fileoffer'])
  add('authentification', 'Serveur qui demande un identifiant', 'Page protégée', { async open(app) { await go(app, SITE + 'auth', 2000) }, async close(app) { await reset(app); await closeActive(app) }, covers: ['panel:auth'] })
  add('quitter-la-page', '« Quitter ce site ? »', 'Fermer une page qui retient', {
    async open(app) { await go(app, SITE + 'retient.html', 1500); await app.input(SITE + 'retient.html', [{ type: 'mouseDown', button: 'left', clickCount: 1, x: 50, y: 50 }, { type: 'mouseUp', button: 'left', clickCount: 1, x: 50, y: 50 }]); await app.ui(`window.lucium.submitUrl(${JSON.stringify(SITE + 'index.html?ailleurs')}, 'current')`); await sleep(1800) },
    target: 'screen', async close(app) { await systemEscape(); await reset(app); await closeActive(app) }, covers: ['panel:leave'] })
  return s
}

export function commandScenes() {
  const bar = (id, title, mode, initial, covers = []) => ({ group: '04-barre-de-commandes', id, title, path: `Barre de commandes${initial ? ` : « ${initial} »` : ''}`, ...panel({ panel: 'commandbar', mode, initial }, { wait: 1500 }), covers: ['panel:commandbar', ...covers] })
  return [
    bar('vide', 'Barre de commandes vide', 'new', ''), bar('onglets', 'Rechercher un onglet', 'tabs', ''), bar('saisie', 'Suggestions', 'new', 'atelier'), bar('calcul', 'Calculatrice', 'new', '12*7+3'),
    bar('conversion', 'Conversion d’unités', 'new', '12 km en miles'), bar('reglages', 'Recherche d’un réglage', 'new', 'thème'), bar('commandes', 'Commandes', 'new', 'fermer'), bar('notes', 'Recherche de note', 'new', 'note'), bar('adresse', 'Adresse saisie', 'new', 'exemple.example'), bar('rien', 'Aucun résultat connu', 'new', 'zzzqqq')
  ]
}

export function panelScenes() {
  const s = []
  const add = (id, title, path, request, extra = {}) => s.push({ group: '05-panneaux-et-feuilles', id, title, path, ...panel(request, extra), covers: [`panel:${id.split('~')[0]}`, 'surface:overlay'] })
  const simple = { site: 'Bouclier', certificate: 'Certificat', translate: 'Traduire la page', notes: 'Notes', history: 'Historique', archive: 'Archive', downloads: 'Téléchargements', cookies: 'Cookies par site', sessions: 'Sessions', spacecreate: 'Nouvel espace', spaces: 'Gérer les espaces', shortcuts: 'Aide des raccourcis', find: 'Rechercher dans la page', findreplace: 'Trouver et remplacer', json: 'Formateur JSON', bookmarks: 'Signets', tabgrid: 'Vue d’ensemble des onglets', sitedata: 'Effacer les données du site', windowname: 'Nommer la fenêtre', livefolder: 'Dossier en direct', readlater: 'Liste de lecture', filelibrary: 'Bibliothèque de fichiers', toolbarlayout: 'Disposition de la barre d’outils', passwords: 'Mots de passe', capture: 'Capturer', workviews: 'Vues de travail', workview: 'Créer une vue de travail', import: 'Importer', discover: 'Découvrir Lucium', problemreport: 'Signaler un problème', notices: 'Notifications récentes', welcome: 'Bienvenue', firstlaunch: 'Premier lancement' }
  for (const [name, title] of Object.entries(simple)) add(name, title, 'Menus, barre d’outils ou barre latérale', { panel: name }, { wait: 1500 })
  add('qr', 'Code QR', 'Page › Code QR de cette page', { panel: 'qr', text: SITE + 'formulaire.html' })
  add('boost', 'Retoucher ce site', 'Outils › Retoucher ce site', { panel: 'boost', host: '127.0.0.1' })
  add('site~depliee', 'Bouclier, sections dépliées', 'Bouclier › sections', { panel: 'site' })
  const withState = (make) => async (app) => make(await app.snapshot())
  add('space', 'Personnaliser l’espace', 'Espaces › Personnaliser', withState((st) => ({ panel: 'space', spaceId: st.activeSpaceId })))
  add('theme', 'Thème de l’espace', 'Espaces › Modifier le thème', withState((st) => ({ panel: 'theme', spaceId: st.activeSpaceId })))
  add('favorite', 'Favori : nom et icône', 'Menu d’un favori', withState((st) => ({ panel: 'favorite', favoriteId: st.favorites[0].id, anchor: ANCHOR })))
  add('tab', 'Renommer un onglet', 'Menu d’un onglet', withState((st) => ({ panel: 'tab', tabId: st.tabs[1].id, anchor: ANCHOR })))
  add('foldericon', 'Icône d’un dossier', 'Menu d’un dossier', withState((st) => ({ panel: 'foldericon', folderId: st.folders[0].id })))
  add('autoreload', 'Actualisation automatique', 'Affichage › Actualiser automatiquement', withState((st) => ({ panel: 'autoreload', tabId: st.tabs.find((t) => t.url.includes('formulaire')).id, anchor: ANCHOR })))
  add('tidy', 'Ranger les onglets', 'Menu « Aujourd’hui » › Ranger', withState((st) => ({ panel: 'tidy', spaceId: st.activeSpaceId })))
  add('shortcut', 'Raccourci de page', 'Page', { panel: 'shortcut', url: SITE + 'index.html', title: 'Atelier Lumière' })
  add('plus', 'Menu « + » de la barre', 'Bouton + en bas', { panel: 'plus', anchor: { x: 200, y: 820, width: 28, height: 28 } })
  add('spacemenu', 'Menu d’un espace', 'Point d’espace', withState((st) => ({ panel: 'spacemenu', spaceId: st.activeSpaceId, anchor: { x: 100, y: 820, width: 28, height: 28 } })))
  add('spacelist', 'Liste des espaces', 'Rangée du bas', { panel: 'spacelist', anchor: { x: 100, y: 820, width: 28, height: 28 } })
  add('mediaplayer', 'Lecteur média', 'Barre latérale', async (app) => {
    await tab(app, 'composants.html', 1200)
    await app.main(({ webContents }, url) => webContents.getAllWebContents().find((c) => c.getURL().startsWith(url)).executeJavaScript('(async () => { const v = document.querySelector("video"); v.loop = true; v.muted = false; v.volume = 0.01; await v.play() })()', true), SITE + 'composants.html')
    await sleep(1500)
    await tab(app, 'formulaire.html', 1500)
    return { panel: 'mediaplayer', anchor: { x: 20, y: 760, width: 240, height: 40 } }
  })
  add('proxy', 'Proxy d’extension', 'Repère du proxy', { panel: 'proxy', anchor: ANCHOR, profileId: 'default' })
  add('extmenu', 'Menu des extensions', 'Bouton Extensions', { panel: 'extmenu', anchor: { x: 1100, y: 40, width: 28, height: 28 } })
  add('extensions', 'Page des extensions', 'Bouton Extensions › Gérer', { panel: 'extensions' }, { wait: 2000 })
  add('splitratios', 'Proportions d’une vue scindée', 'Barre d’un volet', async (app) => {
    const first = await tab(app, 'formulaire.html')
    const second = (await app.snapshot()).tabs.find((t) => t.url.includes('composants.html'))
    if (!(await app.snapshot()).splits.length) await app.dispatch({ type: 'split/create', tabId: first.id, withTabId: second.id }, 1200)
    return { panel: 'splitratios', splitId: (await app.snapshot()).splits[0].id, anchor: ANCHOR }
  })
  add('translatepop', 'Bulle de traduction', 'Bouton Traduction', { panel: 'translatepop', anchor: { x: 1200, y: 40, width: 28, height: 28 } })
  // The sheet that annotates a capture: a region is dragged in the capture layer, then « Annoter ».
  s.push({ group: '05-panneaux-et-feuilles', id: 'annotate', title: 'Annoter une capture', path: 'Capturer › une zone › Annoter', covers: ['panel:annotate', 'surface:overlay'],
    async open(app) {
      await app.open({ panel: 'capture' }, 1500)
      await app.input('/overlay.html', [{ type: 'mouseMove', x: 300, y: 200 }, { type: 'mouseDown', button: 'left', clickCount: 1, x: 300, y: 200 }, { type: 'mouseMove', button: 'left', x: 700, y: 500, modifiers: ['leftButtonDown'] }, { type: 'mouseUp', button: 'left', clickCount: 1, x: 700, y: 500 }])
      await sleep(900)
      await app.page('overlay.html', `(() => { const e = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || b.textContent).trim().startsWith('Annoter')); if (!e) throw new Error('no button'); e.click() })()`)
      await sleep(2000)
    } })
  return s
}

export function forcedScenes() {
  const s = []
  const add = (id, title, request) => s.push({ group: '06-feuilles-declenchees', id, title, path: 'Ouverte par Lucium lui-même (données fictives)', ...forced(request), covers: [`panel:${id.split('~')[0]}`] })
  const review = (mode) => ({ panel: 'extreview', request: { id: 'r', mode, extensionId: 'a'.repeat(32), profile: 'Profil par défaut', review: { name: 'Surligneur', version: '2.1.0', description: 'Extension fictive de démonstration.', permissions: [{ id: 'tabs', label: 'Lire la liste des onglets ouverts', level: 'high' }, { id: 'storage', label: 'Enregistrer des données', level: 'low' }], sites: { scope: 'all', line: 'Tous les sites', patterns: ['<all_urls>'] }, optionalCount: 2, broad: true, warning: 'Peut lire et modifier vos données sur tous les sites web.' } } })
  add('extreview~installation', 'Installer une extension', review('install'))
  add('extreview~mise-a-jour', 'Mise à jour d’une extension', review('update'))
  add('extreview~facultatives', 'Autorisations facultatives', review('optional'))
  add('newerdata', 'Données d’une version plus récente', { panel: 'newerdata', writer: '1.2.0', running: '1.1.28' })
  add('updateoffer', 'Mise à jour disponible', { panel: 'updateoffer', version: '1.1.29', current: '1.1.28', size: '118 Mo', points: ['Premier point de démonstration.', 'Deuxième point de démonstration.'] })
  add('passphrase', 'Mot de passe d’un fichier', { panel: 'passphrase', request: { id: 'p', title: 'Restaurer les données', message: 'Ce fichier est chiffré.' } })
  add('passphrase~erreur', 'Mot de passe refusé', { panel: 'passphrase', request: { id: 'p', title: 'Restaurer les données', message: 'Ce fichier est chiffré.', problem: 'Ce mot de passe n’ouvre pas le fichier.' } })
  add('passphrase~scelle', 'Exporter un espace (chiffré ou non)', { panel: 'passphrase', request: { id: 'p', title: 'Exporter cet espace', message: 'Choisissez la forme du fichier.', seal: true, minimum: 10 } })
  add('arcguide', '« Vous venez d’Arc ? » après un import', { panel: 'arcguide', imported: { spaces: 3, tabs: 24, folders: 5, favorites: 8, splits: 1 } })
  add('whatsnew', 'Nouveautés', { panel: 'whatsnew', sheet: { version: '1.1.28', date: '2026-12-24', intro: 'Contenu de démonstration.', fromUpdate: true, sections: [{ kind: 'added', name: '', points: [{ title: 'Premier point', text: 'Texte de démonstration.' }, { title: 'Deuxième point', text: 'Texte de démonstration.' }] }] } })
  add('restore', 'Reprendre après un arrêt anormal', { panel: 'restore' })
  add('deadtabs', 'Onglets morts', async (app) => { const st = await app.snapshot(); return { panel: 'deadtabs', entries: st.tabs.slice(0, 7).map((t, i) => ({ id: t.id, reason: ['not-found', 'refused', 'reset', 'timed-out', 'unreachable', 'missing', 'removed'][i % 7] })) } })
  const ask = (name, tone, title, lines, buttons, check) => add(`ask~${name}`, title, { panel: 'ask', request: { id: 'q', name, tone, icon: tone === 'destroy' ? 'trash' : 'power', title, lines, bullets: lines.length > 1, buttons, cancelId: 0, defaultId: 1, ...(check ? { check } : {}) } })
  ask('quit', 'question', 'Quitter Lucium ?', ['Vos onglets reviendront au prochain lancement.'], ['Annuler', 'Quitter'], 'Ne plus demander')
  ask('clear-all', 'destroy', 'Tout effacer ?', ['Historique', 'Cookies', 'Cache'], ['Annuler', 'Tout effacer'])
  ask('clear-cache', 'destroy', 'Vider le cache ?', ['Les pages seront rechargées depuis le réseau.'], ['Annuler', 'Vider'])
  add('permission~conteneur', 'Autorisation dans un conteneur', { panel: 'permission', request: { id: 'a', origin: 'https://atelier.example', permission: 'geolocation', container: 'Travail' } })
  add('permission~privee', 'Autorisation en navigation privée', { panel: 'permission', request: { id: 'a', origin: 'https://atelier.example', permission: 'notifications', ephemeral: true } })
  add('auth~proxy', 'Identifiant demandé par un proxy', { panel: 'auth', request: { id: 'a', host: 'proxy.example:8080', realm: 'Proxy de démonstration', scheme: 'basic', isProxy: true, secure: false } })
  add('dialog~suppression', 'Boîte de page avec « ne plus afficher »', { panel: 'dialog', request: { id: 'd', kind: 'alert', host: 'atelier.example', message: 'Message de démonstration.', defaultValue: '', offerSuppress: true } })
  add('share', 'Choisir quoi partager', { panel: 'share', request: { id: 's', site: 'reunion.example', choices: [{ id: 'screen:1:0', kind: 'screen', label: 'Écran 1' }, { id: 'window:2:0', kind: 'window', label: 'Atelier Lumière', detail: 'Lucium', own: true }], initialId: null, lastId: null, audioOffered: true } })
  add('translateselection', 'Traduction d’une sélection', { panel: 'translateselection', anchor: { x: 600, y: 300, width: 1, height: 1 }, text: 'Texte traduit de démonstration.', from: 'en', to: 'fr' })
  add('translateselection~erreur', 'Traduction impossible', { panel: 'translateselection', anchor: { x: 600, y: 300, width: 1, height: 1 }, error: 'La traduction n’a pas abouti.' })
  add('peek', 'Coup d’œil sur un lien', { panel: 'peek', rect: { x: 280, y: 60, width: 900, height: 700 } })
  // The veil draws nothing until a tab is dragged over it: the drag is made in its page.
  s.push({ group: '06-feuilles-declenchees', id: 'splitdrop', title: 'Glisser un onglet pour scinder', path: 'Glisser un onglet sur la page', covers: ['panel:splitdrop'], kind: 'forcé',
    async open(app) {
      const st = await app.snapshot()
      await app.force({ panel: 'splitdrop', tabId: st.tabs[1].id, size: { width: 1000, height: 700 }, snapshot: null, sidebarRight: false })
      await app.page('overlay.html', `(() => { const data = new DataTransfer(); data.setData('application/x-lucium-tab', 'demo'); const x = innerWidth * 0.85, y = innerHeight / 2; const at = document.elementFromPoint(x, y); for (const type of ['dragenter', 'dragover', 'dragover']) at.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: data })) })()`)
      await sleep(900)
    } })
  add('tabcycle', 'Ctrl-Tab', async (app) => { const st = await app.snapshot(); return { panel: 'tabcycle', index: 1, cards: st.tabs.slice(0, 5).map((t) => ({ id: t.id, members: [{ id: t.id, title: t.title, host: '127.0.0.1', thumb: null }] })) } })
  return s
}

/** Every page and subpage of the Settings, from top to bottom; `open` returns how many pictures the page needs. */
export function settingsScenes(pages, subpages, variant, anchorsOf) {
  const places = [...pages.map((pane) => ({ pane })), ...subpages.map((anchor) => ({ pane: anchorsOf(anchor), anchor }))]
  return places.map(({ pane, anchor }) => ({
    group: '07-reglages', id: `${anchor ?? pane}${variant}`, title: `Réglages : ${anchor ? `${pane} › ${anchor}` : pane}${variant ? ' (toutes les fonctions activées)' : ''}`, path: 'Réglages', target: 'settings.html', scroll: true,
    async open(app) {
      await app.open({ panel: 'settings', pane, ...(anchor ? { anchor } : {}) }, 1600)
      await app.page('settings.html', `[...document.querySelectorAll('button[aria-expanded=false], summary')].filter((e) => /Plus de réglages/.test(e.textContent)).forEach((e) => e.click())`)
      await sleep(500)
    },
    covers: [anchor ? `settings:${pane}/${anchor}` : `settings:${pane}`, `settings:*/${anchor ?? ''}`, 'surface:settings', 'panel:settings']
  }))
}

export const FEATURES_ON = { notes: true, tabGrid: true, bookmarkManager: true, jsonFormatter: true, qrCode: true, translateLocal: true, readAloud: true, mouseGestures: true, vimKeys: true, tabContainers: true, userScripts: true, focusMode: true, pageWatch: true, passwordManager: true, findRegex: true, downloadPause: true, openWithMemory: true }

const SIDEBAR_PARTS = ['today', 'newtab', 'archive', 'history', 'library', 'downloads', 'newspace']

/** The menus of the sidebar and of the toolbar: the whole screen, so that a menu of the system is in the picture too. */
export function contextMenuScenes() {
  const s = []
  const add = (id, title, target, kind) => s.push({
    group: '08-menus-contextuels', id, title, path: 'Clic droit', target: 'screen', submenus: true, covers: [`menu:${kind}`, 'surface:drawn-menu'],
    async open(app) {
      const value = await target(await app.snapshot())
      await app.pointer({ x: 220, y: 320 })
      await app.ui(`window.lucium.showMenu(${JSON.stringify(value)})`); await sleep(1000)
    },
    async close(app) { await app.pointer(null); await systemEscape(); await reset(app) }
  })
  const of = (st, part) => st.tabs.find((t) => t.url.includes(part))
  add('onglet', 'Menu d’un onglet', (st) => ({ kind: 'tab', id: of(st, 'formulaire').id }), 'tab')
  add('onglet-epingle', 'Menu d’un onglet épinglé', (st) => ({ kind: 'tab', id: of(st, 'index.html').id }), 'tab')
  add('plusieurs-onglets', 'Menu de plusieurs onglets', (st) => ({ kind: 'tab', id: of(st, 'formulaire').id, selection: [of(st, 'formulaire').id, of(st, 'composants').id] }), 'tab')
  add('espace', 'Menu d’un espace', (st) => ({ kind: 'space', id: st.activeSpaceId }), 'space')
  add('barre', 'Menu du fond de la barre latérale', (st) => ({ kind: 'space', id: st.activeSpaceId, sidebar: true }), 'space')
  add('dossier', 'Menu d’un dossier', (st) => ({ kind: 'folder', id: st.folders[0].id }), 'folder')
  add('favori', 'Menu d’un favori', (st) => ({ kind: 'favorite', id: st.favorites[0].id }), 'favorite')
  add('telechargement', 'Menu d’un téléchargement', (st) => ({ kind: 'download', id: st.downloads?.[0]?.id ?? 'none' }), 'download')
  add('vue-de-travail', 'Menu d’une vue de travail', (st) => ({ kind: 'workview', id: st.workViews?.[0]?.id ?? 'none' }), 'workview')
  add('volet', 'Menu d’un volet scindé', (st) => ({ kind: 'split', id: of(st, 'formulaire').id }), 'split')
  add('precedent', 'Historique du bouton Précédent', () => ({ kind: 'nav', id: 'back' }), 'nav')
  add('plus-d-actions', 'Menu « ⋯ » de la barre d’outils', () => ({ kind: 'toolbar', id: 'more', anchor: { x: 1340, y: 30, width: 28, height: 28 } }), 'toolbar/more')
  add('capturer', 'Menu « Capturer »', () => ({ kind: 'toolbar', id: 'capture' }), 'toolbar/capture')
  // Windows draws no menu bar in the window: the button ☰ of the sidebar or of the toolbar opens the same menu.
  if (OS === 'windows') s.push({ group: '08-menus-contextuels', id: 'bouton-menu', title: 'Menu du bouton ☰', path: 'Bouton ☰', target: 'screen', covers: ['state:bouton-menu'], async open(app) { await app.ui(`document.querySelector('.app-menu-button').click()`); await sleep(1200) }, async close(app) { await systemEscape(); await reset(app) } })
  for (const part of SIDEBAR_PARTS) add(`partie-${part}`, `Menu de la partie « ${part} »`, () => ({ kind: 'part', id: part }), `part/${part}`)
  return s
}

/** The menu of a page, by what is under the pointer. */
export function pageMenuScenes() {
  const cases = [['fond', 'body', 'Menu de la page'], ['lien', '#lien', 'Menu d’un lien'], ['image', '#image', 'Menu d’une image'], ['image-liee', '#image-liee', 'Menu d’une image qui est un lien'], ['video', '#video', 'Menu d’une vidéo'], ['audio', '#audio', 'Menu d’un son'], ['champ', '#champ', 'Menu d’un champ de saisie'], ['mot-de-passe', '#secret', 'Menu d’un champ de mot de passe'], ['selection', '#texte', 'Menu d’un texte sélectionné'], ['faute', '#faute', 'Menu d’un mot mal orthographié'], ['cadre', '#cadre', 'Menu dans un cadre']]
  return cases.map(([id, selector, title]) => ({
    group: '09-menus-de-page', id, title, path: 'Clic droit dans une page', target: 'screen', submenus: true, covers: [`menu:page/${id}`],
    async open(app) {
      await go(app, SITE + 'menus.html', 1500)
      const url = SITE + 'menus.html'
      const at = await app.main(({ webContents }, { url, selector, id }) => webContents.getAllWebContents().find((c) => c.getURL().startsWith(url)).executeJavaScript(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: 'center' }); if (${JSON.stringify(id)} === 'selection') getSelection().selectAllChildren(e); const r = e.getBoundingClientRect(); return { x: Math.round(r.x + Math.min(r.width / 2, 40)), y: Math.round(r.y + Math.min(r.height / 2, 20)) } })()`, true), { url, selector, id })
      await app.input(url, [{ type: 'mouseDown', button: 'right', clickCount: 1, ...at }, { type: 'mouseUp', button: 'right', clickCount: 1, ...at }])
      await sleep(1300)
    },
    async close(app) { await systemEscape(); await reset(app); await closeActive(app) }
  }))
}

/** The menus of the menu bar, each popped up as the system draws them, then each of their submenus. */
export async function menuBarScenes(app) {
  const paths = await app.main(({ Menu }) => {
    const out = []
    const walk = (items, path) => items.forEach((item, index) => { if (item.submenu && item.visible !== false) { const next = { indices: [...(path?.indices ?? []), index], labels: [...(path?.labels ?? []), item.label] }; out.push(next); walk(item.submenu.items, next) } })
    walk(Menu.getApplicationMenu().items)
    return out
  })
  return paths.map(({ indices, labels }) => ({
    group: '10-barre-des-menus', id: labels.join('-').replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase(), title: `Menu ${labels.join(' › ')}`, path: 'Barre des menus', target: 'screen', covers: [`menu:app/${labels.join(' › ')}`], kind: 'système',
    async open(app) {
      await app.main(({ Menu, BrowserWindow }, indices) => {
        let menu = Menu.getApplicationMenu()
        for (const index of indices) menu = menu.items[index].submenu
        const window = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('/index.html'))
        setTimeout(() => menu.popup({ window, x: 300, y: 40 }), 50)
      }, indices)
      await sleep(1300)
    },
    async close() { await systemEscape(); await sleep(500) }
  }))
}

/** Items the sweep never clicks, with why. */
const NEVER = [[/quitter/i, 'fermerait l’application'], [/fermer la fenêtre|^réduire|^zoom$|^masquer (lucium|les autres)|tout afficher|ramener au premier plan/i, 'commande du gestionnaire de fenêtres du système'], [/navigateur par défaut/i, 'changerait le navigateur de la machine'], [/redémarrer/i, 'relancerait l’application'], [/plein écran/i, 'capturé à part'], [/documentation|web store|politique de confidentialité|dans un autre navigateur|afficher les données/i, 'ouvre une autre application ou le réseau'], [/^(annuler|rétablir|couper|copier|coller|supprimer|tout sélectionner)/i, 'édition sans écran']]

/** Every item of the menu bar, clicked: what it opens is in the picture, sheets and boxes of the system included. */
export async function menuActionScenes(app) {
  const items = await app.main(({ Menu }) => {
    const out = []
    const walk = (list, path) => list.forEach((item) => {
      if (item.type === 'separator' || item.visible === false) return
      if (item.submenu) walk(item.submenu.items, [...path, item.label])
      else out.push({ path: [...path, item.label], role: item.role ?? '', enabled: item.enabled })
    })
    walk(Menu.getApplicationMenu().items, [])
    return out
  })
  const skipped = []
  const scenes = []
  const before = (await app.snapshot()).settings
  const spaces = (await app.snapshot()).spaces.length
  /** An action that changes the profile must not change the pictures of the next one: settings are put back, a missing tab reopened. */
  const restore = async (app) => {
    const state = await app.snapshot()
    const patch = Object.fromEntries(Object.entries(before).filter(([key, value]) => JSON.stringify(state.settings[key]) !== JSON.stringify(value)))
    if (Object.keys(patch).length > 0) await app.set(patch, 700)
    if (state.spaces.length !== spaces) throw new Error('the spaces changed: a new profile is needed')
    if (!(await app.snapshot()).tabs.some((t) => t.url.includes('formulaire.html'))) await go(app, SITE + 'formulaire.html', 1200)
  }
  for (const { path, role, enabled } of items) {
    const name = path.join(' › ')
    const never = NEVER.find(([pattern]) => pattern.test(path.at(-1)))
    const why = never ? never[1] : !enabled ? 'élément grisé dans cet état' : /^(services|startspeaking|stopspeaking|quit|close|minimize)$/i.test(role) ? 'commande du système' : ''
    if (why) { skipped.push({ id: `action:${name}`, why }); continue }
    scenes.push({
      group: '11-actions-des-menus', id: path.join('-').replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase(), title: name, path: `Barre des menus › ${name}`, target: 'screen', covers: [`action:${name}`], escape: true,
      async open(app) { await tab(app, 'formulaire.html', 500); await app.menu(path, 1500) },
      async close(app) { await systemEscape(); await reset(app); await restore(app) },
      restartOnFailedClose: true
    })
  }
  return { scenes, skipped }
}

/** The pointer rests on a control: the real event, then the one React reads, in case the first did not land. */
async function hover(app, at) {
  await app.pointer(at)
  await app.input('/index.html', [{ type: 'mouseMove', x: at.x - 1, y: at.y }, { type: 'mouseMove', x: at.x, y: at.y }])
  await app.ui(`document.elementFromPoint(${at.x}, ${at.y})?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body, clientX: ${at.x}, clientY: ${at.y} }))`)
}

async function leave(app, at) {
  await app.pointer(null)
  await app.ui(`document.elementFromPoint(${at.x}, ${at.y})?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }))`)
}

/** The words of the capsule on screen, in its window of its own; '' when there is none. */
const bubbleText = (app) => app.main(async ({ BrowserWindow }) => {
  const window = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed() && w.isVisible() && w.webContents.getURL().startsWith('data:'))
  return window ? window.webContents.executeJavaScript('document.body.innerText.trim()') : ''
})

/** :hover held by the developer protocol: a bubble drawn by the style sheet shows on nothing else. */
const holdHover = (app, selector, on) => app.main(async ({ BrowserWindow }, { selector, on }) => {
  const contents = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('/index.html')).webContents
  if (!contents.debugger.isAttached()) contents.debugger.attach('1.3')
  const send = (method, params) => contents.debugger.sendCommand(method, params)
  await send('DOM.enable')
  await send('CSS.enable')
  const { root } = await send('DOM.getDocument')
  const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector })
  if (!nodeId) throw new Error('no control ' + selector)
  await send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: on ? ['hover'] : [] })
}, { selector, on })

/** The controls of the main window that answer a pointer, numbered so that each can be found again. */
const CONTROLS = `[...document.querySelectorAll('button, [role=button], a[href], input, [data-tip]')].map((e, index) => { e.dataset.export = index; const r = e.getBoundingClientRect(); return { index, tip: e.getAttribute('data-tip') ?? '', x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), w: r.width, h: r.height } }).filter((t) => t.w > 0 && t.h > 0)`

/** Hovers each control of the main window and keeps those that answer with a tooltip: drawn by the style sheet, or by Lucium in a window. */
export async function tooltipScenes(app) {
  await reset(app)
  await tab(app, 'formulaire.html')
  const controls = await app.ui(CONTROLS)
  const seen = new Set()
  const scenes = []
  const add = (tip, open, close) => {
    if (seen.has(tip)) return
    seen.add(tip)
    scenes.push({ group: '12-infobulles', id: `infobulle-${String(scenes.length + 1).padStart(2, '0')}`, title: `Infobulle « ${tip.split('\n')[0]} »`, path: 'Survol', tip, covers: [`tooltip:${tip}`], target: 'screen', open, close })
  }
  for (const control of controls.filter((c) => c.tip)) {
    const selector = `[data-export="${control.index}"]`
    add(control.tip, async (app) => {
      await app.ui(CONTROLS)
      await holdHover(app, selector, true)
      await sleep(900)
      const opacity = await app.ui(`getComputedStyle(document.querySelector('${selector}'), '::after').opacity`)
      if (Number(opacity) < 0.9) throw new Error('the bubble did not show')
    }, async (app) => { await holdHover(app, selector, false); await reset(app) })
  }
  for (const control of controls.filter((c) => !c.tip)) {
    await hover(app, control)
    await sleep(800)
    const text = await bubbleText(app)
    await leave(app, control)
    await sleep(200)
    if (!text) continue
    add(text, async (app) => { await hover(app, control); await sleep(1300); if (!(await bubbleText(app))) throw new Error('the bubble did not show') }, async (app) => { await leave(app, control); await reset(app) })
  }
  const shows = async (app) => (await bubbleText(app)) !== '' || app.main(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.contentView.children.some((view) => view.webContents?.getURL().includes('tab-card') && view.getVisible() && view.getBounds().width > 1)))
  const hovers = [['survol-onglet', '.tab-main', 'Carte au survol d’un onglet'], ['survol-favori', '.favorite', 'Survol d’un favori'], ['survol-dossier', '.folder-title', 'Aperçu d’un dossier fermé']]
  for (const [id, selector, title] of hovers) {
    let at
    const folder = id === 'survol-dossier'
    const toggle = async (app) => { const state = await app.snapshot(); await app.dispatch({ type: 'folder/toggle', id: state.folders.find((f) => f.name === 'Inspirations').id }, 900) }
    // The name of a favourite is a bubble of the style sheet.
    if (id === 'survol-favori') {
      scenes.push({ group: '12-infobulles', id, title, path: 'Survol', covers: [`state:${id}`], target: 'screen',
        async open(app) {
          await holdHover(app, '.favorite', true)
          await sleep(900)
          if (Number(await app.ui(`getComputedStyle(document.querySelector('.favorite-name')).opacity`)) < 0.9) throw new Error('the name did not show')
        },
        async close(app) { await holdHover(app, '.favorite', false); await reset(app) } })
      continue
    }
    scenes.push({ group: '12-infobulles', id, title, path: 'Survol', covers: [`state:${id}`, 'surface:tab-card'], target: 'screen',
      async open(app) {
        if (folder) await toggle(app)
        at = await app.ui(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(selector)})].${folder ? 'at(0)' : 'at(-1)'}; const r = e.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
        await hover(app, at)
        await sleep(3200)
        if (!(await shows(app))) throw new Error('nothing shows on hover')
      },
      async close(app) { await leave(app, at); await reset(app); if (folder) await toggle(app); await sleep(600) } })
  }
  return scenes
}

export function annotationScenes() {
  const tools = [['Curseur'], ['Stylo'], ['Surligneur'], ['Formes'], ['Formes', 'Rectangle'], ['Formes', 'Ovale'], ['Formes', 'Losange'], ['Formes', 'Trait'], ['Formes', 'Flèche'], ['Gomme'], ['Laser'], ['Couleur']]
  const press = (app, name) => app.main(async ({ BrowserWindow }, name) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.webContents.getURL().includes('page-annotate-command.html')) continue
      if (await window.webContents.executeJavaScript(`(() => { const e = [...document.querySelectorAll('button,[role=radio],[role=menuitem]')].find((e) => (e.getAttribute('aria-label') || e.textContent).trim().startsWith(${JSON.stringify(name)})); if (!e) return false; e.click(); return true })()`, true)) return
    }
    throw new Error('no control ' + name)
  }, name)
  return tools.map((names) => [names.join(' '), names]).map(([tool, names]) => ({
    group: '13-annotation', id: tool.toLowerCase().replace(/ /g, '-'), title: `Annotation : ${tool}`, path: 'Page › Annoter cette page', target: 'screen', covers: ['surface:page-annotate-command', `state:annotation-${tool.toLowerCase()}`],
    async open(app) { await tab(app, 'article.html', 1000); await app.menu(['Page', 'Annoter cette page'], 2000); for (const name of names) { await press(app, name); await sleep(700) } await sleep(500) },
    async close(app) { await press(app, 'Terminé').catch((error) => console.warn('annotation:', error.message)); await sleep(700); await reset(app) }
  }))
}

export const DEMO_ZONES = [
  ['vault:unlocked', 'Coffre de mots de passe déverrouillé', 'main'],
  ['update:offered', 'Mise à jour proposée', 'main'],
  ['import:done', 'Import', 'main'],
  ['security:to-review', 'Vérification de sécurité', 'settings.html'],
  ['sync-conflict:settled', 'Conflit de synchronisation réglé', 'main']
]
