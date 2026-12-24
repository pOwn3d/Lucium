// The points of the list the walk of scenes.mjs cannot reach: states that need a device, a server or a second person (drawn by the real
// interface from made-up data), the boxes of the system (asked for again with the words of the code, boxes.mjs) and what only the system
// draws (drawn here, and marked so). Same contract as scenes.mjs; `kind` says how each picture was made.

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { boxSpecs } from './boxes.mjs'
import { OS, ROOT, sleep, systemEscape, within } from './lib.mjs'
import { reset, SITE } from './scenes.mjs'

const t = await (async () => {
  const { t, registerCatalogue } = await import('../../src/shared/i18n.ts')
  registerCatalogue('fr', (await import('../../src/shared/i18n-fr.ts')).fr)
  return t
})()

const FORCED = 'forcé'
const REPRODUCED = 'système (reproduite)'
const DRAWN = 'reproduction dessinée'

export const DEMO_HOST = 'hameconnage.example'

/** The throw-away folder every file chooser opens in, and the list of dangerous hosts of this run (the checkout of a runner is thrown away). */
export async function prepare() {
  const dir = OS === 'windows' ? 'C:\\Démonstration' : '/tmp/Démonstration'
  mkdirSync(join(dir, 'Archives'), { recursive: true })
  for (const name of ['rapport-demo.pdf', 'signets-demo.html', 'notes-demo.md', 'theme-demo.json', 'image-demo.png']) writeFileSync(join(dir, name), 'Démonstration\n')
  const { packHosts } = await import('../../src/shared/safe-set.ts')
  writeFileSync(join(ROOT, 'resources/safe-browsing/phishing.bin'), packHosts([DEMO_HOST]))

  const extension = join(dir, 'Surligneur')
  mkdirSync(extension, { recursive: true })
  writeFileSync(join(extension, 'manifest.json'), JSON.stringify({ manifest_version: 3, name: 'Surligneur (démonstration)', version: '2.1.0', description: 'Extension fictive de démonstration.', action: { default_title: 'Surligneur', default_popup: 'popup.html', default_icon: 'icone.png' }, icons: { 128: 'icone.png' }, permissions: ['storage', 'tabs'] }))
  writeFileSync(join(extension, 'popup.html'), '<!doctype html><meta charset="utf-8"><body style="width:260px;font:14px system-ui;padding:12px"><h3>Surligneur</h3><p>Extension de démonstration.</p><button>Surligner la page</button>')
  writeFileSync(join(extension, 'icone.png'), readFileSync(join(ROOT, 'scripts/designer-export/site/demo.png')))
  return { dir, extension }
}

// ---------- made-up facts handed to the real interface ----------

/**
 * Every snapshot the interface receives goes through `source`, a function (snapshot, data) => snapshot written as text: the real
 * components then draw a state no machine of a runner can be put in. `channel` answers of the main process are rewritten the same way.
 */
async function fake(app, source, data = null, channel = 'lucium:get-snapshot') {
  await app.main(async ({ app: electron, ipcMain, webContents }, { source, data, channel }) => {
    globalThis.fakes ??= new Map()
    // oxlint-disable-next-line no-eval -- the patch is a function of this file, carried to the main process as text
    const patch = (0, eval)(source)
    globalThis.fakes.set(channel, (value) => patch(structuredClone(value), data))
    const apply = (name, value) => (globalThis.fakes.has(name) ? globalThis.fakes.get(name)(value) : value)
    const wrapSend = (contents) => {
      if (contents.wrappedForExport) return
      contents.wrappedForExport = true
      const real = contents.send.bind(contents)
      contents.send = (name, ...args) => real(name, ...(name === 'lucium:snapshot' ? [apply('lucium:get-snapshot', args[0])] : args))
    }
    if (!globalThis.fakesWired) {
      globalThis.fakesWired = true
      electron.on('web-contents-created', (_event, contents) => wrapSend(contents))
    }
    webContents.getAllWebContents().forEach(wrapSend)
    globalThis.wrappedInvokes ??= new Set()
    if (!globalThis.wrappedInvokes.has(channel)) {
      const real = ipcMain._invokeHandlers.get(channel)
      if (!real) throw new Error('no handler for ' + channel)
      globalThis.wrappedInvokes.add(channel)
      ipcMain._invokeHandlers.set(channel, async (...args) => apply(channel, await real(...args)))
    }
  }, { source: String(source), data, channel })
  await push(app)
}

/** Each page of the interface is given the snapshot again, patched or not. */
async function push(app) {
  await app.main(async ({ webContents }) => {
    for (const contents of webContents.getAllWebContents()) {
      if (contents.isDestroyed() || /^(https?|data|devtools):/.test(contents.getURL())) continue
      await Promise.race([
        contents.executeJavaScript('window.lucium?.getSnapshot?.()').then((snapshot) => snapshot && contents.send('lucium:snapshot', snapshot)),
        new Promise((done) => setTimeout(done, 2000))
      ]).catch((error) => console.warn(`snapshot of ${contents.getURL()}: ${error.message}`))
    }
  })
  await sleep(900)
}

async function unfake(app) {
  await app.main(() => globalThis.fakes?.clear())
  await push(app)
}

/** The views of the sites lie over the interface: the main process hides them when it locks, so a made-up lock has to as well. */
const sitesShown = (app, shown) => app.main(({ BrowserWindow }, shown) => {
  for (const window of BrowserWindow.getAllWindows()) {
    for (const view of window.contentView.children) if (/^https?:/.test(view.webContents?.getURL() ?? '')) view.setVisible(shown)
  }
}, shown)

async function tab(app, part, wait = 1200) {
  let found = (await app.snapshot()).tabs.find((each) => each.url.includes(part))
  if (!found) {
    await app.ui(`window.lucium.submitUrl(${JSON.stringify(SITE + part)}, 'new')`)
    await sleep(1600)
    found = (await app.snapshot()).tabs.find((each) => each.url.includes(part))
  }
  if (!found) throw new Error('no tab ' + part)
  await app.dispatch({ type: 'tab/select', id: found.id }, wait)
  return found
}

const site = (app, part, js) => app.main(({ webContents }, { part, js }) => {
  const found = webContents.getAllWebContents().find((each) => /^https?:/.test(each.getURL()) && each.getURL().includes(part))
  if (!found) throw new Error('no site ' + part)
  return found.executeJavaScript(js, true)
}, { part, js })

const click = (app, page, selector, words) => app.page(page, `(() => { const e = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => (e.getAttribute('aria-label') || e.textContent).trim().includes(${JSON.stringify(words)})); if (!e) throw new Error('no control ' + ${JSON.stringify(words)}); e.click() })()`)

const cdp = (app, part, calls) => app.main(async ({ webContents }, { part, calls }) => {
  const contents = webContents.getAllWebContents().find((c) => c.getURL().split('#')[0].split('?')[0].endsWith(part))
  if (!contents) throw new Error('no page ' + part)
  if (!contents.debugger.isAttached()) contents.debugger.attach('1.3')
  for (const [method, params] of calls) await contents.debugger.sendCommand(method, params)
}, { part, calls })

/** Holds `:hover`, `:active` or `:focus` on the first element of each selector. */
const hold = (app, selectors, states) => app.main(async ({ BrowserWindow }, { selectors, states }) => {
  const contents = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('/index.html')).webContents
  if (!contents.debugger.isAttached()) contents.debugger.attach('1.3')
  const send = (method, params) => contents.debugger.sendCommand(method, params)
  await send('DOM.enable')
  await send('CSS.enable')
  const { root } = await send('DOM.getDocument')
  for (const selector of selectors) {
    const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector })
    if (!nodeId) throw new Error('no control ' + selector)
    await send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: states })
  }
}, { selectors, states })

// ---------- what only the system draws, drawn here ----------

const e = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const drawnPage = (title, body) => `<!doctype html><meta charset="utf-8"><title>${e(title)}</title><style>body{margin:0;background:#dfe2e6;font:15px system-ui,sans-serif;color:#1c1c1e;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center}.mark{position:fixed;top:12px;left:12px;background:#b00020;color:#fff;padding:4px 10px;border-radius:4px;font-weight:700}.box{background:#fff;border-radius:12px;box-shadow:0 10px 40px #0004;padding:22px 26px;width:340px;text-align:center}button{margin:6px;padding:6px 18px;border-radius:6px;border:1px solid #aaa;background:#f4f4f4;font:inherit}img{width:96px;height:96px;object-fit:contain}.grid{display:flex;flex-wrap:wrap;gap:22px;justify-content:center;max-width:900px}</style><div class="mark">Reproduction dessinée, pas une capture</div>${body}`

async function drawn(app, file, title, body) {
  const png = await app.main(async ({ BrowserWindow, nativeTheme }, html) => {
    const window = new BrowserWindow({ width: 1000, height: 700, show: true, title: 'Reproduction', webPreferences: { sandbox: true } })
    try {
      await window.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
      await new Promise((done) => setTimeout(done, 900))
      return (await window.webContents.capturePage()).toPNG().toString('base64')
    } finally {
      window.destroy()
    }
  }, drawnPage(title, body), 30_000)
  writeFileSync(file, Buffer.from(png, 'base64'))
}

const card = (title, text, buttons) => `<div class="box"><h3>${e(title)}</h3><p>${e(text)}</p>${buttons.map((b) => `<button>${e(b)}</button>`).join('')}</div>`

function drawnScenes() {
  const icons = readdirSync(join(ROOT, 'resources/app-icons'), { recursive: true }).filter((name) => /\.png$/i.test(name)).slice(0, 40)
  const source = (path) => `data:image/png;base64,${readFileSync(path).toString('base64')}`
  const all = [
    ['touch-id', OS === 'windows' ? 'Windows Hello' : 'Touch ID', 'touch-id-ou-windows-hello', card(OS === 'windows' ? 'Sécurité Windows' : OS === 'macos' ? '« Lucium » souhaite utiliser Touch ID' : 'Mot de passe de la session', t('lock-screen.deverrouiller'), ['Annuler', OS === 'windows' ? 'Code confidentiel' : 'Utiliser le mot de passe'])],
    ['notification', 'Notification du système', 'notification-systeme', `<div class="box" style="position:fixed;top:56px;right:20px;text-align:left"><b>Lucium</b><p>${e(t('capture.capture-enregistree'))}<br>${e('capture-demo.png')}<br>${e(t('capture.copiee-dans-le-presse-papiers'))}</p></div>`],
    ['installeur', OS === 'macos' ? 'Image disque d’installation' : OS === 'windows' ? 'Installeur Windows' : 'Installation sous Linux', 'installeur',
      OS === 'macos' ? `<div class="box" style="width:520px"><h3>Lucium 1.1.28</h3><div class="grid"><div><img src="${source(join(ROOT, 'resources/app-icons/clair.png'))}"><p>Lucium.app</p></div><div style="font-size:48px;align-self:center">→</div><div><div style="font-size:72px">📁</div><p>Applications</p></div></div></div>`
        : OS === 'windows' ? card('Installation de Lucium', 'Choisissez le dossier d’installation, puis « Installer ».', ['Précédent', 'Installer', 'Annuler'])
          : card('Lucium pour Linux', 'AppImage à rendre exécutable, ou paquet .deb à installer par le gestionnaire du système.', ['Fermer'])],
    ['icones', 'Icônes de l’application', 'icone-application', `<div class="grid">${icons.map((name) => `<figure><img src="${source(join(ROOT, 'resources/app-icons', name))}"><figcaption>${e(name)}</figcaption></figure>`).join('')}</div>`]
  ]
  return all.map(([id, title, state, body]) => ({ group: '17-reproductions', id, title, path: 'Dessiné par le système : reproduit', kind: DRAWN, covers: [`state:${state}`], open: async () => DRAWN, draw: (app, file) => drawn(app, file, title, body) }))
}

// ---------- the boxes of the system ----------

export function boxScenes(dir) {
  return boxSpecs(dir, process.platform).map((spec) => {
    const [file, line] = spec.site.split(':')
    return {
      group: '18-boites-systeme', id: `${file.replace(/^.*\//, '').replace(/\.ts$/, '')}-${line}`, title: spec.title, path: `Boîte du système (${spec.site})`, target: 'screen', kind: REPRODUCED, keepsBox: true, restartOnFailedClose: true, covers: [`box:${spec.site}`],
      async open(app) {
        await app.main(({ BrowserWindow, dialog }, { kind, options }) => {
          const window = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('/index.html'))
          globalThis.boxState = 'open'
          globalThis.boxAbort = new AbortController()
          const run = kind === 'message' ? () => dialog.showMessageBox(window, { ...options, signal: globalThis.boxAbort.signal }) : kind === 'open' ? () => dialog.showOpenDialog(window, options) : () => dialog.showSaveDialog(window, options)
          setTimeout(() => run().then(() => { globalThis.boxState = 'closed' }, (error) => { globalThis.boxState = 'failed: ' + error.message }), 0)
        }, spec)
        await sleep(spec.kind === 'message' ? 1100 : 1900)
        const state = await app.main(() => globalThis.boxState)
        if (state !== 'open') throw new Error(`the box is not on screen: ${state}`)
        return REPRODUCED
      },
      async close(app) {
        if (spec.kind === 'message') await app.main(() => globalThis.boxAbort.abort())
        else await systemEscape()
        await sleep(700)
        app.boxes.length = 0
        if ((await app.main(() => globalThis.boxState)) === 'open') throw new Error('the box did not leave')
      }
    }
  })
}

// ---------- states ----------

export function stateScenes(dir) {
  const s = []
  const add = (id, title, path, state, scene) => s.push({ group: '16-etats', id, title, path, covers: [`state:${state ?? id}`], ...scene })
  const restore = async (app) => { await unfake(app); await sitesShown(app, true); await reset(app) }

  const lock = (snapshot, data) => ({ ...snapshot, lock: { active: true, appLocked: false, lockedSpaces: [], guardedSpaces: [], touchId: true, retryInMs: 0, ...data } })
  for (const [id, title, data] of [['verrou-de-lucium', 'Lucium verrouillé', {}], ['verrou-attente', 'Lucium verrouillé, attente après des essais manqués', { retryInMs: 30_000 }]]) {
    add(id, title, 'Réglages › Protection › Verrouillage', 'verrou-de-lucium', { async open(app) { await tab(app, 'formulaire.html'); await fake(app, lock, { appLocked: true, ...data }); await sitesShown(app, false); await sleep(800); return FORCED }, close: restore })
  }
  add('espace-verrouille', 'Espace verrouillé', 'Espaces › Verrouiller', null, { async open(app) { await tab(app, 'formulaire.html'); const { activeSpaceId } = await app.snapshot(); await fake(app, lock, { lockedSpaces: [activeSpaceId], guardedSpaces: [activeSpaceId] }); await sitesShown(app, false); await sleep(800); return FORCED }, close: restore })

  const media = (snapshot, id) => ({ ...snapshot, runtime: { ...snapshot.runtime, media: [id], tabs: { ...snapshot.runtime.tabs, [id]: { ...snapshot.runtime.tabs[id], audible: true, media: true, video: true, playing: true, position: 42, positionAt: Date.now(), duration: 180 } } } })
  const player = async (app) => {
    const playing = await tab(app, 'composants.html')
    await tab(app, 'formulaire.html')
    await fake(app, media, playing.id)
  }
  add('lecteur-media', 'Lecteur média dans la barre latérale', 'Quitter un onglet qui joue', null, { async open(app) { await player(app); return FORCED }, close: restore })
  s.push({ group: '16-etats', id: 'lecteur-media-panneau', title: 'Lecteur média, panneau du bouton', path: 'Barre latérale › Lecteur', covers: ['panel:mediaplayer'], async open(app) { await player(app); await app.force({ panel: 'mediaplayer', anchor: { x: 20, y: 760, width: 26, height: 26 } }); await push(app); return FORCED }, close: restore })

  const proxy = (snapshot, profile) => ({ ...snapshot, state: { ...snapshot.state, settings: { ...snapshot.state.settings, profiles: { ...snapshot.state.settings.profiles, [profile]: { ...snapshot.state.settings.profiles[profile], proxyPilot: { id: 'a'.repeat(32), name: 'VPN de démonstration', server: 'https://proxy.example:8080' } } } } } })
  for (const [id, title, panel] of [['proxy-repere', 'Repère d’un proxy d’extension', false], ['proxy-panneau', 'Proxy d’extension, panneau', true]]) {
    s.push({ group: '16-etats', id, title, path: 'Une extension pilote le proxy du profil', covers: panel ? ['panel:proxy'] : [], async open(app) {
      await tab(app, 'formulaire.html')
      const state = await app.snapshot()
      const profile = state.spaces.find((space) => space.id === state.activeSpaceId).profileId
      await fake(app, proxy, profile)
      if (panel) { await app.force({ panel: 'proxy', anchor: { x: 120, y: 700, width: 28, height: 28 }, profileId: profile }); await push(app) }
      return FORCED
    }, close: restore })
  }

  add('hors-ligne', 'Hors ligne', 'Ouvrir une page sans réseau', null, {
    async open(app) {
      await tab(app, 'formulaire.html')
      await app.main(async ({ webContents }, url) => {
        const page = webContents.getAllWebContents().find((c) => c.getURL().includes('formulaire.html'))
        if (!page.debugger.isAttached()) page.debugger.attach('1.3')
        await page.debugger.sendCommand('Network.enable')
        await page.debugger.sendCommand('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
      })
      await app.ui(`window.lucium.submitUrl(${JSON.stringify(SITE + 'article.html?hors-ligne')}, 'current')`)
      await sleep(3000)
      return 'réel'
    },
    async close(app) {
      await app.main(async ({ webContents }) => {
        for (const c of webContents.getAllWebContents()) if (c.debugger.isAttached() && /^(https?|chrome-error|lucium)/.test(c.getURL())) await c.debugger.sendCommand('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
      })
      const state = await app.snapshot()
      await app.dispatch({ type: 'tab/close', id: state.activeTabBySpace[state.activeSpaceId] }, 500)
    }
  })
  add('navigation-bloquee-securite', 'Page dangereuse bloquée', 'Ouvrir une adresse d’une liste de blocage (liste de démonstration)', null, {
    async open(app) { await app.set({ safeBrowsing: true }, 900); await app.ui(`window.lucium.submitUrl('http://${DEMO_HOST}/', 'new')`); await sleep(3000); return 'réel' },
    async close(app) { const state = await app.snapshot(); await app.dispatch({ type: 'tab/close', id: state.activeTabBySpace[state.activeSpaceId] }, 500); await app.set({ safeBrowsing: false }, 400) }
  })

  const call = async (app) => {
    await tab(app, 'appel.html', 1500)
    await click(app, 'overlay.html', 'button', t('permissions.autoriser')).catch((error) => console.warn('call:', error.message))
    await sleep(2500)
    if (!(await site(app, 'appel.html', 'Boolean(document.querySelector("video").srcObject)'))) throw new Error('the camera of the demonstration did not start')
  }
  add('appel-video', 'Appel vidéo (caméra et micro fictifs)', 'Page d’appel', null, { async open(app) { await call(app); return 'réel' } })
  add('appel-video-ailleurs', 'Appel en cours, un autre onglet au premier plan', 'Quitter l’onglet de l’appel', 'appel-video', { target: 'screen', async open(app) { await call(app); await tab(app, 'formulaire.html', 2500); return 'réel' }, async close(app) { const found = (await app.snapshot()).tabs.find((each) => each.url.includes('appel.html')); if (found) await app.dispatch({ type: 'tab/close', id: found.id }, 700); await reset(app) } })

  const shareMenu = (app) => app.main(({ Menu, BrowserWindow }, label) => {
    const find = (items) => { for (const item of items) { if (item.label === label) return item; const found = item.submenu && find(item.submenu.items); if (found) return found } return null }
    const item = find(Menu.getApplicationMenu().items)
    if (!item || !item.enabled) throw new Error('no usable menu entry ' + label)
    const window = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('/index.html'))
    setTimeout(() => item.click({}, window, window.webContents), 0)
  }, t('menu.partager-une-fenetre-annotee'))
  const windowsNamed = async (app, name) => (await app.windows()).some((w) => w.url.includes(name))
  s.push({ group: '16-etats', id: 'partage-annote-commandes', title: 'Partage d’une fenêtre annotée : palette', path: 'Partager une fenêtre annotée…', target: 'screen', covers: ['surface:window-share-command'], async open(app) { await shareMenu(app); await sleep(3000); if (!(await windowsNamed(app, 'window-share-command'))) throw new Error('no command window'); return 'réel' } })
  s.push({ group: '16-etats', id: 'partage-annote-vue', title: 'Partage d’une fenêtre annotée : la fenêtre partagée', path: 'Palette › choisir une fenêtre', target: 'screen', covers: ['surface:window-share-view', 'state:partage-fenetre-annotee'], async open(app) {
    await shareMenu(app)
    await sleep(3000)
    await app.page('window-share-command.html', `(() => { const e = document.getElementById('window-share-toggle'); if (e.disabled) throw new Error('no window to share'); e.click() })()`)
    await sleep(4500)
    if (!(await windowsNamed(app, 'window-share-view'))) throw new Error('no view window')
    return 'réel'
  } })

  add('glisser-deposer', 'Glisser un onglet dans la barre latérale', 'Glisser-déposer', null, {
    async open(app) {
      await tab(app, 'formulaire.html')
      await app.ui(`(() => { const rows = [...document.querySelectorAll('.tab-main')]; if (rows.length < 3) throw new Error('not enough tabs'); const data = new DataTransfer(); const from = rows.at(-1); const to = rows.at(-3); const at = (e) => { const r = e.getBoundingClientRect(); return { clientX: r.x + r.width / 2, clientY: r.y + 4 } }; const fire = (e, type) => e.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data, ...at(e) })); fire(from, 'dragstart'); fire(to, 'dragenter'); const over = setInterval(() => fire(to, 'dragover'), 100); window.__drag = () => { clearInterval(over); fire(from, 'dragend') } })()`)
      await sleep(900)
      return FORCED
    },
    async close(app) { await app.ui('window.__drag?.()'); await reset(app) }
  })

  const controls = ['.tab-main', '.favorite', '.tb-reload', '.tb-control']
  for (const [id, title, states] of [['controles-repos', 'Contrôles au repos', []], ['controles-survol', 'Contrôles survolés', ['hover']], ['controles-appui', 'Contrôles appuyés', ['hover', 'active']], ['controles-focus', 'Contrôles avec le focus du clavier', ['focus', 'focus-visible']]]) {
    add(id, `${title} (onglet, favori, actualiser, infos du site ; « Suivant » désactivé)`, 'États des contrôles', 'survol-appui-desactive-focus', {
      async open(app) { await tab(app, 'formulaire.html'); await hold(app, controls, states); await sleep(700); return FORCED },
      async close(app) { await hold(app, controls, []); await reset(app) }
    })
  }

  // A movement is told by four moments of it, the animations of the page slowed ten times.
  for (const [id, title, part, start, stop] of [
    ['animation-commandes', 'Ouverture de la barre de commandes', 'overlay.html', (app) => app.ui(`window.lucium.openOverlay({ panel: 'commandbar', mode: 'new', initial: '' })`), (app) => reset(app)],
    ['animation-barre', 'Barre latérale qui se masque', 'index.html', (app) => app.set({ sidebarVisible: false }, 0), (app) => app.set({ sidebarVisible: true }, 900)]
  ]) {
    for (let step = 1; step <= 4; step++) {
      add(`${id}-${step}`, `${title} : instant ${step} sur 4`, 'Animation ralentie', 'animations', {
        target: 'main',
        async open(app) {
          await tab(app, 'formulaire.html')
          await cdp(app, part, [['Animation.enable', {}], ['Animation.setPlaybackRate', { playbackRate: 0.08 }]])
          await start(app)
          await sleep(120 + (step - 1) * 650)
          await cdp(app, part, [['Animation.setPlaybackRate', { playbackRate: 0 }]])
          return 'réel'
        },
        async close(app) { await cdp(app, part, [['Animation.setPlaybackRate', { playbackRate: 1 }]]); await stop(app) }
      })
    }
  }

  // ---- synchronisation: the real Settings page, a real folder of the runner, then an iPhone that does not exist ----
  const openSync = async (app) => { await app.open({ panel: 'settings', pane: 'files', anchor: 'sync' }, 2000) }
  const sync = (app, request) => within(app.page('settings.html', `window.lucium.sync(${JSON.stringify(request)})`), 20_000, `sync ${request.kind}`)
  const enableSync = async (app) => {
    await openSync(app)
    await app.main(({ dialog }, dir) => { globalThis.realOpen ??= dialog.showOpenDialog.bind(dialog); dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] }) }, join(dir, 'Archives'))
    for (const request of [{ kind: 'enable', on: true }, { kind: 'folder-choose' }, { kind: 'folder-code-new', passphrase: 'phrase de demonstration tres longue' }, { kind: 'folder-enable', on: true }]) {
      const reply = await sync(app, request)
      if (!reply.ok) console.warn(`sync ${request.kind}: ${reply.message}`)
    }
    await app.main(({ dialog }) => { dialog.showOpenDialog = globalThis.realOpen })
    await openSync(app)
  }
  const syncScene = (id, title, state, open) => s.push({ group: '16-etats', id, title, path: 'Réglages › Fichiers › Synchronisation', target: 'settings.html', scroll: true, covers: [`state:${state}`], async open(app) { await open(app); await sleep(1500); return state === 'appairage-iphone' ? FORCED : 'réel' }, async close(app) { await unfake(app); await reset(app) } })
  syncScene('synchronisation-active', 'Synchronisation activée, dossier choisi', 'synchronisation-active', enableSync)
  syncScene('appairage-iphone', 'Ajouter un iPhone : code à scanner', 'appairage-iphone', async (app) => {
    await enableSync(app)
    const reply = await sync(app, { kind: 'pair-start' })
    if (!reply.ok) throw new Error(reply.message)
    await openSync(app)
  })
  const phone = (reply, extra) => (reply && reply.status ? { ...reply, status: { ...reply.status, enabled: true, available: true, ...extra } } : reply)
  syncScene('appairage-demande', 'Un iPhone demande à s’appairer', 'appairage-iphone', async (app) => {
    await openSync(app)
    await fake(app, phone, { confirm: { name: 'iPhone de démonstration', code: 'K7P2QX', address: '192.0.2.40', waiting: false, remainingMs: 45_000 } }, 'lucium:sync')
    await reset(app)
    await openSync(app)
  })
  syncScene('appairage-fait', 'iPhone appairé', 'appairage-iphone', async (app) => {
    await openSync(app)
    await fake(app, phone, { devices: [{ id: 'demo', name: 'iPhone de démonstration', platform: 'ios', pairedAt: Date.now() - 86_400_000, lastSessionAt: Date.now() - 600_000 }] }, 'lucium:sync')
    await reset(app)
    await openSync(app)
  })

  // ---- tooltips of controls that only show in a given state ----
  const video = (snapshot, data) => ({ ...snapshot, state: { ...snapshot.state, spaces: snapshot.state.spaces.map((space) => (space.id === snapshot.state.activeSpaceId ? { ...space, background: { type: 'video', value: 'lucium-dunes', ...data.background } } : space)), settings: { ...snapshot.state.settings, ...data.settings } } })
  for (const [id, key, data, selector] of [
    ['infobulle-video-toujours', 'sidebar.la-video-tourne-tout-le-temps', { background: { alwaysPlay: true }, settings: {} }, '.bg-video-controls button:last-child'],
    ['infobulle-video-arret', 'sidebar.la-video-s-arrete-hors-premier-plan', { background: {}, settings: {} }, '.bg-video-controls button:last-child'],
    ['infobulle-image-fixe', 'sidebar.image-fixe', { background: {}, settings: { forceReduceMotion: true } }, '.bg-video-still']
  ]) {
    s.push({ group: '16-etats', id, title: `Infobulle « ${t(key)} »`, path: 'Survol, espace avec une vidéo de fond', tip: t(key), covers: [`tipkey:${key}`], async open(app) { await tab(app, 'formulaire.html'); await fake(app, video, data); await hold(app, [selector], ['hover']); await sleep(900); return FORCED }, async close(app) { await hold(app, [selector], []).catch((error) => console.warn(error.message)); await restore(app) } })
  }
  const privy = (snapshot) => ({ ...snapshot, private: true })
  s.push({ group: '16-etats', id: 'infobulle-nouvel-onglet', title: `Infobulle « ${t('sidebar.nouvel-onglet')} »`, path: 'Survol, bas de la barre d’une fenêtre privée', tip: t('sidebar.nouvel-onglet'), covers: ['tipkey:sidebar.nouvel-onglet'], async open(app) {
    await tab(app, 'formulaire.html')
    await fake(app, privy)
    await app.ui(`(() => { const e = [...document.querySelectorAll('[data-tip]')].find((e) => e.getAttribute('data-tip').startsWith(${JSON.stringify(t('sidebar.nouvel-onglet'))})); if (!e) throw new Error('no control'); e.dataset.demo = '1' })()`)
    await hold(app, ['[data-demo]'], ['hover'])
    await sleep(900)
    return FORCED
  }, async close(app) { await hold(app, ['[data-demo]'], []).catch((error) => console.warn(error.message)); await restore(app) } })

  // The menu of the Dock is only set on macOS: popped up in the window, the same entries.
  if (OS === 'macos') add('menu-dock', 'Menu du Dock (ouvert dans la fenêtre)', 'Clic droit sur l’icône du Dock', 'menu-dock-ou-barre-des-taches', { target: 'screen', async open(app) { await app.main(({ app, BrowserWindow }) => { const menu = app.dock.getMenu(); if (!menu || menu.items.length === 0) throw new Error('no dock menu'); setTimeout(() => menu.popup({ window: BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('/index.html')), x: 400, y: 300 }), 50) }); await sleep(1200); return REPRODUCED }, async close(app) { await systemEscape(); await reset(app) } })
  return [...s, ...drawnScenes()]
}

/** A run with a demonstration extension loaded from a folder (LUCIUM_EXTENSIONS). */
export function extensionScenes() {
  const s = []
  const add = (id, title, path, open, extra = {}) => s.push({ group: '19-extension-installee', id, title, path, covers: ['state:extension-installee'], open: async (app) => { await open(app); return 'réel' }, ...extra })
  add('barre-outils', 'Une extension dans la barre d’outils', 'Extension installée', async (app) => { await tab(app, 'formulaire.html', 2000) })
  add('menu', 'Menu des extensions', 'Bouton Extensions', async (app) => { await tab(app, 'formulaire.html'); await app.open({ panel: 'extmenu', anchor: { x: 1100, y: 40, width: 28, height: 28 } }, 2000) })
  add('page', 'Page des extensions avec une extension', 'Extensions › Gérer', async (app) => { await app.open({ panel: 'extensions' }, 2500) }, { target: 'screen' })
  return s
}
