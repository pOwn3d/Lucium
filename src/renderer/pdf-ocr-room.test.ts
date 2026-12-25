// The banner and the panel of a scanned PDF, without a window: the markup for what is shown, the element tree for what a click does.

import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { PdfOcrState } from '@shared/pdf-ocr'

// Stubbed only while a component is called as a function (`hooks.stubbed`); the markup tests keep the hooks of React.
const hooks = vi.hoisted(() => ({ stubbed: false, set: vi.fn(), action: vi.fn() }))
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    useState: (initial: unknown) => (hooks.stubbed ? [initial, hooks.set] : actual.useState(initial))
  }
})
vi.mock('./api', () => ({ api: () => ({ pdfOcrAction: hooks.action }) }))

import { PdfOcrBanner, PdfOcrPanel } from './PdfOcrRoom'

type Props = { children?: ReactNode; onClick?: () => void; onChange?: (value: string) => void; id?: string; label?: string }

/** Every element of a tree, as its props: nothing is rendered below the component that was called. */
function propsOf(node: ReactNode): Props[] {
  if (Array.isArray(node)) return node.flatMap(propsOf)
  if (!node || typeof node !== 'object' || !('props' in node)) return []
  const props = node.props as Props
  return [props, ...propsOf(props.children)]
}
/** A button that carries only an icon, found by its name. */
const labelled = (tree: ReactNode, label: string): void => {
  const found = propsOf(tree).find((props) => props.onClick && props.label === label)
  expect(found, label).toBeDefined()
  found!.onClick!()
}
const click = (tree: ReactNode, label: string): void => {
  const found = propsOf(tree).find((props) => props.onClick && [props.children].flat().join('') === label)
  expect(found, label).toBeDefined()
  found!.onClick!()
}

beforeEach(() => {
  vi.clearAllMocks()
  hooks.stubbed = false
})

const banner = (state: PdfOcrState): string => {
  setLanguage('en')
  return renderToStaticMarkup(createElement(PdfOcrBanner, { state, run: () => undefined }))
}
/** The accessible name of each button: its aria-label, else its text. */
const names = (markup: string): string[] => [...markup.matchAll(/<button([^>]*)>(.*?)<\/button>/g)].map((found) => /aria-label="([^"]*)"/.exec(found[1]!)?.[1] ?? found[2]!.replace(/<[^>]+>/g, ''))
const buttons = (markup: string): string[] => [...markup.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((found) => found[1]!.replace(/<[^>]+>/g, ''))

describe('the banner of a scanned PDF', () => {
  it('proposes to read, then offers only to stop while it reads', () => {
    expect(names(banner({ step: 'offer', pages: 4 }))).toEqual(['More actions', 'Close', 'Recognize the text'])
    const reading = banner({ step: 'reading', pages: 4, page: 2 })
    expect(reading).toContain('Page 2 of 4')
    expect(names(reading)).toEqual(['Stop'])
  })

  it('only closes for a document that cannot be read', () => {
    for (const reason of ['locked', 'invalid', 'too-large'] as const) expect(names(banner({ step: 'impossible', pages: 0, reason }))).toEqual(['Close'])
    expect(new Set((['locked', 'invalid', 'too-large'] as const).map((reason) => banner({ step: 'impossible', pages: 0, reason }))).size).toBe(3)
  })

  it('says why there is no text', () => {
    expect(banner({ step: 'failed', pages: 1, reason: 'empty' })).not.toBe(banner({ step: 'failed', pages: 1, reason: 'failed' }))
  })
})

describe('the panel of the recognized text', () => {
  const panel = (unclear: number[]): string => {
    setLanguage('en')
    return renderToStaticMarkup(createElement(PdfOcrPanel, { tabId: 't', pages: 2, text: { pages: ['first', 'second'], unclear, language: 'en' } }))
  }

  it('shows the first page and its ways to copy', () => {
    const markup = panel([])
    expect(markup).toContain('>first</pre>')
    expect(buttons(markup)).toEqual(expect.arrayContaining(['Copy all', 'Copy page 1']))
    expect(markup).not.toContain('pdf-ocr-unclear')
  })

})

describe('a pane of a split view', () => {
  const done: PdfOcrState = { step: 'done', pages: 3 }
  const text = { pages: ['first', 'second', 'third'], unclear: [3], language: 'en' }
  const draw = (state: PdfOcrState, narrow: boolean, unclear: number[] = []): string => {
    setLanguage('en')
    return renderToStaticMarkup(createElement(PdfOcrBanner, { state, narrow, unclear, run: () => undefined }))
  }

  it('asks its question on a site, and says nothing is read before the click', () => {
    const shown = draw({ step: 'offer', pages: 0 }, true)
    expect(shown).toContain(t('pdf-ocr.site-titre'))
    expect(shown).toContain('pdf-ocr-banner lu narrow')
  })

  it('shows a progress bar where the offer was, never a sheet', () => {
    expect(draw({ step: 'reading', pages: 4, page: 2 }, true)).toMatch(/<progress[^>]*max="4"[^>]*value="2"|<progress[^>]*value="2"[^>]*max="4"/)
  })

  it('once read, switches between the PDF and its text when narrow, and warns of a page under the switch', () => {
    const narrow = draw(done, true, [3])
    expect(narrow).toContain('role="radiogroup"')
    expect(narrow).toContain('>PDF<')
    expect(narrow).toContain(t('pdf-ocr.voir-la-page', { page: 3 }))
    const wide = draw(done, false, [3])
    expect(wide).not.toContain('radiogroup')
    expect(wide).toContain(t('pdf-ocr.peu-lisible', { page: 3 }))
    expect(draw(done, false)).toBe('')
  })

  it('lists every page in the narrow panel, with the copy of the one shown and no save button', () => {
    setLanguage('en')
    const shown = renderToStaticMarkup(createElement(PdfOcrPanel, { tabId: 't', pages: 3, text, narrow: true }))
    for (const page of text.pages) expect(shown).toContain(`>${page}</pre>`)
    expect(buttons(shown)).toEqual(expect.arrayContaining(['Copy all', 'Copy page 1']))
    expect(shown).not.toContain(t('pdf-ocr.enregistrer'))
  })
})

describe('the clicks of a scanned PDF', () => {
  beforeEach(() => {
    setLanguage('en')
    hooks.stubbed = true
  })

  it('send from the banner the action of the button', () => {
    const run = vi.fn()
    const draw = (state: PdfOcrState): ReactNode => PdfOcrBanner({ state, run })
    click(draw({ step: 'offer', pages: 4 }), t('pdf-ocr.reconnaitre'))
    labelled(draw({ step: 'offer', pages: 4 }), t('toolbar.autres-actions'))
    labelled(draw({ step: 'offer', pages: 4 }), t('pdf-ocr.fermer'))
    click(draw({ step: 'reading', pages: 4, page: 2 }), t('pdf-ocr.arreter'))
    click(draw({ step: 'confirm', pages: 60 }), t('confirm-box.annuler'))
    labelled(draw({ step: 'impossible', pages: 0, reason: 'locked' }), t('pdf-ocr.fermer'))
    expect(run.mock.calls.flat()).toEqual(['start', 'menu', 'dismiss', 'stop', 'stop', 'dismiss'])
  })

  it('send from the panel the action of the button, for its tab', () => {
    const tree = PdfOcrPanel({ tabId: 't', pages: 2, text: { pages: ['first', 'second'], unclear: [], language: 'en' } })
    for (const key of ['pdf-ocr.fermer', 'pdf-ocr.copier-tout', 'pdf-ocr.enregistrer'] as const) click(tree, t(key))
    click(tree, t('pdf-ocr.copier-la-page', { page: 1 }))
    propsOf(tree).find((props) => props.id === 'pdf-ocr-language')!.onChange!('es')
    expect(hooks.action.mock.calls).toEqual([
      ['t', 'dismiss', undefined],
      ['t', 'copy-all', undefined],
      ['t', 'save', undefined],
      ['t', 'copy-page', 1],
      ['t', 'start', 'es']
    ])
  })

  it('change the page shown, without asking anything of the main process', () => {
    const tree = PdfOcrPanel({ tabId: 't', pages: 2, text: { pages: ['first', 'second'], unclear: [], language: 'en' } })
    propsOf(tree).find((props) => props.id === 'pdf-ocr-page')!.onChange!('2')
    expect(hooks.set.mock.calls).toEqual([[2]])
    expect(hooks.action).not.toHaveBeenCalled()
  })
})

describe('what the other systems cannot do', () => {
  it('says why in the banner, with no button that would do nothing', () => {
    for (const [reason, key] of [['no-engine', 'pdf-ocr.moteur-absent'], ['no-windows-ocr', 'pdf-ocr.moteur-windows-absent'], ['not-kept', 'pdf-ocr.non-garde']] as const) {
      const shown = banner({ step: 'impossible', pages: 0, reason })
      expect(shown).toContain(t(key))
      expect(shown).not.toContain(t('pdf-ocr.reconnaitre'))
    }
    expect(banner({ step: 'failed', pages: 1, reason: 'no-language' })).toContain(t('pdf-ocr.sans-langue'))
    expect(banner({ step: 'failed', pages: 1, reason: 'no-language-data' })).toContain(t('browser.image-tesseract-sans-langue'))
  })

  it('says that no copy is made, in place of the button', () => {
    setLanguage('en')
    const text = { pages: ['one'], unclear: [], language: 'en' }
    const shown = renderToStaticMarkup(createElement(PdfOcrPanel, { tabId: 't', pages: 1, text, noCopy: true }))
    expect(shown).toContain(t('pdf-ocr.copie-absente'))
    expect(shown).not.toContain(t('pdf-ocr.enregistrer'))
  })
})

describe('a PDF of a site, read at the click only', () => {
  it('is offered without saying it is a picture', () => {
    const shown = banner({ step: 'offer', pages: 0 })
    expect(shown).toContain(t('pdf-ocr.site'))
    expect(shown).not.toContain(t('pdf-ocr.c-est-une-image'))
    expect(shown).toContain(t('pdf-ocr.reconnaitre'))
  })

  it('names no page while it is being looked at, and says when it already has its text', () => {
    const looking = banner({ step: 'reading', pages: 0 })
    expect(looking).toContain(t('pdf-ocr.reconnaissance'))
    expect(looking).not.toContain(t('pdf-ocr.avancement', { page: 1, pages: 0 }))
    expect(banner({ step: 'impossible', pages: 0, reason: 'has-text' })).toContain(t('pdf-ocr.deja-texte'))
  })
})
