// « Partager avec … » (SharePicker.tsx) rendered to markup with the real component, no window: the sections, the badges, the box for the sound, and what
// the sheet says about the private windows. The rules that decide what is listed are tested in shared/display-media.test.ts and the answers in
// main/shell/share-picker.test.ts; the colours are tested by stylesheets.test.ts.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SharePickerRequest } from '@shared/display-media'
import { setLanguage } from '@shared/i18n'

vi.mock('./api', () => ({ api: () => ({ shareThumbnails: async () => ({}), answerShare: () => undefined, closeOverlay: () => undefined }), useSnapshot: () => null }))
vi.mock('./use-platform', () => ({ usePlatform: () => 'darwin' }))

import { SharePicker } from './SharePicker'

afterEach(() => setLanguage('fr'))

const REQUEST: SharePickerRequest = {
  id: 'share-1',
  site: 'meet.example',
  choices: [
    { id: 'screen:1:0', kind: 'screen', label: 'Écran intégré', detail: '1512 × 982' },
    { id: 'window:5:0', kind: 'window', label: 'Notes — Idées' },
    { id: 'window:9:0', kind: 'window', label: 'Réunion — Meet', own: true }
  ],
  initialId: 'window:5:0',
  lastId: 'window:5:0',
  audioOffered: false
}
const view = (patch: Partial<SharePickerRequest> = {}) => renderToStaticMarkup(createElement(SharePicker, { request: { ...REQUEST, ...patch } }))

describe('the picker of what to share', () => {
  it('names the site, lists the displays, the windows and the window of the page apart, and lights the last choice', () => {
    const markup = view()
    expect(markup).toContain('Partager avec meet.example')
    expect(markup.indexOf('Écrans')).toBeLessThan(markup.indexOf('Fenêtres'))
    expect(markup.indexOf('Notes — Idées')).toBeLessThan(markup.indexOf('Cette fenêtre'))
    expect(markup.indexOf('Cette fenêtre')).toBeLessThan(markup.indexOf('Réunion — Meet'))
    expect(markup).toContain('1512 × 982')
    expect(markup).toContain('Réunion en cours')
    expect(markup.match(/Dernier choix/g)).toHaveLength(1)
    expect(markup.match(/aria-selected="true"/g)).toHaveLength(1)
    expect(markup).toMatch(/aria-selected="true"[^>]*data-share-id="window:5:0"/)
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('aria-busy="true"')
  })

  it('draws no key in the main button (§ 4.1): the keys are told in the line of the keys under the foot', () => {
    const markup = view()
    expect(markup).toMatch(/<button type="button" class="sp-btn sp-primary"[^>]*>Partager<\/button>/)
    // The line of the keys keeps its Return, Escape and the arrows.
    expect(markup.match(/<kbd>↵<\/kbd>/g)).toHaveLength(1)
    expect(markup).toContain('<kbd>Esc</kbd>')
  })

  it('says that the private windows cannot be shared, without naming any', () => {
    expect(view()).toContain('Les fenêtres privées de Lucium ne peuvent pas être partagées.')
  })

  it('shows the box for the sound only when it is offered and a display is the one selected', () => {
    expect(view({ audioOffered: false, initialId: 'screen:1:0' })).not.toContain('type="checkbox"')
    expect(view({ audioOffered: true, initialId: 'window:5:0' })).not.toContain('type="checkbox"')
    expect(view({ audioOffered: true, initialId: 'screen:1:0' })).toContain('Partager aussi le son de l’ordinateur')
  })

  it('has the same sentences in English', () => {
    setLanguage('en')
    const markup = view({ audioOffered: true, initialId: 'screen:1:0' })
    expect(markup).toContain('Share with meet.example')
    expect(markup).toContain('Current meeting')
    expect(markup).toContain('Also share computer audio')
    expect(markup).toContain('Lucium’s private windows cannot be shared.')
  })

  it('writes no colour of its own, in the sheet or its stylesheet', () => {
    const source = readFileSync(new URL('./SharePicker.tsx', import.meta.url), 'utf8')
    const css = readFileSync(new URL('./share-picker.css', import.meta.url), 'utf8')
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/)
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/)
  })
})
