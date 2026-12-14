// The line « Accélération graphique » of Settings › État de Lucium, drawn with no window.

import { createElement, isValidElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { frenchSpaces } from '@shared/french-typography'
import { setLanguage } from '@shared/i18n'

const dispatch = vi.hoisted(() => vi.fn<(action: unknown) => Promise<void>>())
vi.mock('./api', () => ({ api: () => ({ dispatch }), useSnapshot: () => null }))

import { GraphicsRow } from './EngineStatus'

afterEach(() => {
  setLanguage('fr')
  vi.restoreAllMocks()
  dispatch.mockReset()
})

const html = (graphics: 'software' | 'accelerated', muted: boolean): string => renderToStaticMarkup(createElement(GraphicsRow, { graphics, muted }))

/** The click handler of the button of the row, found in what the component returns. */
function onClickOf(node: ReactNode): (() => void) | undefined {
  if (Array.isArray(node)) return node.map(onClickOf).find(Boolean)
  if (!isValidElement<{ onClick?: () => void; children?: ReactNode }>(node)) return undefined
  return node.type === 'button' ? node.props.onClick : onClickOf(node.props.children)
}

describe('the row of the graphics acceleration', () => {
  it('says the state, in both languages, and marks software drawing', () => {
    expect(html('software', false)).toContain(frenchSpaces('Inactive : dessin sans la carte graphique'))
    expect(html('software', false)).toContain('insight-chip warn')
    expect(html('accelerated', false)).not.toContain('warn')
    setLanguage('en')
    expect(html('software', false)).toContain('Off: drawing without the graphics card')
  })

  it('offers to be told again only once the notice was muted, and switches it back on', () => {
    expect(html('software', false)).not.toContain('<button')
    expect(html('software', true)).toContain('Me prévenir à nouveau')
    dispatch.mockResolvedValue(undefined)
    onClickOf(GraphicsRow({ graphics: 'software', muted: true }))!()
    expect(dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { softwareNoticeMuted: false } })
  })

  it('writes why when the notice could not be switched back on', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    dispatch.mockRejectedValue(new Error('closing'))
    onClickOf(GraphicsRow({ graphics: 'software', muted: true }))!()
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith('[status] the notice could not be switched back on:', expect.any(Error)))
  })
})
