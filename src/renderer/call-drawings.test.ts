// The drawings of refonte A03: the line of a call in another space and the commands of a call.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { CallControls, CallElsewhereLine } from './CallDrawings'

describe('the drawings of a call', () => {
  it('says in words where the call is, beside the dot', () => {
    setLanguage('fr')
    const html = renderToStaticMarkup(createElement(CallElsewhereLine, { space: 'Travail', site: 'visio.exemple.fr', onReturn: () => {} }))
    for (const text of ['Appel en cours', 'dans l’espace Travail · visio.exemple.fr', 'Revenir']) expect(html).toContain(text)
  })

  it('draws only the commands the site offers, hang up last', () => {
    setLanguage('fr')
    const html = renderToStaticMarkup(createElement(CallControls, { commands: [{ kind: 'hangup' }, { kind: 'mic', on: true }], onCommand: () => {} }))
    expect(html).not.toContain('Caméra')
    expect(html.indexOf('Micro')).toBeLessThan(html.indexOf('Raccrocher'))
    expect(html).toContain('aria-pressed="true"')
  })
})
