// The marks of « Découvrir Lucium » and the notebook (discover-marks.ts): off by default and then nothing is written or shown, one mark per card and cards
// of the catalogue only, nothing of when or in which order, never synced; the notebook points at real cards and keeps no total over its families.

import { describe, expect, it } from 'vitest'
import { DISCOVER_ENTRIES, DISCOVER_EXTRAS, discoverEntriesFor } from './discover'
import { NOTEBOOK_FAMILIES, cleanDiscoverSeen, familyProgress, forgetMarksPatch, knownPatch, marksOf, triedPatch } from './discover-marks'
import { discoverTipEntry } from './discover-tips'
import { defaultSettings } from './model'
import { SYNCED_SETTING_KEYS } from './sidebar-sync'

const on = (discoverSeen: string[] = []) => ({ discoverMarks: true, discoverSeen })

describe('the switch', () => {
  it('is off in a new profile, with nothing noted', () => {
    expect(defaultSettings().discoverMarks).toBe(false)
    expect(defaultSettings().discoverSeen).toEqual([])
  })

  it('off: « Essayer » and « Je connais » write nothing, and what a file still holds is not shown', () => {
    const off = { discoverMarks: false, discoverSeen: ['capture'] }
    expect(triedPatch(off, 'spaces')).toBeNull()
    expect(knownPatch(off, 'spaces', true)).toBeNull()
    expect(knownPatch(off, 'capture', false)).toBeNull()
    expect(marksOf(off).size).toBe(0)
  })
})

describe('a mark', () => {
  it('is written once per card, in the order of the catalogue whatever the order of the gestures', () => {
    const first = triedPatch(on(), 'capture')!.discoverSeen
    const second = triedPatch(on(first), 'command-bar')!.discoverSeen
    expect(second).toEqual(['command-bar', 'capture'])
    expect(triedPatch(on(second), 'capture')).toBeNull()
  })

  it('« Je connais » replaces « tried », and unticking leaves no mark', () => {
    const known = knownPatch(on(['capture']), 'capture', true)!.discoverSeen
    expect(known).toEqual(['capture:known'])
    expect(marksOf(on(known)).get('capture')).toBe('known')
    expect(triedPatch(on(known), 'capture')).toBeNull()
    expect(knownPatch(on(known), 'capture', false)!.discoverSeen).toEqual([])
  })

  it('is cleaned when read: unknown ids, other kinds and doubles are dropped, « known » wins', () => {
    expect(cleanDiscoverSeen(['capture:known', 'capture', 'gone', 5, null, 'spaces', 'spaces', '__proto__', 'spaces:2026-12-07'])).toEqual(['spaces', 'capture:known'])
    expect(cleanDiscoverSeen('capture')).toEqual([])
    expect(knownPatch(on(), 'not-a-card', true)!.discoverSeen).toEqual([])
  })

  it('is forgotten by « Oublier mes repères », and is never synced', () => {
    expect(forgetMarksPatch()).toEqual({ discoverSeen: [] })
    expect(SYNCED_SETTING_KEYS as readonly string[]).not.toContain('discoverSeen')
    expect(SYNCED_SETTING_KEYS as readonly string[]).not.toContain('discoverMarks')
  })
})

describe('the tip of the day', () => {
  const day = '2026-12-07'
  it('draws from the cards without a mark first, then goes round again once all are marked', () => {
    const pool = ['a', 'b', 'c']
    // Three days in a row: a draw over the whole pool would not give « b » every time.
    for (const next of ['2026-12-07', '2026-12-08', '2026-12-09']) expect(discoverTipEntry(pool, next, () => false, (e) => e !== 'b')).toBe('b')
    expect(discoverTipEntry(pool, day, () => false, () => true)).toBe(discoverTipEntry(pool, day, () => false))
    expect(discoverTipEntry(pool, day, (e) => e === 'b', (e) => e !== 'b')).not.toBe('b')
  })
})

describe('the notebook', () => {
  const written = new Set([...DISCOVER_ENTRIES, ...DISCOVER_EXTRAS].map((entry) => entry.id))
  const all = NOTEBOOK_FAMILIES.flatMap((family) => family.cards)

  it('holds 25 to 35 cards written by hand, in six families, each card once', () => {
    expect(NOTEBOOK_FAMILIES.map((family) => family.id)).toEqual(['fast', 'organise', 'read', 'keep', 'focus', 'protect'])
    expect(all.length).toBeGreaterThanOrEqual(25)
    expect(all.length).toBeLessThanOrEqual(35)
    expect(new Set(all).size).toBe(all.length)
    expect(all.filter((id) => !written.has(id))).toEqual([])
  })

  it('offers every one of its cards on the three systems, so that a family can be completed everywhere', () => {
    for (const platform of ['darwin', 'win32', 'linux']) {
      const offered = new Set(discoverEntriesFor(platform).map((entry) => entry.id))
      expect(all.filter((id) => !offered.has(id)), platform).toEqual([])
    }
  })

  it('counts one family at a time, complete only when every card has a mark', () => {
    const [family] = NOTEBOOK_FAMILIES
    const marks = new Map(family!.cards.slice(1).map((id) => [id, 'tried' as const]))
    expect(familyProgress(family!.cards, marks)).toEqual({ done: 4, total: 5, complete: false })
    expect(familyProgress(family!.cards, marks.set(family!.cards[0]!, 'tried'))).toEqual({ done: 5, total: 5, complete: true })
    expect(familyProgress([], marks).complete).toBe(false)
  })
})
