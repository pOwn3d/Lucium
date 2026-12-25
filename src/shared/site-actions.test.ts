import { describe, expect, it } from 'vitest'
import { isJsonAddress, siteActions, type SiteActionFacts } from './site-actions'

const facts = (over: Partial<SiteActionFacts> = {}, settings: Partial<SiteActionFacts['settings']> = {}): SiteActionFacts => ({
  url: 'https://exemple.fr/page',
  host: 'exemple.fr',
  privateTab: false,
  privateWindow: false,
  shareSheet: true,
  annotateEnabled: true,
  imageText: true,
  settings: { translateLocal: false, jsonFormatter: false, qrCode: false, notes: true, notesListButton: true, ...settings },
  ...over
})

describe('the page actions of the menu « Plus d’actions » (SPEC § 19.9: they left the toolbar and the shield)', () => {
  it('lists, for a public web page, search, capture, annotate, a rule, the Tweak, share, a rule, the notes and the split view, in that order', () => {
    expect(siteActions(facts())).toEqual(['find', 'capture', 'annotate', 'separator', 'tweak', 'share', 'separator', 'notes', 'split'])
  })

  it('adds translate (after search), the JSON formatter (on a JSON page only) and the QR code (last) while their function is on', () => {
    expect(siteActions(facts({ url: 'https://exemple.fr/data.json' }, { translateLocal: true, jsonFormatter: true, qrCode: true }))).toEqual(['find', 'translate', 'translate-text', 'translate-zone', 'capture', 'annotate', 'json', 'separator', 'tweak', 'share', 'separator', 'notes', 'split', 'qr'])
    // The formatter is on but the page is not JSON: not offered.
    expect(siteActions(facts({}, { jsonFormatter: true }))).not.toContain('json')
  })

  it('offers the translation of a zone only where the system reads the text of a picture, the typed text everywhere', () => {
    const linux = siteActions(facts({ imageText: false }, { translateLocal: true }))
    expect(linux).toContain('translate-text')
    expect(linux).not.toContain('translate-zone')
    expect(siteActions(facts({}, { translateLocal: false }))).not.toContain('translate-text')
  })

  it('knows a JSON page by the path of its address, and never throws on what is not an address', () => {
    expect(isJsonAddress('https://exemple.fr/a/b.JSON?x=1')).toBe(true)
    expect(isJsonAddress('https://exemple.fr/json')).toBe(false)
    expect(isJsonAddress('pas une adresse')).toBe(false)
  })

  it('leaves out the Tweak in a private tab or window, and the notes in a private window', () => {
    expect(siteActions(facts({ privateTab: true }))).not.toContain('tweak')
    const window = siteActions(facts({ privateWindow: true }))
    expect(window).not.toContain('tweak')
    expect(window).not.toContain('notes')
  })

  it('leaves out Share where the system has no share menu or the page is not on the web, and Annotate when it is off', () => {
    expect(siteActions(facts({ shareSheet: false }))).not.toContain('share')
    expect(siteActions(facts({ url: 'about:blank', host: '' }))).toEqual(['find', 'capture', 'annotate', 'separator', 'notes', 'split'])
    expect(siteActions(facts({ annotateEnabled: false }))).not.toContain('annotate')
  })

  it('draws a rule only between two groups that both have something, never at an end nor twice in a row', () => {
    for (const over of [facts(), facts({ privateWindow: true, shareSheet: false }), facts({ url: 'about:blank', host: '', annotateEnabled: false }), facts({ privateTab: true, shareSheet: false }, { notesListButton: false })]) {
      const list = siteActions(over)
      expect(list[0]).not.toBe('separator')
      expect(list.at(-1)).not.toBe('separator')
      expect(list.some((entry, i) => entry === 'separator' && list[i + 1] === 'separator')).toBe(false)
    }
  })

  it('leaves out the notes when their button is switched off', () => {
    expect(siteActions(facts({}, { notesListButton: false }))).not.toContain('notes')
  })
})
