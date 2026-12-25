import { describe, expect, it } from 'vitest'
import { TEXT_MAX_CHARS, parseTextTranslateRequest } from './translate-text'

describe('a request of the text window or of the panel of a picture', () => {
  it('is taken when it is exactly one of the known ones', () => {
    for (const request of [
      { action: 'text', text: 'a', from: 'auto', to: 'fr' },
      { action: 'text', text: 'a', from: 'en', to: 'fr' },
      { action: 'install', from: 'en', to: 'fr' },
      { action: 'image-translate', from: 'auto', to: 'fr' },
      { action: 'replace', text: 'a' },
      { action: 'pin', on: true },
      { action: 'image-show', translated: false },
      { action: 'zone', rect: { x: 0, y: 0, width: 8, height: 8 } },
      { action: 'cancel-install' },
      { action: 'context' },
      { action: 'languages' },
      { action: 'open-window' },
      { action: 'another-zone' },
      { action: 'image' },
      { action: 'image-close' }
    ]) expect(parseTextTranslateRequest(request), JSON.stringify(request)).toEqual(request)
  })

  it('is refused otherwise: a long text, a language that is not one, a pair that goes nowhere, a zone too small, a field too many', () => {
    for (const bad of [
      null,
      [],
      'text',
      { action: 'other' },
      { action: 'text', text: 'x'.repeat(TEXT_MAX_CHARS + 1), from: 'en', to: 'fr' },
      { action: 'text', text: 1, from: 'en', to: 'fr' },
      { action: 'text', text: 'a', from: 'en', to: 'auto' },
      { action: 'text', text: 'a', from: '../x', to: 'fr' },
      { action: 'text', text: 'a', from: 'fr', to: 'fr' },
      { action: 'text', text: 'a', from: 'en', to: 'fr', url: 'https://x' },
      { action: 'install', from: 'auto', to: 'fr' },
      { action: 'install', from: 'fr', to: 'fr' },
      { action: 'replace', text: '' },
      { action: 'pin', on: 'yes' },
      { action: 'image-show' },
      { action: 'zone', rect: { x: 0, y: 0, width: 7, height: 20 } },
      { action: 'zone', rect: { x: -1, y: 0, width: 20, height: 20 } },
      { action: 'zone', rect: { x: 0, y: 0, width: 20, height: Number.NaN } },
      { action: 'zone', rect: { x: 0, y: 0, width: 20, height: 20, tab: 'a' } },
      { action: 'context', source: 'a' }
    ]) expect(parseTextTranslateRequest(bad), JSON.stringify(bad)).toBeNull()
  })
})
