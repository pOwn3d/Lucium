// The ring of the resources at the foot of the sidebar and its panel (ResourcePanel.tsx), drawn to markup with the real components (no window),
// and the motion of the panel as its stylesheet says it.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { DEFAULT_SECTIONS, warningShown, type ResourceSections } from '@shared/resource-sections'
import { memoryGauge, type ReleasePreview, type ResourceReport, type ResourceTab } from '@shared/resources'
import { contrastRatio } from '@shared/contrast'
import panelCss from './resource-panel.css?raw'
import stylesCss from './styles.css?raw'
import tokensCss from './tokens.css?raw'
import sidebarSource from './Sidebar.tsx?raw'

const holder = vi.hoisted(() => ({ calls: [] as unknown[], fails: false }))
vi.mock('./api', () => ({
  api: () => ({
    resourcePanel: (open: boolean) => holder.calls.push(open),
    onResources: () => () => undefined,
    resourceAction: () => (holder.fails ? Promise.reject(new Error('the window is gone')) : Promise.resolve({ released: { level: 'medium', slept: 3, refused: { unsent: 0, confirm: 0, other: 0, slow: 0 } } }))
  })
}))

import { FooterResources, ReleaseLevels, ResourcePanelBody, ResourceRow, ask } from './ResourcePanel'
import { elementsOf } from './render.test-support'
import { frenchSpaces } from '@shared/french-typography'

const GB = 1024
const tab = (tabId: string, memoryMb: number, cpu: number, extra: Partial<ResourceTab> = {}): ResourceTab => ({ tabId, name: tabId, url: `https://${tabId.toLowerCase()}.example/`, memoryMb, cpu, ...extra })
const levels = (patch: Partial<Record<ReleasePreview['level'], Partial<ReleasePreview>>> = {}): ReleasePreview[] => [
  { level: 'low', count: 4, memoryMb: 600, cpu: 1, siteTabs: 0, ...patch.low },
  { level: 'medium', count: 12, memoryMb: 2150, cpu: 3, siteTabs: 0, ...patch.medium },
  { level: 'high', count: 35, memoryMb: 4900, cpu: 5, siteTabs: 20, ...patch.high }
]
const buttons = (markup: string): string[] => markup.match(/<button[^>]*class="rp-level[^"]*"[^>]*>.*?<\/button>/g) ?? []
const release = (props: Partial<Parameters<typeof ReleaseLevels>[0]> = {}): string => renderToStaticMarkup(createElement(ReleaseLevels, { levels: levels(), running: null, onRelease: () => undefined, ...props }))
const OTHERS = { count: 38, memoryMb: 6338, cpu: 24.8, gpuMemoryMb: 1280, gpuCpu: 30, tabCount: 31, tabMemoryMb: 4096 }
const report = (patch: Partial<ResourceReport> = {}): ResourceReport => {
  const tabs = [tab('Twitch', 584, 7.4), tab('Perso', 278, 0.2, { where: 'Travail', pinned: true }), tab('Home', 1300, 1, { shared: true })]
  return {
    memoryMb: 8500,
    cpu: 33.4,
    gauge: memoryGauge(8.3 * GB, 16 * GB, 1),
    tabs,
    others: OTHERS,
    byCpu: { tabs: [tabs[0]!, tabs[2]!, tabs[1]!], others: OTHERS },
    more: { tabs, others: OTHERS },
    byCpuMore: { tabs: [tabs[0]!, tabs[2]!, tabs[1]!], others: OTHERS },
    levels: levels(),
    ...patch
  }
}
const body = (patch: Partial<Parameters<typeof ResourcePanelBody>[0]> = {}): string =>
  renderToStaticMarkup(createElement(ResourcePanelBody, { report: report(), notice: '', onShow: () => undefined, onSleep: () => undefined, onClose: () => undefined, onRelease: () => undefined, onTaskManager: () => undefined, ...patch }))

beforeEach(() => {
  vi.stubGlobal('navigator', { hardwareConcurrency: 14 })
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }) })
  setLanguage('fr')
  holder.calls.length = 0
  holder.fails = false
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the ring at the foot of the sidebar', () => {
  const ring = (props: Partial<Parameters<typeof FooterResources>[0]> = {}): string =>
    renderToStaticMarkup(createElement(FooterResources, { enabled: true, gauge: memoryGauge(8.3 * GB, 16 * GB, 1), shown: true, forceReduceMotion: false, ...props }))

  it('is not drawn at all with its setting off', () => {
    expect(ring({ enabled: false })).toBe('')
  })

  it('fills with the share of the memory, says the figures in its tooltip, and says its level: very high past half', () => {
    const markup = ring()
    expect(markup).toContain('style="--p:52"')
    expect(markup).toMatch(/class="footer-side rg-gauge very-high /)
    expect(markup).toContain(frenchSpaces('data-tip="Lucium utilise 52 % de la mémoire : 8,3 Go sur 16 Go · très élevé"'))
    expect(markup).toContain('aria-haspopup="dialog"')
    expect(markup).toContain('aria-expanded="false"')
    expect(ring({ gauge: memoryGauge(2 * GB, 16 * GB, 1) })).toMatch(/rg-gauge normal/)
    expect(ring({ gauge: memoryGauge(2 * GB, 16 * GB, 2) })).toMatch(/rg-gauge high/)
  })

  it('is closed at first: no panel, so nothing asks the main process for figures', () => {
    const markup = ring()
    expect(markup).not.toContain('rp-panel')
    expect(holder.calls).toEqual([])
  })

  it('has a name before its first reading', () => {
    expect(ring({ gauge: undefined })).toContain('aria-label="Ressources du navigateur"')
  })

  it('is mounted in the footer of the sidebar right after « Téléchargements », never in a private window', () => {
    expect(sidebarSource).toMatch(/<FooterDownloads[\s\S]*?\/>\s*\{\/\*[^*]*\*\/\}\s*\{!snapshot\.private && \(\s*<FooterResources enabled=\{state\.settings\.resourceGauge\}/)
  })
})

describe('the panel', () => {
  it('gives the totals, the share of the Mac’s memory and the heaviest tabs with their figures', () => {
    const markup = body()
    // The share in words with its level, then the figures: the ring's colour is never the only signal.
    expect(markup).toContain(frenchSpaces('<b>Lucium : 52 % de la mémoire</b>'))
    expect(markup).toContain(frenchSpaces('8,3 Go sur les 16 Go du Mac · très élevé'))
    expect(markup).toContain(frenchSpaces('2,4 % du processeur'))
    expect(markup).toContain('role="meter"')
    expect(markup).toContain('aria-valuenow="52"')
    expect(markup.match(/class="rp-row"/g)).toHaveLength(3)
    expect(markup).toContain(frenchSpaces('<span>584 Mo</span><span>0,5 %</span>'))
  })

  it('says it is measuring before the first figures, and that no tab is awake when none is', () => {
    expect(body({ report: null })).toContain('Mesure…')
    expect(body({ report: report({ tabs: [] }) })).toContain('Aucun onglet éveillé')
  })

  it('says what the last button did, to a screen reader too', () => {
    expect(body({ notice: '2 onglets mis en veille' })).toContain('<p class="rp-notice" role="status" aria-live="polite">2 onglets mis en veille</p>')
  })
})

describe('what the rows leave out and the ranking', () => {
  it('adds a row « Autres processus » that holds what the rows do not (the figures that make the total), with the graphic process on its own line', () => {
    const markup = body()
    const others = markup.slice(markup.indexOf('class="rp-others"'))
    expect(others).toContain('Autres processus')
    expect(others).toContain(frenchSpaces('Graphique, interface, onglets non listés · 38 processus'))
    expect(others).toContain(frenchSpaces('Dont processeur graphique : 1,3 Go · 2,1 %'))
    expect(others).toContain(frenchSpaces('Dont 31 autres onglets éveillés : 4 Go'))
    expect(others).toContain(frenchSpaces('<span>6,2 Go</span><span>1,8 %</span>'))
    // It is not a row of a tab: no button, and not counted among the rows the arrow keys walk.
    expect(markup.match(/class="rp-row"/g)).toHaveLength(3)
    // Its only button folds it.
    expect(others.slice(0, others.indexOf('</div>')).match(/<button/g)).toHaveLength(1)
  })

  it('leaves out the line of the graphic process when it is not among the others, and shows nothing before the first figures', () => {
    expect(body({ report: report({ others: { ...OTHERS, gpuMemoryMb: 0, gpuCpu: 0 } }) })).not.toContain('Dont processeur graphique')
    expect(body({ report: null })).not.toContain('rp-others')
  })

  it('offers « Mémoire » and « Processeur », the ranking of the rows being the one pressed', () => {
    const markup = body({ onSort: () => undefined })
    expect(markup).toContain('role="radiogroup" aria-label="Trier par"')
    expect(markup).toContain('aria-checked="true" tabindex="0">Mémoire</button>')
    expect(markup).toContain('aria-checked="false" tabindex="-1">Processeur</button>')
    expect(body({ onSort: () => undefined, sort: 'cpu' })).toContain('aria-checked="true" tabindex="0">Processeur</button>')
  })

  it('draws the rows of the chosen ranking, and names the list for a screen reader', () => {
    const names = (markup: string): string[] => [...markup.matchAll(/<span class="rp-name">([^<]*)<\/span>/g)].map((m) => m[1]!).filter((name) => name !== 'Autres processus')
    expect(names(body())).toEqual(['Twitch', 'Perso', 'Home'])
    const byCpu = body({ sort: 'cpu' })
    expect(names(byCpu)).toEqual(['Twitch', 'Home', 'Perso'])
    expect(byCpu).toContain('aria-label="Onglets qui utilisent le plus le processeur"')
    expect(body()).toContain('aria-label="Onglets qui consomment le plus"')
  })

  it('is written in English too', () => {
    setLanguage('en')
    const markup = body({ onSort: () => undefined })
    expect(markup).toContain('Other processes')
    expect(markup).toContain('Graphics, interface, tabs not listed · 38 processes')
    expect(markup).toContain('Of which graphics process: 1.3 GB · 2.1%')
    expect(markup).toContain('aria-label="Sort by"')
  })
})

describe('« Libérer maintenant »', () => {
  const release = (props: Partial<Parameters<typeof ReleaseLevels>[0]> = {}): string => renderToStaticMarkup(createElement(ReleaseLevels, { levels: levels(), running: null, onRelease: () => undefined, ...props }))
  const buttons = (markup: string): string[] => markup.match(/<button[^>]*class="rp-level[^"]*"[^>]*>.*?<\/button>/g) ?? []

  it('has three buttons, Faible, Moyen and Fort, each with what it takes and how much it frees', () => {
    const markup = release()
    const found = buttons(markup)
    expect(found).toHaveLength(3)
    expect(found[0]).toContain(frenchSpaces('<b>Faible</b><span>Cachés depuis 10 min ou plus</span>'))
    expect(found[0]).toContain(frenchSpaces('4 onglets · ≈ 600 Mo'))
    expect(found[1]).toContain('<b>Moyen</b>')
    expect(found[1]).toContain(frenchSpaces('12 onglets · ≈ 2,1 Go'))
    expect(found[2]).toContain('<b>Fort</b><span>Aussi les épinglés et les sites gardés éveillés</span>')
    expect(found[2]).toContain(frenchSpaces('35 onglets · ≈ 4,8 Go'))
    expect(markup).toContain('role="group"')
    expect(markup).toContain('aria-labelledby="rp-release-title"')
  })

  it('says in full what the strongest one costs, on screen and tied to its button, and what is always spared', () => {
    const shown = release({ details: true })
    expect(shown).toContain(frenchSpaces('<p id="rp-release-warn" class="rp-warn">Dont 20 onglets de sites gardés éveillés : plus de notifications jusqu’à leur réveil.</p>'))
    expect(buttons(shown)[2]).toContain('aria-describedby="rp-release-warn"')
    expect(buttons(shown)[0]).not.toContain('aria-describedby')
    expect(shown).toContain(frenchSpaces('<p id="rp-release-details" class="rp-protected">Toujours épargnés : l’onglet affiché, le son'))
    expect(shown).toContain('Ne jamais mettre cet onglet en veille')
    // Without a tab of a kept site, nothing to warn about.
    expect(release({ levels: levels({ high: { siteTabs: 0 } }) })).not.toContain('rp-warn')
    expect(release({ levels: levels({ high: { siteTabs: 1 } }) })).toContain(frenchSpaces('Dont 1 onglet d’un site gardé éveillé : plus de notifications jusqu’à son réveil.'))
  })

  it('names the memory only when some would really go (a process another tab keeps frees nothing)', () => {
    const markup = release({ levels: levels({ low: { count: 1, memoryMb: 0 } }) })
    expect(buttons(markup)[0]).toContain('<span class="rp-level-figures">1 onglet</span>')
  })

  it('greys a strength with nothing to take, and says so for all three when every tab is shown or protected', () => {
    const some = release({ levels: levels({ low: { count: 0, memoryMb: 0 } }) })
    expect(buttons(some)[0]).toMatch(/disabled=""/)
    expect(buttons(some)[0]).toContain('Aucun onglet')
    expect(buttons(some)[1]).not.toMatch(/disabled=""/)
    expect(some).not.toContain('rp-empty')
    const none = release({ levels: levels({ low: { count: 0 }, medium: { count: 0 }, high: { count: 0, siteTabs: 0 } }) })
    expect(buttons(none).every((button) => /disabled=""/.test(button))).toBe(true)
    expect(none).toContain(frenchSpaces('Aucun onglet à mettre en veille : ceux qui restent sont affichés ou protégés.'))
  })

  it('waits for the first figures: three buttons that cannot be pressed yet', () => {
    const markup = release({ levels: null })
    expect(buttons(markup).every((button) => /disabled=""/.test(button) && button.includes('Mesure…'))).toBe(true)
    expect(markup).not.toContain('rp-empty')
  })

  it('is marked busy while a run goes, the buttons stay in the tab order (aria-disabled) and the one that runs is marked', () => {
    const markup = release({ running: { level: 'high' } })
    expect(markup).toContain('aria-busy="true"')
    const found = buttons(markup)
    expect(found.every((button) => button.includes('aria-disabled="true"') && !/ disabled=""/.test(button))).toBe(true)
    expect(found[2]).toContain('rp-level running')
    expect(release()).toContain('aria-busy="false"')
  })

  it('asks for the strength of the button, and ignores a click while another run goes', () => {
    const asked: string[] = []
    const found = elementsOf(createElement(ReleaseLevels, { levels: levels(), running: null, onRelease: (preview) => asked.push(preview.level) })).filter((element) => element.props['data-level'] !== undefined)
    ;(found[1]?.props['onClick'] as () => void)()
    ;(found[2]?.props['onClick'] as () => void)()
    expect(asked).toEqual(['medium', 'high'])
    const busy = elementsOf(createElement(ReleaseLevels, { levels: levels(), running: { level: 'low' }, onRelease: (preview) => asked.push(preview.level) })).filter((element) => element.props['data-level'] !== undefined)
    ;(busy[1]?.props['onClick'] as () => void)()
    expect(asked).toHaveLength(2)
  })

  it('offers « Annuler » only while the last run can be taken back', () => {
    expect(body({ undoable: true })).toContain('data-action="resources-undo"')
    expect(body({ undoable: true })).toContain('>Annuler</button>')
    expect(body()).not.toContain('resources-undo')
  })

  it('is written in English too, with the same buttons', () => {
    setLanguage('en')
    const markup = release()
    expect(markup).toContain('<b>Light</b><span>Hidden for 10 min or more</span>')
    expect(markup).toContain('<b>Medium</b>')
    expect(markup).toContain('<b>Strong</b>')
    expect(markup).toContain('12 tabs · ≈ 2.1 GB')
    expect(markup).toContain('Including 20 tabs of kept-awake sites: no notifications until they wake.')
  })
})

describe('the rows under the pointer', () => {
  it('tell the panel when the pointer comes on them and leaves them', () => {
    const said: boolean[] = []
    const list = elementsOf(createElement(ResourcePanelBody, { report: report(), notice: '', onShow: () => undefined, onSleep: () => undefined, onClose: () => undefined, onRelease: () => undefined, onTaskManager: () => undefined, onHold: (held) => said.push(held) })).find((element) => element.props['className'] === 'rp-rows')
    ;(list?.props['onPointerEnter'] as () => void)()
    ;(list?.props['onPointerLeave'] as () => void)()
    expect(said).toEqual([true, false])
  })

  it('keep their places meanwhile: the panel draws the figures through `heldReport`, without the rows it acted on', () => {
    const source = readFileSync(new URL('./ResourcePanel.tsx', import.meta.url), 'utf8')
    expect(source).toContain('act.onResources((next) => setReport((shown) => (held.current ? heldReport(shown, next, acted.current) : next)))')
    expect(source).toContain('onHold={hold}')
    // ☾ and ✕ go through one function, which marks the row it acts on; « these N tabs » marks each of its own.
    expect(source.match(/acted\.current\.add\(tab\.tabId\)/g)).toHaveLength(2)
    expect(source.match(/=> actOn\(tab, row, [12], '(?:sleep|close)'/g)).toHaveLength(2)
  })
})

describe('a row', () => {
  it('takes its figures off under ☾ and ✕, so that nothing is drawn under them', () => {
    const rules = panelCss.replace(/\/\*[\s\S]*?\*\//g, '')
    for (const state of [':hover', ':focus-within']) {
      expect(rules).toMatch(new RegExp(`\\.rp-row${state} \\.rp-num[^{}]*\\{[^}]*visibility: hidden`))
    }
  })

  const row = (t: ResourceTab): string =>
    renderToStaticMarkup(createElement('ul', null, createElement(ResourceRow, { tab: t, row: 0, onShow: () => undefined, onSleep: () => undefined, onClose: () => undefined })))

  it('names its three buttons: show the tab, put it to sleep, close it', () => {
    const markup = row(tab('Twitch', 584, 7.4, { where: 'Fenêtre 2' }))
    expect(markup).toContain(frenchSpaces('aria-label="Afficher « Twitch » · 584 Mo · 0,5 % · Fenêtre 2 · twitch.example"'))
    expect(markup).toContain('<span class="rp-address" title="twitch.example">twitch.example</span>')
    expect(row(tab('Page', 10, 0, { url: 'https://www.example.com/a/b?token=1' }))).toContain('<span class="rp-address" title="example.com/a/b">example.com</span>')
    expect(markup).toContain(frenchSpaces('aria-label="Mettre en veille « Twitch »"'))
    expect(markup).toContain(frenchSpaces('aria-label="Archiver « Twitch »"'))
    expect(markup).toContain('<span class="rp-where">Fenêtre 2</span>')
    expect(markup).toContain('data-col="0"')
    expect(markup).toContain('data-col="2"')
  })

  it('says what ✕ does: a Today tab is archived, an awake pinned one is closed and stays pinned (the sidebar’s cross), in its name and its tooltip alike', () => {
    expect(row(tab('Today', 100, 0))).toContain(frenchSpaces('aria-label="Archiver « Today »" title="Archiver « Today »"'))
    expect(row(tab('Pin', 100, 0, { pinned: true }))).toContain(frenchSpaces('aria-label="Fermer « Pin » et le garder épinglé" title="Fermer « Pin » et le garder épinglé"'))
  })

  it('draws no meter under a row: the figure in MB says the same', () => {
    expect(row(tab('Heavy', 1200, 0))).not.toContain('rp-meter')
    expect(panelCss).not.toContain('rp-meter')
  })

  it('shows the emoji the user gave the tab in place of its favicon, and says a shared process', () => {
    const markup = row(tab('Notes', 100, 0, { icon: '📝', shared: true }))
    expect(markup).toContain('<span class="favicon emoji-icon">📝</span>')
    expect(markup).toContain(frenchSpaces('title="Processus partagé avec un autre onglet : ces chiffres sont ceux du processus"'))
  })
})

describe('a button of the panel', () => {
  it('gives the answer of the main process', async () => {
    expect(await ask({ kind: 'sleep-level', level: 'medium' })).toEqual({ released: { level: 'medium', slept: 3, refused: { unsent: 0, confirm: 0, other: 0, slow: 0 } } })
  })

  it('leaves the panel as it is when its request fails, and says so in the console', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    holder.fails = true
    expect(await ask({ kind: 'close', tabId: 't1' })).toBeNull()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('the action close of the panel failed'), 'the window is gone')
  })
})

describe('the motion of the panel', () => {
  it('rises in about 0.2 s with a spring, moving only its transform and its opacity', () => {
    const rule = /\.sidebar \.rp-panel \{[^}]*\}/.exec(panelCss)![0]
    expect(rule).toMatch(/animation: rp-in 0\.2\ds cubic-bezier\(0\.34, 1\.\d+, 0\.64, 1\)/)
    const frames = /@keyframes rp-in \{([^}]*\}){2}/.exec(panelCss)![0]
    expect([...frames.matchAll(/([a-z-]+):/g)].map((m) => m[1]).filter((p) => p !== 'from' && p !== 'to')).toEqual(['opacity', 'transform', 'opacity', 'transform'])
  })

  it('does not move when the system asks for less motion, nor with the setting', () => {
    expect(panelCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.sidebar \.rp-panel, \.sidebar \.rp-panel\.closing \{ animation: none; \}\s*\}/)
    expect(panelCss).toMatch(/:root\[data-motion='reduce'\] \.sidebar \.rp-panel \{ animation: none; \}/)
  })
})

describe('« Voir plus » of the panel', () => {
  const names = (markup: string): string[] => [...markup.matchAll(/<span class="rp-name">([^<]*)<\/span>/g)].map((m) => m[1]!).filter((name) => name !== 'Autres processus')
  const longer = Array.from({ length: 8 }, (_, i) => tab(`Onglet${i}`, 800 - i * 10, i))
  const withMore = (): ResourceReport => ({ ...report(), tabs: longer.slice(0, 5), more: { tabs: longer, others: { ...OTHERS, count: 30 } } })

  beforeEach(() => setLanguage('fr'))

  it('offers « Voir 3 onglets de plus » when the longer list holds more rows, as a button that says whether it is open and what it opens', () => {
    const markup = body({ report: withMore(), onMore: () => undefined })
    expect(markup).toContain('class="rp-more" aria-expanded="false" aria-controls="resource-panel-rows">Voir 3 onglets de plus</button>')
    expect(markup).toContain('id="resource-panel-rows"')
    expect(names(markup)).toHaveLength(5)
  })

  it('lists up to ten rows, with the others of that list, once opened, and offers « Voir moins »', () => {
    const markup = body({ report: withMore(), more: true, onMore: () => undefined })
    expect(names(markup)).toHaveLength(8)
    expect(markup).toContain('aria-expanded="true"')
    expect(markup).toContain('Voir moins</button>')
    expect(frenchSpaces(markup)).toContain('30 processus')
  })

  it('says nothing when there is nothing to add, and is written in English too', () => {
    expect(body({ onMore: () => undefined })).not.toContain('class="rp-more"')
    expect(body({ report: withMore() })).not.toContain('class="rp-more"')
    setLanguage('en')
    expect(body({ report: withMore(), onMore: () => undefined })).toContain('Show 3 more tabs')
    expect(body({ report: withMore(), more: true, onMore: () => undefined })).toContain('Show fewer')
  })

  it('is a button of the focus order whose focus ring and colors come from the stylesheet tokens', () => {
    expect(panelCss).toMatch(/\.rp-more:focus-visible/)
    expect(panelCss).toMatch(/\.rp-more \{[^}]*min-height: 28px/)
  })
})

describe('the blocks that fold away', () => {
  const folded = (patch: Partial<ResourceSections['open']> = {}, details = false): ResourceSections => ({ open: { ...DEFAULT_SECTIONS.open, ...patch }, details })
  const fold = (markup: string, section: string): string => new RegExp(`<button[^>]*data-section="${section}"[^>]*>`).exec(markup)?.[0] ?? ''

  it('titles each block with a button that says whether it is open and what it opens (aria-expanded follows the state)', () => {
    const open = body({ onSections: () => undefined })
    for (const [section, id] of [['tabs', 'rp-tabs-body'], ['others', 'rp-others-body'], ['release', 'rp-release-body']] as const) {
      expect(fold(open, section)).toContain('aria-expanded="true"')
      expect(fold(open, section)).toContain(`aria-controls="${id}"`)
      expect(open).toContain(`id="${id}"`)
    }
    const closed = body({ onSections: () => undefined, sections: folded({ tabs: false, others: false, release: false }) })
    for (const section of ['tabs', 'others', 'release']) expect(fold(closed, section)).toContain('aria-expanded="false"')
    expect(fold(body({ onSections: () => undefined, sections: folded({ tabs: false }) }), 'others')).toContain('aria-expanded="true"')
  })

  it('folds the list of tabs to one line of summary, with the head, the ring bar and the sort still there, and the other states unchanged', () => {
    const markup = body({ onSort: () => undefined, onSections: () => undefined, sections: folded({ tabs: false }) })
    expect(markup).not.toContain('rp-row')
    expect(markup).toContain(frenchSpaces('3 onglets · 2,1 Go'))
    expect(markup).toContain('class="rp-head"')
    expect(markup).toContain('role="meter"')
    expect(markup).toContain('>Processeur</button>')
    expect(body({ report: report({ tabs: [], more: { tabs: [], others: OTHERS }, byCpu: { tabs: [], others: OTHERS }, byCpuMore: { tabs: [], others: OTHERS } }) })).toContain('Aucun onglet éveillé')
    expect(body({ report: null })).toContain('Mesure…')
    expect(body({ report: null })).not.toContain('data-section="tabs"')
  })

  it('folds « Autres processus » to its name and figures, and « Libérer maintenant » to its title, without losing the result line', () => {
    const markup = body({ notice: 'résultat', onSections: () => undefined, sections: folded({ others: false, release: false }) })
    expect(markup).toMatch(/id="rp-others-body" class="rp-sub-group" hidden=""/)
    expect(markup).toContain(frenchSpaces('<span>6,2 Go</span><span>1,8 %</span>'))
    expect(markup).not.toContain('rp-level')
    expect(markup).toContain('id="rp-release-body" hidden=""')
    expect(markup).toContain('>résultat</p>')
  })

  it('keeps the long texts behind « Détails » (closed by default) without removing them from the page', () => {
    const closed = release()
    expect(closed).toContain('class="rp-details" aria-expanded="false" aria-controls="rp-release-details"')
    expect(closed).toMatch(/id="rp-release-details" class="rp-protected" hidden=""/)
    expect(release({ details: true })).toMatch(/id="rp-release-details" class="rp-protected">/)
  })

  it('never hides the warning of Fort while that strength runs or « Détails » is open, and keeps it for a screen reader otherwise', () => {
    const warn = (markup: string): string => /<p id="rp-release-warn"[^>]*>/.exec(markup)?.[0] ?? ''
    expect(warn(release())).toContain('hidden=""')
    expect(buttons(release())[2]).toContain('aria-describedby="rp-release-warn"')
    expect(warn(release({ running: { level: 'high' } }))).not.toContain('hidden')
    expect(warn(release({ running: { level: 'low' } }))).toContain('hidden=""')
    expect(warn(release({ details: true }))).not.toContain('hidden')
  })

  it('keeps the rule of the warning of Fort: shown with the pointer, the focus, a run or the details (the events are replayed in resource-panel-warning.test.ts)', () => {
    expect(warningShown({ details: false, engaged: true, running: false })).toBe(true)
    expect(warningShown({ details: false, engaged: false, running: false })).toBe(false)
  })

  it('folds or unfolds everything with one button, labelled by what it will do', () => {
    expect(body({ onSort: () => undefined, onSections: () => undefined })).toContain('class="rp-foldall" aria-label="Tout replier" title="Tout replier"')
    expect(body({ onSort: () => undefined, onSections: () => undefined, sections: folded({ tabs: false, others: false, release: false }) })).toContain('class="rp-foldall" aria-label="Tout déplier" title="Tout déplier"')
    expect(body({ onSort: () => undefined })).not.toContain('rp-foldall')
    setLanguage('en')
    expect(body({ onSort: () => undefined, onSections: () => undefined })).toContain('aria-label="Collapse all"')
  })

  it('gives its buttons the focus ring and the hover of the other buttons, with tokens only', () => {
    expect(panelCss).toMatch(/\.rp-fold:focus-visible/)
    expect(panelCss).toMatch(/\.rp-details:focus-visible/)
    expect(panelCss).toMatch(/\.rp-foldall:focus-visible/)
    expect(panelCss).toMatch(/\.rp-fold \{[^}]*min-height: 28px/)
    expect(panelCss).toMatch(/\.rp-release \[hidden\] \{ display: none; \}/)
  })
})

describe('the readability of the panel (graphic designer, 17 Dec)', () => {
  const rule = (selector: string): string => new RegExp(`${selector.replace(/[.[\]()]/g, '\\$&')} \\{[^}]*\\}`).exec(panelCss)?.[0] ?? ''

  it('keeps the text of a card with nothing to free at full strength, on a plain ground', () => {
    const disabled = rule('.sidebar .rp-level:disabled')
    // styles.css fades every disabled button (opacity 0.35): the card has to say 1 itself, or its text drops to 2.3:1 and 2.8:1 in the dark scheme.
    expect(stylesCss).toMatch(/button:disabled \{[^}]*opacity: 0\.35/)
    expect(disabled).toMatch(/opacity: 1;/)
    expect(disabled).toMatch(/background: var\(--surface-2\)/)
    expect(disabled).toMatch(/color: var\(--texte\)/)
    expect(rule('.sidebar .rp-level:disabled .rp-level-text span, .sidebar .rp-level:disabled .rp-level-figures')).toMatch(/color: var\(--texte-2\)/)
  })

  it('measures at least 4.5:1 for the text of a card with nothing to free, in both schemes, on the tokens it takes', () => {
    const tokens = tokensCss.replace(/\/\*[\s\S]*?\*\//g, '')
    const hue = /--hue: (\d+);/.exec(tokens)?.[1] ?? ''
    // A token is `light-dark(<light>, <dark>)`; the one colour that depends on the hue is worked out with the default hue.
    const pair = (name: string): [string, string] => {
      const value = new RegExp(`--${name}: light-dark\\((.+)\\);`).exec(tokens)?.[1]?.replace(/var\(--hue\)/g, hue) ?? ''
      const cut = value.lastIndexOf(', ')
      return [value.slice(0, cut), value.slice(cut + 2)]
    }
    const ground = pair('surface-2')
    for (const [name, minimum] of [['texte', 4.5], ['texte-2', 4.5]] as const) {
      const ink = pair(name)
      for (const scheme of [0, 1]) expect(contrastRatio(ink[scheme]!, ground[scheme]!), `${name} ${scheme ? 'dark' : 'light'}`).toBeGreaterThanOrEqual(minimum)
    }
  })

  it('is up to 320 px wide but never wider than the sidebar that holds it, with a title that wraps and an address on one line', () => {
    // The panel hangs from .sidebar, which is 200 to 280 px wide and clips what leaves it (floating sidebar, native views over the page):
    // a floor of 320 px would be cut off, so the width is capped by the room the sidebar leaves.
    const width = rule('.sidebar .rp-panel').match(/width: ([^;]+);/)?.[1] ?? ''
    expect(width).toBe('min(320px, calc(100% - 2 * var(--e-2)))')
    expect(width).not.toMatch(/max\(/)
    // The title is the reading itself (« Lucium : 3 % de la mémoire »): cut, the figure lost its meaning in a narrow sidebar.
    expect(rule('.sidebar .rp-head b')).not.toMatch(/nowrap|ellipsis/)
    expect(rule('.sidebar .rp-address')).toMatch(/white-space: nowrap/)
    expect(rule('.sidebar .rp-address')).not.toMatch(/line-clamp/)
  })

  it('gives the name of the tab priority over its place, and « Tout replier » the look of a quiet icon button on the right', () => {
    expect(rule('.sidebar .rp-where')).toMatch(/flex: 0 100 auto/)
    expect(rule('.sidebar .rp-foldall')).toMatch(/color: var\(--accent-text\)/)
    expect(rule('.sidebar .rp-foldall')).toMatch(/margin-left: auto/)
    expect(rule('.sidebar .rp-foldall')).toMatch(/width: 28px/)
  })

  it('shows sleep and close only under the pointer or the focus, and keeps them reachable by keyboard', () => {
    expect(panelCss).toMatch(/\.sidebar \.rp-act \{ opacity: 0; \}/)
    expect(panelCss).toMatch(/\.rp-row:hover \.rp-act, \.sidebar \.rp-row:focus-within \.rp-act \{ opacity: 1; \}/)
    expect(panelCss).not.toMatch(/\.rp-act[^{]*\{[^}]*(display: none|visibility: hidden)/)
  })

  it('titles the panel on one line, « Lucium : 52 % de la mémoire », in the three languages', () => {
    const title = (): string => /<b>(Lucium[^<]*)<\/b>/.exec(body())?.[1]?.replace(/[\u00a0\u202f]/g, ' ') ?? ''
    expect(title()).toBe('Lucium : 52 % de la mémoire')
    setLanguage('en')
    expect(title()).toBe('Lucium: 52% of memory')
    setLanguage('es')
    expect(title()).toBe('Lucium: 52 % de la memoria')
  })
})

describe('the button « Enregistrer un relevé »', () => {
  it('is at the foot of the panel with what the file holds under it, waits for the figures, and asks on a press', () => {
    const onSaveState = vi.fn()
    expect(body({ onSaveState })).toMatch(/<button[^>]*data-action="resources-save-state"[^>]*>.*Enregistrer un relevé/)
    expect(body({ onSaveState })).toContain('Contient les domaines des onglets ouverts, pas leurs titres ni leurs adresses.')
    expect(body({ onSaveState, report: null })).toMatch(/<button(?=[^>]*data-action="resources-save-state")(?=[^>]*disabled)[^>]*>/)
    expect(onSaveState).not.toHaveBeenCalled()
  })

  it('says it was saved with a way to the file, or that Downloads cannot be written with another folder', () => {
    const onSaveState = vi.fn()
    expect(body({ onSaveState })).not.toMatch(/resources-reveal-state|resources-save-elsewhere/)
    const saved = body({ onSaveState, saved: true })
    expect(saved).toContain('✓ Relevé enregistré')
    expect(saved).toMatch(/data-action="resources-reveal-state"[^>]*>.*Afficher dans le Finder/)
    expect(body({ onSaveState, saved: true, platform: 'win32' })).not.toContain('Finder')
    const failed = body({ onSaveState, saved: false })
    expect(failed).toContain('Impossible d’écrire dans Téléchargements.')
    expect(failed).toMatch(/data-action="resources-save-elsewhere"[^>]*>.*Choisir un autre dossier…/)
    expect(failed).not.toContain('✓')
  })
})
