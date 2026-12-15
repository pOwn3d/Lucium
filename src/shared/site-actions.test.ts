import { describe, expect, it } from 'vitest'
import { siteActions, type SiteActionFacts } from './site-actions'

const facts = (over: Partial<SiteActionFacts> = {}, settings: Partial<SiteActionFacts['settings']> = {}): SiteActionFacts => ({
  url: 'https://exemple.fr/page',
  host: 'exemple.fr',
  privateTab: false,
  privateWindow: false,
  shareSheet: true,
  annotateEnabled: true,
  settings: { translateLocal: false, jsonFormatter: false, qrCode: false, notes: true, notesListButton: true, ...settings },
  ...over
})

describe('the page actions of the site panel (they left the toolbar)', () => {
  it('offers every action the toolbar used to carry, for a public web page', () => {
    expect(siteActions(facts())).toEqual(['find', 'capture', 'tweak', 'share', 'annotate', 'notes', 'split'])
  })

  it('adds translate, JSON and QR only while their function is on', () => {
    expect(siteActions(facts({}, { translateLocal: true, jsonFormatter: true, qrCode: true }))).toEqual(['find', 'capture', 'translate', 'json', 'tweak', 'share', 'annotate', 'notes', 'split', 'qr'])
  })

  it('leaves out the Tweak in a private tab or window, and the notes in a private window', () => {
    expect(siteActions(facts({ privateTab: true }))).not.toContain('tweak')
    const window = siteActions(facts({ privateWindow: true }))
    expect(window).not.toContain('tweak')
    expect(window).not.toContain('notes')
  })

  it('leaves out Share where the system has no share menu or the page is not on the web, and Annotate when it is off', () => {
    expect(siteActions(facts({ shareSheet: false }))).not.toContain('share')
    expect(siteActions(facts({ url: 'about:blank', host: '' }))).toEqual(['find', 'capture', 'annotate', 'notes', 'split'])
    expect(siteActions(facts({ annotateEnabled: false }))).not.toContain('annotate')
  })

  it('leaves out the notes when their button is switched off', () => {
    expect(siteActions(facts({}, { notesListButton: false }))).not.toContain('notes')
  })
})
