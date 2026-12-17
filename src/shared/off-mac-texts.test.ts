// The sentences read away from macOS: Linux and Windows users were told of « ce Mac », the Dock, the Finder and System Settings.
// A key that names one of them has a `.hors-mac` twin (i18n.ts), or is listed here as never drawn away from macOS.

import { afterEach, describe, expect, it } from 'vitest'
import { CATALOGUES, OFF_MAC_SUFFIX, createTranslator, placeholdersOf, setKeyPlatform, setLanguage, type MessageKey } from './i18n'
import { trashLabel, type PlatformId } from './platform'

afterEach(() => setKeyPlatform(undefined))

const MAC_WORDS = /\bMacs?\b|macOS|\bFinder\b|\b(le|au|du|the) Dock\b|\bDock icon\b|Launchpad|Touch ID|\bApple|Réglages Système|System Settings|Mission Control|application Raccourcis|Shortcuts app|feux tricolores|traffic lights|boutons de la fenêtre restent|window buttons stay|sous les boutons de la fenêtre|under the window buttons/

// Drawn on macOS only (the code asks the system first), so never read on Linux or Windows.
const NEVER_OFF_MAC = new Set([
  // « À propos »: the row that leads to the icons, drawn only where the system has a Dock.
  'settings.icone-du-dock',
  // Screen recording and accessibility permissions of macOS.
  'display-media.autorisez-lucium-a-enregistrer-l-ecran', 'window-share.passage-autorisation', 'window-share.permission',
  // The browser of macOS and the button of Full Disk Access: the import offers neither elsewhere.
  'import-sources.navigateur-de-macos', 'import-sources.nous-pouvons-importer-vos-signets-et-votre-2',
  'import-sheet.ouvrir-reglages-systeme', 'import.liste-de-proprietes-illisible',
  // « À propos »: the processor of a Mac after the version, only on darwin (shared/about.ts, `aboutEngine`; about.test.ts).
  'about.mac-a-puce-apple', 'about.mac-intel',
  // The Finder's own name: shared/platform.ts `revealLabel` picks another key elsewhere.
  'panels.afficher-dans-le-finder',
  // The same for the copy of the sheet « données d'une version plus récente »: renderer/NewerDataSheet.tsx `revealCopyKey` picks the Explorer or the folder elsewhere.
  'newer-data.afficher-finder',
  // Notes of shortcuts that are only made on macOS (shared/shortcut-view.ts).
  'settings-shortcuts.note-macos', 'settings-shortcuts.note-mission-control',
  // The picture of an icon missing from the Dock: no Dock elsewhere (main/shell/app-icon.ts).
  'settings.icone-image-introuvable-dock',
  // Touch ID of the vault once a sensor answered or it was turned on: never the case elsewhere. Listed one by one, so a new key is looked at.
  'pwd-touch.pas-active', 'pwd-touch.n-a-pas-abouti', 'pwd-touch.empreintes-changees', 'pwd-touch.cle-introuvable', 'pwd-touch.cle-perimee',
  'pwd-touch.deja-en-cours', 'pwd-touch.active', 'pwd-touch.activation-phrase-incorrecte', 'pwd-touch.activation-impossible',
  'pwd-touch.desactive', 'pwd-touch.desactivation-impossible', 'pwd-touch.phrase-changee-touch-id-desactive', 'pwd-touch.bouton',
  'pwd-touch.bouton-aria', 'pwd-touch.titre', 'pwd-touch.explication-active', 'pwd-touch.explication-inactive',
  // The words of the locked vault when a sensor is ready (renderer/PasswordsPanel.tsx shows the other sentence otherwise).
  'passwords-panel.touch-id-ou-phrase',
  'pwd-touch.phrase-pour-activer', 'pwd-touch.activer', 'pwd-touch.desactiver', 'pwd-touch.pas-maintenant', 'pwd-touch.pas-maintenant-court',
  // Touch ID once it can be turned on or was asked: never offered elsewhere (main/platform/index.ts NO_TOUCH_ID).
  'lock-service.touch-id-n-a-pas-abouti-saisissez-la-phrase', 'lock-service.touch-id-n-est-pas-disponible-saisissez-la-phrase',
  'lock-settings.la-phrase-reste-le-recours-si-touch-id-echoue', 'lock-screen.deverrouiller-avec-touch-id',
  // « Touch ID à chaque remplissage »: its row, its refusal and its line of the security check exist only where the system has Touch ID.
  'passwords-settings.touch-id-a-chaque-remplissage', 'passwords-settings.touch-id-a-chaque-remplissage-aide', 'pwd-touch.remplissage-sans-touch-id', 'security-check.vault-touch-on',
  // The file passed by hand between two Macs: its two entries of the Help menu exist on macOS only (main/shell/menu-bar-app.ts), and nothing else reaches it.
  'menu.exporter-pour-un-autre-mac'
])
const NEVER_OFF_MAC_FAMILIES = [
  // The translation of macOS, in the panel that has found it.
  /^translate\.(engine-name-system-macos|system-|msg-system-|models-other-engine|traduit-sur-ce-mac|settings-system-hint)/,
  // What the export and the merge of the file between two Macs say: only main/shell/mac-sync-menu.ts reads them, from the Help menu of macOS.
  /^mac-sync\./
]

// Variants whose very purpose is to say that the thing exists on macOS only.
const SAYS_MACOS_ONLY = new Set([
  'appearance-settings.un-effet-de-verre-depoli-de-macos-derriere', 'lock-settings.utiliser-touch-id-quand-il-est-disponible',
  'pwd-touch.indisponible', 'pwd-touch.indisponible-court', 'settings.un-clic-sur-le-dock-ou-cmd-tab-ramene-toutes',
  'features.sur-macos-l-icone-de-lucium-dans-le-dock-compte', 'features.le-nombre-de-pages-non-lues-sur-l-icone-du-dock',
  'settings.icone-gardee-a-la-fermeture','settings.l-icone-reste-dans-le-dock-une-fois-lucium', 'discover.icone-resume',
  'translate.settings-system-switch', 'translate.settings-system-hint', 'guide.traduction-macos'
])

// The button of the iPhone application is called « Ajouter un Mac »: it is quoted as it is written there.
const IPHONE_BUTTON = /«\sAjouter un Mac\s»|“Add a Mac”/g

const hasVariant = (key: string): boolean => CATALOGUES['fr']![`${key}${OFF_MAC_SUFFIX}`] !== undefined
const neverDrawn = (key: string): boolean => NEVER_OFF_MAC.has(key) || NEVER_OFF_MAC_FAMILIES.some((family) => family.test(key))

describe('the sentences read away from macOS', () => {
  it.each(['linux', 'win32'] as const)('name nothing of macOS on %s, in French and in English', (platform: PlatformId) => {
    setKeyPlatform(platform)
    for (const language of ['fr', 'en'] as const) {
      const read = createTranslator(language)
      const named = Object.keys(CATALOGUES['fr']!)
        .filter((key) => !key.endsWith(OFF_MAC_SUFFIX) && !SAYS_MACOS_ONLY.has(key) && (hasVariant(key) || !neverDrawn(key)))
        .filter((key) => MAC_WORDS.test(read(key as MessageKey).replace(IPHONE_BUTTON, '')))
      expect(named, language).toEqual([])
    }
  })

  // « Dock the sidebar » has no default shortcut away from macOS, and ⌃⌘S read there is Ctrl+S, which hides the sidebar (platform.ts).
  it.each(['linux', 'win32'] as const)('give no shortcut for docking the sidebar on %s', (platform: PlatformId) => {
    setKeyPlatform(platform)
    for (const language of ['fr', 'en'] as const) {
      expect(createTranslator(language)('spaces-settings.la-fenetre-est-inversee-barre-laterale'), language).not.toMatch(/Ctrl|[⌃⌘]/)
    }
  })

  it('are those of the variant on Linux and Windows, and the catalogue’s own on macOS or when no system was told', () => {
    const read = createTranslator('en')
    for (const platform of ['linux', 'win32'] as const) {
      setKeyPlatform(platform)
      expect(read('welcome.suit-le-mac')).toBe('Follows the system')
    }
    for (const platform of ['darwin', undefined] as const) {
      setKeyPlatform(platform)
      expect(read('welcome.suit-le-mac')).toBe('Follows the Mac')
    }
  })

  it('belong to a sentence that exists, and keep its variables', () => {
    for (const language of ['fr', 'en'] as const) {
      const catalogue = CATALOGUES[language]!
      for (const key of Object.keys(catalogue).filter((name) => name.endsWith(OFF_MAC_SUFFIX))) {
        const base = catalogue[key.slice(0, -OFF_MAC_SUFFIX.length)]
        expect(base, key).toBeDefined()
        // A variable may be dropped with the part of the sentence that is a Mac's, never added: the caller would not give it.
        expect(placeholdersOf(catalogue[key]!).filter((name) => !placeholdersOf(base!).includes(name)), key).toEqual([])
      }
    }
  })
})

// Windows calls its trash the Recycle Bin, and neither Windows nor Linux has a keychain the person knows by that name. Linux keeps « Trash » (freedesktop).
const FOREIGN_WORDS = { linux: /keychain|trousseau|llavero/i, win32: /\bTrash\b|keychain|trousseau|llavero/i } as const

describe('the trash and the secure storage, away from macOS', () => {
  afterEach(() => setLanguage('fr'))

  it.each(['linux', 'win32'] as const)('are called by their names on %s, in the three languages', (platform) => {
    setKeyPlatform(platform)
    for (const language of ['fr', 'en', 'es'] as const) {
      setLanguage(language)
      const read = createTranslator(language)
      const named = Object.keys(CATALOGUES['fr']!)
        .filter((key) => !key.endsWith(OFF_MAC_SUFFIX) && !SAYS_MACOS_ONLY.has(key) && (hasVariant(key) || !neverDrawn(key)))
        // The entry of the trash is picked by `trashLabel`: what it says is read, not the key that Windows never asks for.
        .filter((key) => FOREIGN_WORDS[platform].test(key === 'ctx.mettre-a-la-corbeille' ? trashLabel(platform) : read(key as MessageKey)))
      expect(named, language).toEqual([])
    }
  })
})

describe('the copy of the profile before an update, away from macOS', () => {
  it.each(['linux', 'win32'] as const)('names the folders of %s, never those of macOS, in the three languages', (platform: PlatformId) => {
    setKeyPlatform(platform)
    for (const language of ['fr', 'en', 'es'] as const) {
      const read = createTranslator(language)
      const said = `${read('settings.une-copie-datee-de-vos-donnees-reste-sur-ce-mac')} ${read('settings.copie-du-profil-ou-et-comment-restaurer')}`
      expect(said, language).not.toMatch(/Library|\bMac\b|macOS/)
      expect(said, language).toContain('%APPDATA%\\lucium-profile-backups')
      expect(said, language).toContain('~/.config/lucium-profile-backups')
    }
  })
})

// The sentences that speak of the machine itself: « ce Mac » on macOS (the wording of the validated phrases), the neutral « cet ordinateur » elsewhere.
describe('the machine named in the sentences', () => {
  const SAMPLES = [
    'backup-settings.les-copies-restent-sur-ce-mac-et-ne-sont', 'privacy-dashboard.compte-sur-ce-mac-rien-n-est-ecrit-ni-envoye','welcome.trouves-sur-ce-mac-names',
    'passwords-settings.un-coffre-chiffre-sur-ce-mac-sans-compte-ni', 'settings.une-copie-datee-de-vos-donnees-reste-sur-ce-mac'
  ] as const
  const WORDS = {
    fr: { mac: /ce Mac/, other: /cet ordinateur/ },
    en: { mac: /this Mac/, other: /this computer/ },
    es: { mac: /este Mac/, other: /este (equipo|ordenador)/ }
  } as const

  it.each(['fr', 'en', 'es'] as const)('say the Mac on macOS and the computer on Linux and Windows, in %s', (language) => {
    const read = createTranslator(language)
    for (const key of SAMPLES) {
      setKeyPlatform('darwin')
      expect(read(key as MessageKey), key).toMatch(WORDS[language].mac)
      for (const platform of ['linux', 'win32'] as const) {
        setKeyPlatform(platform)
        expect(read(key as MessageKey), `${key} on ${platform}`).toMatch(WORDS[language].other)
        expect(read(key as MessageKey), `${key} on ${platform}`).not.toMatch(/\bMac\b/)
      }
    }
  })
})
