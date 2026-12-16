import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { FOLDER_COLORS, FolderColorSwatches, PICKER_SYMBOLS, SymbolGrid } from './IconDrawings'

beforeEach(() => setLanguage('fr'))

describe('the drawings of the planches A10 and A11', () => {
  it('draws every symbol from an icon of the family and rings the chosen one', () => {
    const markup = renderToStaticMarkup(createElement(SymbolGrid, { chosen: 'book', onChoose: () => undefined }))
    expect((markup.match(/<svg/g) ?? []).length).toBe(PICKER_SYMBOLS.length)
    expect(markup).toContain('aria-label="Livre" title="Livre" aria-pressed="true"')
  })

  it('offers seven named folder colours', () => {
    const markup = renderToStaticMarkup(createElement(FolderColorSwatches, { chosen: FOLDER_COLORS[0]!, onChoose: () => undefined }))
    expect((markup.match(/<button/g) ?? []).length).toBe(7)
    expect(markup).toContain('aria-label="Bleu"')
    expect(markup).toContain('Couleur du dossier')
  })
})
