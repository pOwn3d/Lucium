// The banner and the panel of a scanned PDF, without a window: the markup for what is shown, the element tree for what a click does.

import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { PdfOcrState } from '@shared/pdf-ocr'

// Stubbed only while a component is called as a function (`hooks.stubbed`); the markup tests keep the hooks of React.
const hooks = vi.hoisted(() => ({ stubbed: false, set: vi.fn(), effect: null as null | (() => void), action: vi.fn(), text: vi.fn() }))
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    useState: (initial: unknown) => (hooks.stubbed ? [initial, hooks.set] : actual.useState(initial)),
    useEffect: (run: () => void, deps?: unknown[]) => {
      if (hooks.stubbed) hooks.effect = run
      else actual.useEffect(run, deps)
    }
  }
})
vi.mock('./api', () => ({ api: () => ({ pdfOcrAction: hooks.action, pdfOcrText: hooks.text }) }))

import { PdfOcrBanner, PdfOcrPanel, PdfOcrRoom } from './PdfOcrRoom'

type Props = { children?: ReactNode; onClick?: () => void; onChange?: (value: string) => void; id?: string }

/** Every element of a tree, as its props: nothing is rendered below the component that was called. */
function propsOf(node: ReactNode): Props[] {
  if (Array.isArray(node)) return node.flatMap(propsOf)
  if (!node || typeof node !== 'object' || !('props' in node)) return []
  const props = node.props as Props
  return [props, ...propsOf(props.children)]
}
const click = (tree: ReactNode, label: string): void => {
  const found = propsOf(tree).find((props) => props.onClick && [props.children].flat().join('') === label)
  expect(found, label).toBeDefined()
  found!.onClick!()
}

beforeEach(() => {
  vi.clearAllMocks()
  hooks.stubbed = false
  hooks.effect = null
})

const banner = (state: PdfOcrState): string => {
  setLanguage('en')
  return renderToStaticMarkup(createElement(PdfOcrBanner, { state, run: () => undefined }))
}
const buttons = (markup: string): string[] => [...markup.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((found) => found[1]!.replace(/<[^>]+>/g, ''))

describe('the banner of a scanned PDF', () => {
  it('proposes to read, then offers only to stop while it reads', () => {
    expect(buttons(banner({ step: 'offer', pages: 4 }))).toEqual(['Don’t offer again', 'Recognize the text'])
    const reading = banner({ step: 'reading', pages: 4, page: 2 })
    expect(reading).toContain('Page 2 of 4')
    expect(buttons(reading)).toEqual(['Stop'])
  })

  it('only closes for a document that cannot be read', () => {
    for (const reason of ['locked', 'invalid', 'too-large'] as const) expect(buttons(banner({ step: 'impossible', pages: 0, reason }))).toEqual(['Close'])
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

  it('warns of a page hard to read, to be seen or passed over', () => {
    expect(buttons(panel([2]))).toEqual(expect.arrayContaining(['Show page 2', 'Continue']))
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
    click(draw({ step: 'offer', pages: 4 }), t('pdf-ocr.ne-plus-proposer'))
    click(draw({ step: 'reading', pages: 4, page: 2 }), t('pdf-ocr.arreter'))
    click(draw({ step: 'confirm', pages: 60 }), t('confirm-box.annuler'))
    click(draw({ step: 'impossible', pages: 0, reason: 'locked' }), t('pdf-ocr.fermer'))
    expect(run.mock.calls.flat()).toEqual(['start', 'dismiss', 'stop', 'stop', 'dismiss'])
  })

  it('send from the panel the action of the button, for its tab', () => {
    const tree = PdfOcrPanel({ tabId: 't', pages: 2, text: { pages: ['first', 'second'], unclear: [2], language: 'en' } })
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

  it('change the page shown, and pass over the warning, without asking anything of the main process', () => {
    const tree = PdfOcrPanel({ tabId: 't', pages: 2, text: { pages: ['first', 'second'], unclear: [2], language: 'en' } })
    click(tree, t('pdf-ocr.voir-la-page', { page: 2 }))
    propsOf(tree).find((props) => props.id === 'pdf-ocr-page')!.onChange!('1')
    click(tree, t('pdf-ocr.continuer'))
    expect(hooks.set.mock.calls).toEqual([[2], [1], [true]])
    expect(hooks.action).not.toHaveBeenCalled()
  })

  it('send the banner of a tab to the main process, and ask for the text once it is read', async () => {
    const banner = PdfOcrRoom({ tabId: 't', state: { step: 'offer', pages: 1 } }) as { props: { run(action: string): void } }
    banner.props.run('start')
    expect(hooks.action).toHaveBeenCalledWith('t', 'start')
    hooks.effect!()
    expect(hooks.text).not.toHaveBeenCalled()
    const read = { pages: ['a'], unclear: [], language: '' }
    hooks.text.mockResolvedValue(read)
    PdfOcrRoom({ tabId: 't', state: { step: 'done', pages: 1 } })
    hooks.effect!()
    expect(hooks.text).toHaveBeenCalledWith('t')
    await vi.waitFor(() => expect(hooks.set).toHaveBeenLastCalledWith(read))
  })
})
