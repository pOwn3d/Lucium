// @vitest-environment happy-dom
// The row of a folder of the sidebar, rendered to markup: a folder marked « Ne jamais réveiller automatiquement » carries a moon, with its words, so that
// it can be told from the others at a glance.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Folder } from '@shared/model'
import { setLanguage, t } from '@shared/i18n'
import { mount } from './dom.test-support'
import { FolderBlock, SidebarUiContext, type SidebarUi } from './SidebarRows'
import { frenchSpaces } from '@shared/french-typography'

beforeEach(() => {
  ;(globalThis as { window?: unknown }).window = { lucium: { dispatch: vi.fn() } }
  setLanguage('fr')
})

const ui: SidebarUi = {
  selected: new Set(),
  dragging: new Set(),
  mark: null,
  developerHosts: [],
  containers: [],
  badges: false,
  clickRow: () => undefined,
  menuRow: () => undefined,
  dragStartRow: () => undefined,
  dragStartFolder: () => undefined,
  dragEnd: () => undefined,
  clearSelection: () => undefined,
  hoverStart: () => undefined,
  hoverEnd: () => undefined
}

const markup = (folder: Folder, count?: number, failure?: string): string =>
  renderToStaticMarkup(createElement(SidebarUiContext.Provider, { value: ui }, createElement(FolderBlock, { folder, first: true, children: null, ...(count === undefined ? {} : { count }), ...(failure === undefined ? {} : { failure }) })))
const base: Folder = { id: 'f1', spaceId: 's1', name: 'Anciens sites', collapsed: true }

describe('the number of links of a folder', () => {
  it('is written at the end of a closed row as a bare digit, and said as a sentence to a screen reader whether the folder is open or closed', () => {
    for (const collapsed of [true, false]) {
      const html = markup({ ...base, collapsed }, 12)
      expect(html.includes('<span class="folder-count" aria-hidden="true">12</span>'), String(collapsed)).toBe(collapsed)
      expect(html, String(collapsed)).toContain('<span class="folder-count-words">12 liens</span>')
      // After the name, so that the row reads « Anciens sites, 12 liens »; then the chevron.
      expect(html.indexOf('folder-name'), String(collapsed)).toBeLessThan(html.indexOf('folder-count'))
      expect(html.indexOf('folder-count-words'), String(collapsed)).toBeLessThan(html.indexOf('folder-chevron'))
    }
  })

  it('is said in the singular for one link, and an empty folder writes no « 0 » (spec § 20.7)', () => {
    expect(markup(base, 1)).toContain('<span class="folder-count-words">1 lien</span>')
    expect(markup(base, 0)).not.toContain('folder-count')
  })

  it('is said in English and in Spanish, with the one / other forms of each', () => {
    setLanguage('en')
    expect(markup(base, 1)).toContain('<span class="folder-count-words">1 link</span>')
    expect(markup(base, 3)).toContain('<span class="folder-count-words">3 links</span>')
    setLanguage('es')
    expect(markup(base, 1)).toContain('<span class="folder-count-words">1 enlace</span>')
    expect(markup(base, 3)).toContain('<span class="folder-count-words">3 enlaces</span>')
  })

  it('is not written when the row is given no count', () => {
    expect(markup(base)).not.toContain('folder-count')
  })
})

describe('the row of a folder', () => {
  it('carries a moon with its words when the folder is never woken by itself', () => {
    const html = markup({ ...base, noWake: true })
    expect(html).toContain('class="folder-asleep"')
    expect(html).toContain(frenchSpaces('title="Dossier endormi : ses onglets ne sont jamais réveillés automatiquement"'))
    expect(html).toContain('role="img"')
  })

  it('carries none for an ordinary folder', () => {
    expect(markup(base)).not.toContain('folder-asleep')
  })
})

describe('a live folder in error (§ 13)', () => {
  it('wears the `!` badge on its icon and the word « Erreur » at the end of the row, the cause in the tooltip and the name of the word', () => {
    const html = markup(base, 3, 'adresse non prise en charge')
    expect(html).toContain('<span class="folder-error-dot" aria-hidden="true">!</span>')
    expect(html).toContain(frenchSpaces('title="Lecture impossible : adresse non prise en charge"'))
    expect(html).toContain(frenchSpaces('aria-label="Erreur : adresse non prise en charge"'))
    expect(html).toContain('>Erreur</span>')
    // After the name, before the count, so that the row reads « Anciens sites, Erreur, 3 liens ».
    expect(html.indexOf('folder-name')).toBeLessThan(html.indexOf('class="folder-error"'))
    expect(html.indexOf('class="folder-error"')).toBeLessThan(html.indexOf('class="folder-count"'))
  })

  it('is told in English and in Spanish', () => {
    setLanguage('en')
    expect(markup(base, undefined, 'x')).toContain('>Error</span>')
    setLanguage('es')
    expect(markup(base, undefined, 'x')).toContain('>Error</span>')
  })

  it('wears nothing when the last look worked', () => {
    const html = markup(base, 3)
    expect(html).not.toContain('folder-error')
  })
})

describe('the icon of a folder row', () => {
  it('is the folder drawing, closed or open, when the folder has no emoji', () => {
    expect(markup(base)).toContain('class="folder-glyph"')
    expect(markup({ ...base, collapsed: false })).toContain('class="folder-glyph open"')
    expect(markup(base)).not.toContain('folder-emoji')
  })

  it('is the emoji of the folder in place of the drawing, whether the folder is open or closed', () => {
    for (const collapsed of [true, false]) {
      const html = markup({ ...base, collapsed, icon: '📚' })
      expect(html, String(collapsed)).toContain('<span class="folder-emoji" aria-hidden="true">📚</span>')
      expect(html, String(collapsed)).not.toContain('folder-glyph')
    }
  })

  it('leaves the name of the row to the folder, and its state to aria-expanded: the emoji is decoration', () => {
    const html = markup({ ...base, collapsed: false, icon: '📚' })
    expect(html).toContain('aria-expanded="true"')
    expect(html).toContain('<span class="folder-name">Anciens sites</span>')
    expect(markup({ ...base, collapsed: true, icon: '📚' })).toContain('aria-expanded="false"')
  })

  it('carries the moon of a sleeping folder as well as its emoji', () => {
    const html = markup({ ...base, noWake: true, icon: '🌙' })
    expect(html).toContain('folder-emoji')
    expect(html).toContain('class="folder-asleep"')
  })
})

describe('renaming in place (planche A13)', () => {
  it('writes the keys under the field and names them as its description', () => {
    const mounted = mount(createElement(SidebarUiContext.Provider, { value: ui }, createElement(FolderBlock, { folder: base, first: true, children: null, autoEdit: true })))
    const field = mounted.container.querySelector('.folder-input')!
    const help = mounted.container.querySelector('.rename-help')!
    expect(help.textContent).toBe(t('sidebar.aide-renommer-dossier'))
    expect(field.getAttribute('aria-describedby')).toBe(help.id)
    mounted.unmount()
  })
})

describe('the card of the tabs of a folder, from its row', () => {
  const started = vi.fn()
  const withCard: SidebarUi = { ...ui, folderHoverStart: started }
  afterEach(() => {
    started.mockClear()
    vi.restoreAllMocks()
  })
  const draw = (folder: Folder) => {
    const mounted = mount(createElement(SidebarUiContext.Provider, { value: withCard }, createElement(FolderBlock, { folder, first: true, children: null })))
    return { mounted, button: mounted.container.querySelector<HTMLButtonElement>('button.folder-title')! }
  }
  const pointer = (button: HTMLElement): void => act(() => void button.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body })))
  const focus = (button: HTMLElement, visible: boolean): void => {
    vi.spyOn(button, 'matches').mockImplementation((selector) => selector === ':focus-visible' && visible)
    act(() => void button.dispatchEvent(new FocusEvent('focusin', { bubbles: true })))
  }

  it('starts for a pointer that enters a closed folder, to wait (now = false)', () => {
    const { mounted, button } = draw(base)
    pointer(button)
    expect(started).toHaveBeenCalledTimes(1)
    expect(started).toHaveBeenCalledWith(base, button, false)
    mounted.unmount()
  })

  it('starts at once for the keyboard focus of a closed folder (now = true), and not for a focus the pointer gave', () => {
    const { mounted, button } = draw(base)
    focus(button, false)
    expect(started).not.toHaveBeenCalled()
    focus(button, true)
    expect(started).toHaveBeenCalledTimes(1)
    expect(started).toHaveBeenCalledWith(base, button, true)
    mounted.unmount()
  })

  it('does nothing for an open folder, whose tabs are in view: no pointer, no focus', () => {
    const { mounted, button } = draw({ ...base, collapsed: false })
    pointer(button)
    focus(button, true)
    expect(started).not.toHaveBeenCalled()
    mounted.unmount()
  })
})
