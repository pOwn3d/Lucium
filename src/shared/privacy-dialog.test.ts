import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { en as EN } from './i18n-en'
import { es as ES } from './i18n-es'
import { fr as FR } from './i18n-fr'

// The privacy dialog of the application (menu-actions.ts) summarizes the table of connections of the README: every row of the table is named in it,
// in the three languages, or is listed here with the reason it is not. A new row makes this test fail until the dialog says it too.
const MENTIONS: Record<string, [fr: RegExp, en: RegExp, es: RegExp]> = {
  'Filter lists of the blocker': [/listes de filtres/, /filter lists/, /listas de filtros/],
  'Icons in the sidebar': [/icônes des sites/, /site icons/, /iconos de los sitios/],
  'Icons of sites, looked up': [/cherchées sur les sites/, /fetched from the sites/, /obtenidos de los propios sitios/],
  'Search suggestions': [/suggestions de recherche/, /search suggestions/, /sugerencias de búsqueda/],
  "Lucium's updates": [/mise à jour de Lucium/, /Lucium update/, /actualización de Lucium/],
  'Chrome Web Store': [/Chrome Web Store/, /Chrome Web Store/, /Chrome Web Store/],
  'Translation models': [/modèles de traduction/, /translation models/, /modelos de traducción/],
  'Page summary by a local model': [/Ollama/, /Ollama/, /Ollama/],
  'Synchronization with your own iPhone': [/iPhone/, /iPhone/, /iPhone/],
  'Synchronization between your Macs through a folder': [/dossier que vous choisissez/, /folder you choose/, /carpeta que tú eliges/],
  'Search engine of a site': [/moteur de recherche d’un site/, /site’s search engine/, /buscador de un sitio/],
  'Watched pages': [/pages surveillées/, /watched pages/, /páginas vigiladas/],
  'Live folders': [/dossiers en direct/, /live folders/, /carpetas en vivo/],
  'Interrupted downloads': [/reprise d’un téléchargement/, /resuming a download/, /reanudación de una descarga/],
  'Markdown export with the images': [/export Markdown/, /Markdown export/, /exportación a Markdown/],
  'Proxy test': [/test du proxy/, /proxy test/, /prueba del proxy/],
  'Proxy of a VPN extension': [/proxy d’une extension VPN/, /proxy of a VPN extension/, /proxy de una extensión VPN/],
  'Encrypted DNS (DoH)': [/DNS chiffré/, /encrypted DNS/, /DNS cifrado/],
  'Widevine and the component updater, DRM variant only': [/Widevine/, /Widevine/, /Widevine/],
  'Spelling dictionaries': [/dictionnaires d’orthographe/, /spelling dictionaries/, /diccionarios ortográficos/]
}
// Nothing leaves through Lucium: macOS does the translation itself.
const NOT_A_CONNECTION = ['Translation by macOS']

const rows = (): string[] => {
  const readme = readFileSync(join(__dirname, '../../README.md'), 'utf8')
  // The desktop table only: the iOS one has its own heading further down.
  const desktop = readme.slice(0, readme.indexOf('### Connections of the iOS version'))
  return [...desktop.matchAll(/^\| \*\*(.+?)\*\*/gm)].map((match) => match[1]!)
}

const KEYS = ['menu-actions.lucium-n-a-ni-compte-ni-synchronisation-ni', 'menu-actions.sans-action-de-votre-part-partent-du-reseau', 'menu-actions.a-votre-demande-seulement-le-chrome-web-store'] as const
const dialog = (catalogue: Record<string, string>): string => KEYS.map((key) => catalogue[key]).join('\n')

describe('the privacy dialog of the application', () => {
  it('names every connection of the table of the README, in the three languages', () => {
    const texts = [FR, EN, ES].map((catalogue) => dialog(catalogue as Record<string, string>))
    for (const row of rows().filter((title) => !NOT_A_CONNECTION.includes(title))) {
      const mention = MENTIONS[row]
      expect(mention, `the row "${row}" has no mention in the privacy dialog`).toBeDefined()
      mention!.forEach((pattern, language) => expect(texts[language], `${row} (${['fr', 'en', 'es'][language]})`).toMatch(pattern))
    }
  })

  it('does not announce search suggestions among what leaves without any action: they are off by default', () => {
    for (const catalogue of [FR, EN, ES]) expect((catalogue as Record<string, string>)[KEYS[1]]).not.toMatch(/suggestions de recherche|search suggestions|sugerencias de búsqueda/)
  })
})
