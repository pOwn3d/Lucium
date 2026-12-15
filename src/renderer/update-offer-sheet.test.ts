// @vitest-environment happy-dom
// « Lucium {version} est disponible » (design handoff § 14): a sheet of 460 px, two sentences, three points at most, « Toutes les nouveautés » on the left of the
// foot, « Plus tard » and « Télécharger et installer » (the main button, with the focus) on the right. The window sends one word and nothing else.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { en } from '@shared/i18n-en'
import { es } from '@shared/i18n-es'
import { fr } from '@shared/i18n-fr'
import styleSheet from './update-offer.css?raw'

const answered = vi.hoisted(() => vi.fn())
vi.mock('./api', () => ({ api: () => ({ answerUpdateOffer: answered }) }))

import { UpdateOfferSheet } from './UpdateOfferSheet'
import { click, mount, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null
beforeEach(() => setLanguage('fr'))
afterEach(() => {
  mounted?.unmount()
  mounted = null
  answered.mockClear()
})

const text = (): string => mounted!.container.textContent!.replaceAll(' ', ' ').replaceAll(' ', ' ')
const draw = (props: Partial<Parameters<typeof UpdateOfferSheet>[0]> = {}) => (mounted = mount(createElement(UpdateOfferSheet, { version: '1.1.21', current: '1.1.20', size: '122,2 Mo', points: ['Un', 'Deux', 'Trois'], ...props })))
const button = (label: string): HTMLButtonElement => [...mounted!.container.querySelectorAll('button')].find((one) => one.textContent === label)!

describe('the sheet of an update that is available', () => {
  it('says the version, the one in use and the size, and lists the points of the news', () => {
    draw()
    expect(mounted!.container.querySelector('[role="dialog"][aria-modal="true"][data-width="460"]')).not.toBeNull()
    expect(text()).toContain('Lucium 1.1.21 est disponible')
    expect(text()).toContain('Vous avez la version 1.1.20. Téléchargement de 122,2 Mo.')
    expect([...mounted!.container.querySelectorAll('.update-offer-points li')].map((li) => li.textContent)).toEqual(['Un', 'Deux', 'Trois'])
  })

  it('drops the size when the feed gives none, and the list when the notes have no point', () => {
    draw({ size: undefined, points: [] })
    expect(text()).toContain('Vous avez la version 1.1.20.')
    expect(text()).not.toContain('Téléchargement')
    expect(mounted!.container.querySelector('.update-offer-points')).toBeNull()
  })

  it('has « Télécharger et installer » as its main button, with the focus, and sends one word for each button', async () => {
    draw()
    const main = mounted!.container.querySelector<HTMLButtonElement>('.lu-sheet-foot .lu-btn.primary')!
    expect(main.textContent).toBe('Télécharger et installer')
    expect(document.activeElement).toBe(main)
    await click(main)
    await click(button('Plus tard'))
    await click(button('Toutes les nouveautés'))
    expect(answered.mock.calls).toEqual([['install'], ['later'], ['notes']])
  })

  it('has « Toutes les nouveautés » on the left of the foot, as a text button', () => {
    draw()
    expect(mounted!.container.querySelector('.lu-sheet-foot .lu-foot-start .lu-btn.text')?.textContent).toBe('Toutes les nouveautés')
  })

  it('is written in the three catalogues, and its style has no colour of its own', () => {
    for (const key of ['update-offer.titre', 'update-offer.texte', 'update-offer.texte-sans-taille', 'update-offer.nouveautes', 'update-offer.toutes-les-nouveautes'] as const) {
      for (const catalogue of [fr, en, es]) expect(catalogue[key], key).toBeTruthy()
    }
    expect(styleSheet).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  })
})
