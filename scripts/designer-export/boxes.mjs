// The boxes of the system the walk never reaches (failures, updates, a second Mac, file choosers), asked for again with the words and
// the buttons of the code and made-up values: the system draws them, but nothing happened. Each is marked « reproduite ».
// `site` is the call of the code it stands for, as inventory.mjs numbers it.

import { registerHooks } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

registerHooks({
  resolve(specifier, context, next) {
    const mapped = specifier.startsWith('@shared/') ? pathToFileURL(join(ROOT, 'src/shared', specifier.slice(8))).href : specifier
    try {
      return next(mapped, context)
    } catch (error) {
      if (!mapped.startsWith('.') && !mapped.startsWith('file:')) throw error
      return next(`${mapped}.ts`, context)
    }
  }
})

const shared = (name) => import(pathToFileURL(join(ROOT, 'src/shared', `${name}.ts`)).href)
const { t, tp, registerCatalogue } = await shared('i18n')
registerCatalogue('fr', (await shared('i18n-fr')).fr)

const URL_DEMO = 'atelier.example'
const REASON = 'Raison de démonstration.'

/** `dir` is a throw-away folder of made-up files: no chooser ever opens on the repository or on the files of anyone. */
export function boxSpecs(dir, platform) {
  const at = (name) => join(dir, name)
  const cancel = t('confirm-box.annuler')
  const out = []
  const box = (site, title, options) => out.push({ site, title, kind: 'message', options })
  const fail = (site, message, detail) => out.push({ site, title: message, kind: 'message', options: { type: 'error', message, detail, buttons: ['OK'] } })
  const open = (site, title, options) => out.push({ site, title: `Choisir un fichier : ${title}`, kind: 'open', options: { defaultPath: dir, ...options } })
  const save = (site, title, options) => out.push({ site, title: `Enregistrer : ${title}`, kind: 'save', options })
  const ask = (type, message, detail, buttons, extra = {}) => ({ type, message, detail, buttons, defaultId: buttons.length - 1, cancelId: buttons.length - 1, noLink: true, ...extra })

  fail('engine/electron-engine-base.ts:464', t('engine.lucium-ne-peut-pas-demarrer'), `${t('engine.des-fichiers-de-l-application-ont-ete-modifies')}\n\nResources/app.asar`)
  const sheet = { message: t('permissions.site-souhaite', { site: URL_DEMO, what: 'connaître votre position' }), detail: t('permissions.ce-choix-n-est-pas-memorise'), deny: t('permissions.refuser'), allow: t('permissions.autoriser') }
  box('engine/electron-engine-permissions.ts:241', 'Autorisation demandée sur une fenêtre sans panneau', { type: 'question', message: sheet.message, detail: sheet.detail, buttons: [sheet.deny, sheet.allow], defaultId: 0, cancelId: 0, noLink: true })
  box('engine/unload-guard.ts:33', 'Quitter ce site ? (boîte du système)', { type: 'question', buttons: [t('engine.quitter'), t('engine.rester')], defaultId: 1, cancelId: 1, message: t('engine.quitter-ce-site'), detail: t('engine.site-demande-une-confirmation-les-modifications-que-vous', { site: URL_DEMO }) })
  box('index.ts:302', 'Choisir un compte (clé d’accès)', ask('question', t('passkeys.quel-compte', { site: URL_DEMO }), undefined, ['Camille Démo', 'atelier@lumiere.example', t('passkeys.annuler')], { defaultId: 0 }))
  box('shell/passkeys.ts:66', 'Clé d’accès : quel compte', ask('question', t('passkeys.quel-compte', { site: URL_DEMO }), undefined, ['Camille Démo', t('passkeys.compte-sans-nom', { number: 2 }), t('passkeys.annuler')], { defaultId: 0 }))
  box('shell/announce-persistence.ts:31', 'Fichier de données illisible', { type: 'warning', message: t('persistence-notices.copies-automatiques-impossibles'), detail: t('persistence-notices.copies-impossibles-detail', { reason: REASON }) })
  box('shell/app-menu-wiring.ts:108', 'Tout effacer (boîte du système)', ask('warning', 'Tout effacer ?', 'Historique, cookies et cache du profil.', ['Tout effacer', cancel]))
  box('shell/app-menu-wiring.ts:122', 'Vider l’archive', ask('warning', t('app.vider-l-archive'), tp('app.onglets-archives-seront-oublies', 12), [t('sidebar.vider'), cancel]))
  box('shell/app-menu-wiring.ts:183', 'Navigateur par défaut', { type: 'info', message: t('app.lucium-est-propose-comme-navigateur-par'), detail: t('app.macos-peut-demander-une-confirmation') })
  fail('shell/app-menu-wiring.ts:201', t('app.enregistrement-impossible'), REASON)
  for (const site of ['shell/app-update.ts:286', 'shell/appimage-update.ts:60', 'shell/windows-update-real.ts:41']) box(site, 'La mise à jour n’a pas pu être installée', { type: 'warning', message: t('app-update.la-mise-a-jour-n-a-pas-pu-etre-installee'), detail: REASON })
  box('shell/app-update.ts:325', 'Mise à jour disponible (boîte du système)', ask('info', t('app-update.la-version-version-est-disponible', { version: '1.1.29' }), REASON, [t('app-update.telecharger-et-installer'), t('menu-actions.plus-tard')], { defaultId: 0 }))
  box('shell/browser-commands.ts:372', 'Vider le cache du site', { type: 'question', message: t('browser.vider-le-cache-question', { host: URL_DEMO }), detail: t('browser.vider-le-cache-detail'), buttons: [t('browser.vider-le-cache-confirmer'), cancel], defaultId: 1, cancelId: 1 })
  fail('shell/browser-downloads.ts:295', t('browser.enregistrement-impossible'), `rapport-demo.pdf\n\n${REASON}`)
  box('shell/browser.ts:150', 'Désinstaller une extension', ask('warning', t('extension-actions.desinstaller-name', { name: 'Surligneur' }), t('extension-actions.supprimee-du-profil', { profile: 'Profil par défaut' }), [t('extension-actions.desinstaller'), cancel]))
  box('shell/browser.ts:843', 'Déplacer une page pendant un appel', ask('warning', t('tabtransfer.page-rechargee-appel-coupe'), undefined, [t('ctx.deplacer'), cancel]))
  const closing = { message: t('window-close.fermer-la-fenetre-principale'), detail: t('window-close.closing-les-onglets-de-vos-espaces-reviendront', { closing: tp('window-close.autres-fenetres-se-fermeront', 2) }) }
  box('shell/close-guard.ts:21', 'Fermer la fenêtre principale', { type: 'question', buttons: [t('translate.close'), cancel], defaultId: 1, cancelId: 1, message: closing.message, detail: closing.detail, checkboxLabel: t('close-guard.fermer-et-ne-plus-demander'), checkboxChecked: false })
  box('shell/contact-fill-box.ts:12', 'Remplir avec des informations de contact', { type: 'question', message: t('contact.confirmer-titre', { host: URL_DEMO }), detail: t('contact.confirmer-texte', { fields: 'Nom, adresse e-mail' }), buttons: [cancel, t('contact.confirmer-remplir')], defaultId: 0, cancelId: 0, noLink: true })
  box('shell/context-menu-folder.ts:30', 'Supprimer un dossier', { type: 'warning', buttons: [t('ctx.garder-les-onglets'), t('ctx.supprimer-avec-les-onglets'), cancel], defaultId: 0, cancelId: 2, message: t('ctx.supprimer-le-dossier-name', { name: '« Inspirations »' }), detail: tp('ctx.supprimer-le-dossier-detail', 2) })
  box('shell/context-menu-kit.ts:138', 'Déplacer vers un autre profil', { type: 'warning', buttons: [t('ctx.deplacer'), cancel], defaultId: 0, cancelId: 1, message: t('ctx.name-utilise-un-autre-profil', { name: 'Travail' }), detail: t('ctx.chaque-profil-a-ses-propres-donnees-ces-pages') })
  box('shell/context-menu-space.ts:187', 'Supprimer un espace', { type: 'warning', buttons: [t('translate.remove'), cancel], defaultId: 1, cancelId: 1, message: t('ctx.supprimer-l-espace-name', { name: 'Voyage' }), detail: tp('ctx.onglets-seront-fermes', 4) })
  box('shell/download-ui.ts:56', 'Enregistrer un fichier exécutable', { type: 'warning', message: t('download-ui.enregistrer-ce-fichier'), detail: t('download-ui.fichier-executable-message', { filename: 'outil-demo.sh', host: URL_DEMO }), buttons: [cancel, t('download-ui.enregistrer')], defaultId: 0, cancelId: 0 })
  box('shell/extension-shims.ts:105', 'Une extension demande à copier une page', ask('warning', t('extsite.copie-message', { name: 'Surligneur', site: URL_DEMO }), t('extsite.copie-detail'), [t('extsite.copie-autoriser'), cancel]))
  box('shell/extensions-env.ts:27', 'Confirmation d’une action d’extension', ask('warning', t('extension-actions.desinstaller-name', { name: 'Surligneur' }), t('extension-actions.supprimee-du-profil', { profile: 'Profil par défaut' }), [t('extension-actions.desinstaller'), cancel]))
  box('shell/insecure-form-box.ts:17', 'Formulaire envoyé sans chiffrement', { type: 'warning', message: t('insecure-form.titre'), detail: t('insecure-form.texte', { host: URL_DEMO }), buttons: [cancel, t('insecure-form.envoyer')], defaultId: 0, cancelId: 0 })
  fail('shell/ipc.ts:881', t('ipc.extension-non-chargee'), `extension-de-demonstration\n\n${REASON}`)
  box('shell/little.ts:370', 'Outils de développement indisponibles', { type: 'warning', message: t('browser.aucune-page-ouverte') })
  box('shell/web-apps.ts:227', 'Application web : outils indisponibles', { type: 'warning', message: t('browser.aucune-page-ouverte') })

  const macFail = (site, title, detail) => fail(site, t(title), detail)
  macFail('shell/mac-sync-menu.ts:118', 'mac-sync.exportation-impossible', t('mac-sync.indisponible-en-fenetre-privee'))
  macFail('shell/mac-sync-menu.ts:133', 'mac-sync.exportation-impossible', t('mac-sync.la-phrase-doit-faire-au-moins-min-caracteres', { min: 12 }))
  macFail('shell/mac-sync-menu.ts:141', 'mac-sync.exportation-impossible', t('ipc.exportation-echouee', { detail: REASON }))
  macFail('shell/mac-sync-menu.ts:152', 'mac-sync.fusion-impossible', t('mac-sync.indisponible-en-fenetre-privee'))
  macFail('shell/mac-sync-menu.ts:159', 'mac-sync.fusion-impossible', t('mac-sync.deverrouillez-lucium-d-abord'))
  macFail('shell/mac-sync-menu.ts:188', 'mac-sync.fusion-impossible', t('mac-sync.ce-fichier-a-ete-modifie-ou-abime'))
  macFail('shell/mac-sync-menu.ts:191', 'mac-sync.fusion-impossible', REASON)
  box('shell/mac-sync-menu.ts:175', 'Fusionner les données d’un autre Mac', { type: 'warning', message: t('mac-sync.fusionner-avec-les-donnees-de-name', { name: 'Mac de démonstration' }), detail: [t('mac-sync.le-fichier-ecrit-le-date-contient', { date: '24 décembre 2026 à 10:00', spaces: tp('arc-summary.spaces', 3), tabs: tp('arc-summary.tabs', 24) }), tp('mac-sync.conflits', 2), tp('mac-sync.suppressions', 1), t('mac-sync.une-copie-de-vos-donnees-est-faite-avant')].join('\n\n'), buttons: [t('mac-sync.fusionner'), t('menu-actions.annuler')], defaultId: 1, cancelId: 1 })

  box('shell/markdown-export.ts:42', 'Exporter en Markdown avec les images', { type: 'question', message: tp('markdown-export.enregistrer-avec-les-images', 3), detail: t('markdown-export.avec-ou-sans-les-images-detail'), buttons: [t('markdown-export.avec-les-images-zip'), t('markdown-export.texte-seul-md'), t('markdown-export.annuler')], defaultId: 0, cancelId: 2 })
  box('shell/markdown-export.ts:61', 'Enregistrer une page privée', { type: 'warning', message: t('markdown-export.page-privee-enregistrer'), detail: t('markdown-export.page-privee-enregistrer-detail'), buttons: [t('markdown-export.enregistrer-quand-meme'), t('markdown-export.annuler')], defaultId: 1, cancelId: 1 })
  fail('shell/markdown-export.ts:71', t('markdown-export.copie-impossible'), t('markdown-export.detail', { reason: REASON }))

  const page = [t('menu-actions.ouvrir-la-page-telecharger'), t('app-update.fermer')]
  box('shell/menu-actions.ts:75', 'Mises à jour à la main', { type: 'info', message: t('menu-actions.les-mises-a-jour-se-font-a-la-main'), detail: t('menu-actions.vous-utilisez-lucium-current-telechargez-la-derniere', { current: '1.1.28' }), buttons: page, defaultId: 0, cancelId: 1 })
  box('shell/menu-actions.ts:89', 'Aucune mise à jour publiée', { type: 'info', message: t('menu-actions.aucune-mise-a-jour-publiee'), detail: t('menu-actions.aucun-fichier-de-mise-a-jour-pour-cette-installation', { current: '1.1.28' }), buttons: page, defaultId: 0, cancelId: 1 })
  box('shell/menu-actions.ts:110', 'Mises à jour par le Microsoft Store', { type: 'info', message: t('menu-actions.les-mises-a-jour-viennent-du-microsoft-store'), detail: t('settings.cette-version-vient-du-microsoft-store') })
  box('shell/menu-actions.ts:131', 'Vérification non configurée', { type: 'info', message: t('menu-actions.la-verification-des-mises-a-jour-n-est-pas'), detail: t('menu-actions.vous-utilisez-lucium-current-cette-version-n', { current: '1.1.28' }) + t('menu-actions.pour-verifier-une-page-de-versions-indiquez-l') })
  box('shell/menu-actions.ts:140', 'Lucium est à jour', { type: 'info', message: t('menu-actions.lucium-est-a-jour'), detail: t('menu-actions.lucium-current-est-la-version-la-plus-recente', { current: '1.1.28' }) })
  box('shell/menu-actions.ts:143', 'La vérification a échoué', { type: 'warning', message: t('menu-actions.la-verification-des-mises-a-jour-a-echoue'), detail: REASON })
  box('shell/menu-actions.ts:155', 'Version disponible, à télécharger', { type: 'info', message: t('app-update.la-version-version-est-disponible', { version: '1.1.29' }), detail: t('menu-actions.vous-utilisez-current-cette-version-n-installe-pas', { current: '1.1.28' }), buttons: [t('menu-actions.telecharger-manuellement'), t('menu-actions.plus-tard')], defaultId: 0, cancelId: 1 })
  for (const [line, title] of [[190, 'export-des-signets-impossible'], [194, 'export-des-signets-impossible'], [207, 'export-de-l-historique-impossible'], [211, 'export-de-l-historique-impossible']]) fail(`shell/menu-actions.ts:${line}`, t(`menu-actions.${title}`), REASON)
  box('shell/menu-actions.ts:222', 'Politique de confidentialité', { type: 'info', message: t('menu.politique-de-confidentialite'), detail: ['lucium-n-a-ni-compte-ni-synchronisation-ni', 'sans-action-de-votre-part-partent-du-reseau', 'a-votre-demande-seulement-le-chrome-web-store', 'la-liste-complete-avec-l-interrupteur-de-chaque'].map((key) => t(`menu-actions.${key}`)).join('\n\n'), buttons: [t('page-dialog.ok'), t('menu-actions.ouvrir-le-readme')] })
  const restore = t('menu-actions.restauration-impossible')
  fail('shell/menu-actions.ts:246', restore, t('menu-actions.les-donnees-ne-se-restaurent-pas-depuis-une'))
  fail('shell/menu-actions.ts:253', restore, t('mac-sync.deverrouillez-lucium-d-abord'))
  fail('shell/menu-actions.ts:267', restore, REASON)
  fail('shell/menu-actions.ts:273', restore, t('menu-actions.ce-fichier-n-est-pas-une-exportation-ou-une'))
  fail('shell/menu-actions.ts:305', restore, REASON)
  fail('shell/menu-actions.ts:306', t('notes.restauration-incomplete'), REASON)
  box('shell/menu-actions.ts:330', 'Trace en cours', { type: 'info', message: t('menu-actions.enregistrement-de-la-trace-en-cours'), detail: t('menu-actions.faites-ce-que-vous-voulez-examiner-puis') })
  fail('shell/menu-actions.ts:352', t('menu-actions.trace-impossible'), REASON)
  fail('shell/menu-actions.ts:367', t('menu-actions.documentation-introuvable'), `guide.md\n\n${REASON}`)

  box('shell/other-browser.ts:92', 'Ouvrir une page privée ailleurs', { type: 'question', message: t('other-browser.private-title', { browser: 'Firefox' }), detail: t('other-browser.private-detail'), buttons: [t('other-browser.open'), cancel], defaultId: 1, cancelId: 1 })
  const quit = { type: 'warning', buttons: [t('app.quitter'), cancel], defaultId: 1, cancelId: 1, message: t('app.telechargements-en-cours'), detail: `${t('app.des-telechargements-sont-en-cours-quitter-l')}\n\n${tp('app.onglets-des-fenetres-privees-perdus', 2)}` }
  box('shell/quit-flow.ts:157', 'Quitter avec des pertes', { ...quit, checkboxLabel: t('app.quitter-et-ne-plus-demander'), checkboxChecked: false })
  box('shell/recover-profiles.ts:30', 'Profil manquant', { type: 'warning', message: t('profile-recovery.profil-manquant'), detail: `${t('profile-recovery.il-semble-qu-un-ou-plusieurs-profils-espace')}\n\n💼 Travail\n\n${t('profile-recovery.copie-gardee', { file: 'state-copie.json' })}` })
  box('shell/share-environment.ts:53', 'Installer une Retouche reçue', ask('warning', 'Installer « Lecture calme » ?', REASON, [t('share-environment.installer-javascript-desactive'), t('share-environment.installer-sans-le-javascript'), cancel]))
  box('shell/share-environment.ts:60', 'Exporter une Retouche avec du JavaScript', ask('warning', t('share-environment.le-boost-boostname-contient-du-javascript', { boostName: 'Lecture calme' }), REASON, [t('share-environment.exporter-sans-le-javascript'), t('share-environment.exporter-avec-le-javascript'), cancel], { defaultId: 0 }))
  box('shell/share-environment.ts:72', 'Appliquer un thème reçu', ask('question', 'Appliquer le thème « Dunes » ?', REASON, [t('share-environment.appliquer'), cancel]))
  box('shell/share-environment.ts:76', 'Fichier refusé', ask('warning', t('space-transfer.importation-impossible'), REASON, [t('page-dialog.ok')]))
  box('shell/space-aside.ts:54', 'Mettre un espace de côté', { type: 'question', message: t('space-aside.mettre-l-espace-name-de-cote', { name: 'Voyage' }), detail: `${t('space-aside.ses-count-onglets-sont-fermes-et-gardes-dans-une', { count: 4 })} ${t('space-aside.les-pages-sont-rechargees-a-la-reouverture')}`, buttons: [t('space-aside.mettre-de-cote'), cancel], defaultId: 1, cancelId: 1 })
  const transfer = t('space-transfer.exportation-impossible')
  fail('shell/space-transfer.ts:25', transfer, t('mac-sync.deverrouillez-lucium-d-abord'))
  fail('shell/space-transfer.ts:32', transfer, t('export-crypto.la-phrase-secrete-doit-faire-au-moins', { PASSPHRASE_MIN: 12 }))
  fail('shell/space-transfer.ts:43', transfer, REASON)
  fail('shell/space-transfer.ts:51', transfer, t('ipc.exportation-echouee', { detail: REASON }))
  fail('shell/space-transfer.ts:67', t('space-transfer.importation-impossible'), t('export-crypto.le-fichier-n-a-pas-pu-etre-lu'))

  const json = [{ name: 'JSON', extensions: ['json'] }]
  const all = { name: t('feature.tous-les-fichiers'), extensions: ['*'] }
  const md = [{ name: 'Markdown', extensions: ['md'] }]
  open('shell/bookmarks-library.ts:74', 'signets HTML', { title: t('bookmarks-library.importer-des-signets-html'), properties: ['openFile'], filters: [{ name: t('bookmarks-library.signets-html'), extensions: ['html', 'htm'] }, all] })
  save('shell/bookmarks-library.ts:99', 'signets HTML', { title: t('bookmarks-library.exporter-les-signets-de-la-bibliotheque-html'), defaultPath: at('lucium-bibliotheque-signets.html'), filters: [{ name: t('bookmarks-library.signets-html'), extensions: ['html'] }] })
  save('shell/capture.ts:72', 'capture', { defaultPath: at('capture-demo.png'), filters: [{ name: 'PNG', extensions: ['png'] }] })
  save('shell/download-ui.ts:44', 'téléchargement', { title: t('download-ui.enregistrer-sous'), defaultPath: at('rapport-demo.pdf'), message: `https://${URL_DEMO}/rapport-demo.pdf` })
  open('shell/download-ui.ts:69', 'application', { title: t('download-ui.choisir-une-application'), message: t('download-ui.choisissez-l-application-qui-ouvre-filename', { filename: 'rapport-demo.pdf' }), buttonLabel: t('download-ui.ouvrir'), properties: ['openFile'], filters: [{ name: t('download-ui.applications'), extensions: [platform === 'win32' ? 'exe' : platform === 'linux' ? 'desktop' : 'app'] }] })
  save('shell/extensions-env.ts:54', 'extension empaquetée', { title: t('extpage.empaqueter-l-extension'), defaultPath: at('surligneur.crx'), filters: [{ name: 'Extension (CRX)', extensions: ['crx'] }] })
  open('shell/feature-ipc.ts:79', 'liste de filtres', { title: t('feature.choisir-une-liste-de-filtres'), properties: ['openFile'], filters: [{ name: t('feature.listes-de-filtres'), extensions: ['txt', 'list', 'adblock', 'filters'] }, all] })
  open('shell/feature-ipc.ts:265', 'script utilisateur', { properties: ['openFile'], filters: [{ name: 'JavaScript', extensions: ['js'] }, all] })
  open('shell/import-wiring.ts:57', 'import d’un navigateur', { title: t('app.choisir-le-fichier-de-name', { name: 'Arc' }), properties: ['openFile'] })
  open('shell/ipc.ts:348', 'dossier', { title: t('ipc.choisir-un-dossier'), properties: ['openDirectory', 'createDirectory'] })
  save('shell/ipc.ts:362', 'exporter les données', { title: t('ipc.exporter-les-donnees'), defaultPath: at('lucium-donnees.json'), filters: json })
  save('shell/mac-sync-menu.ts:123', 'fichier pour un autre Mac', { title: t('mac-sync.exporter-pour-un-autre-mac'), message: t('mac-sync.le-fichier-garde-vos-espaces-dossiers-onglets-et-favoris'), defaultPath: at('lucium-2026-12-24.lucium-mac.json'), filters: json })
  open('shell/mac-sync-menu.ts:162', 'fusionner depuis un fichier', { title: t('mac-sync.fusionner-depuis-un-fichier'), message: t('mac-sync.choisissez-un-fichier-ecrit-par-exporter-pour-un-autre-mac'), properties: ['openFile'] })
  save('shell/menu-actions.ts:338', 'trace', { title: t('menu-actions.enregistrer-la-trace'), message: t('menu-actions.la-trace-contient-les-adresses-des-pages-visitees'), defaultPath: at('lucium-trace.json') })
  save('shell/notes-ipc.ts:355', 'note', { title: t('notes.telecharger-la-note'), defaultPath: at('note-demo.md'), filters: md })
  open('shell/notes-ipc.ts:360', 'note', { title: t('notes.importer-un-fichier-md'), properties: ['openFile'], filters: md })
  open('shell/password-ipc.ts:24', 'mots de passe', { properties: ['openFile'] })
  save('shell/password-ipc.ts:25', 'mots de passe', { defaultPath: at('mots-de-passe-demo.lucium-passwords') })
  save('shell/problem-report.ts:66', 'rapport de problème', { title: t('problem-report.enregistrer-le-rapport'), defaultPath: at('rapport-lucium.txt'), filters: [{ name: t('problem-report.texte-brut'), extensions: ['txt'] }] })
  save('shell/resource-snapshot-export.ts:26', 'relevé de ressources', { title: t('resources.enregistrer-etat'), message: t('resources.enregistrer-etat-detail'), defaultPath: at('releve-demo.json'), filters: json })
  open('shell/share-environment.ts:39', 'thème ou Retouche', { title: t('share-environment.retouche-ou-theme-lucium'), properties: ['openFile'], filters: [{ name: t('share-environment.retouche-ou-theme-lucium'), extensions: ['json'] }, all] })
  save('shell/share-environment.ts:43', 'fichier Lucium', { title: t('share-environment.fichier-lucium'), defaultPath: at('theme-demo.json'), filters: json })
  open('shell/space-images-electron.ts:97', 'image d’un espace', { title: t('space-images-electron.choisir-une-image-pour-l-espace'), buttonLabel: t('space-images-electron.choisir'), properties: ['openFile'], filters: [{ name: t('space-images-electron.images-png-jpeg-webp'), extensions: ['png', 'jpg', 'jpeg', 'webp'] }] })
  save('shell/space-transfer.ts:35', 'exporter un espace', { title: t('space-transfer.exporter-l-espace-name', { name: 'Voyage' }), defaultPath: at('voyage.lucium-espace.json'), filters: json })
  open('shell/sync-ipc.ts:147', 'dossier partagé', { title: t('sync.folder-choose-title'), properties: ['openDirectory', 'createDirectory'] })
  open('shell/task-snapshot.ts:37', 'relevé des tâches', { properties: ['openDirectory', 'createDirectory'] })
  open('shell/translate-ipc.ts:59', 'modèles de traduction', { properties: ['openDirectory', 'createDirectory'] })
  return out
}
