// The sections of « Fonctions en option »: which are open, what is kept of it, what a text and a cost tag keep (features-sections.ts).

import { afterEach, describe, expect, it, vi } from 'vitest'
import { FEATURES, featureById } from './features'
import { costTagsOf, COST_TAGS, DEFAULT_FEATURE_VIEW, isFiltered, listedFeatures, parseSectionFold, sectionOpen, serializeSectionFold, viewKeeps } from './features-sections'
import { setLanguage } from './i18n'
import { CATALOGUE_FEATURES } from './settings-catalog'

const THEMES = ['tabs', 'files', 'privacy']

afterEach(() => vi.restoreAllMocks())

describe('the features listed on a system', () => {
  it('lists the whole catalogue on macOS, in its order', () => {
    expect(listedFeatures('darwin')).toEqual([...CATALOGUE_FEATURES])
  })

  it.each(['win32', 'linux'])('leaves out the two of Spotlight on %s, and keeps the order of the others', (platform) => {
    const listed = listedFeatures(platform)
    const left = CATALOGUE_FEATURES.filter((id) => !listed.includes(id))
    expect(left.map((id) => featureById(id).key).sort()).toEqual(['spotlightHistory', 'spotlightIndex'])
    expect(listed).toEqual(CATALOGUE_FEATURES.filter((id) => !left.includes(id)))
  })
})

describe('which sections are open', () => {
  it('opens only the first one when nothing was kept', () => {
    expect(THEMES.map((theme, index) => sectionOpen({}, theme, index, false))).toEqual([true, false, false])
  })

  it('follows what a person left open or closed, the first one included', () => {
    const fold = { tabs: false, files: true }
    expect(THEMES.map((theme, index) => sectionOpen(fold, theme, index, false))).toEqual([false, true, false])
  })

  it('opens every section while the lines are filtered, whatever was kept', () => {
    expect(THEMES.map((theme, index) => sectionOpen({ tabs: false }, theme, index, true))).toEqual([true, true, true])
  })
})

describe('what is kept of the sections', () => {
  it('reads back what it wrote', () => {
    const fold = { tabs: false, files: true }
    expect(parseSectionFold(serializeSectionFold(fold), THEMES)).toEqual(fold)
  })

  it('knows only the themes of the page and only booleans', () => {
    expect(parseSectionFold('{"tabs":true,"files":"yes","gone":true,"privacy":0}', THEMES)).toEqual({ tabs: true })
  })

  it('starts again at the default for nothing, a value that is not an object, or a text that is not JSON, and says so for the last', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(parseSectionFold(null, THEMES)).toEqual({})
    expect(parseSectionFold('[true]', THEMES)).toEqual({})
    expect(parseSectionFold('3', THEMES)).toEqual({})
    expect(warn).not.toHaveBeenCalled()
    expect(parseSectionFold('{nope', THEMES)).toEqual({})
    expect(warn).toHaveBeenCalledTimes(1)
  })
})

describe('the cost tags', () => {
  it('say the cost of every feature of the registry, in the order of the tags, each once', () => {
    for (const feature of FEATURES) {
      const tags = costTagsOf(feature)
      expect(tags.length, feature.id).toBeGreaterThan(0)
      expect([...tags], feature.id).toEqual(COST_TAGS.filter((tag) => tags.includes(tag)))
    }
  })

  it('name the costs: nothing, memory, network, disk, timer, program, events', () => {
    expect(costTagsOf({ cost: ['none'] })).toEqual(['free'])
    expect(costTagsOf({ cost: ['listeners', 'process', 'timer', 'disk', 'memory', 'network'] })).toEqual(['memory', 'network', 'disk', 'timer', 'program', 'events'])
  })
})

describe('the view of the lines', () => {
  setLanguage('fr')
  const notes = featureById('notes')
  const texts = (id: string): string[] => {
    const feature = featureById(id as Parameters<typeof featureById>[0])
    return [feature.label, feature.description]
  }

  it('is not a filter while it holds no word and no tag', () => {
    expect(isFiltered(DEFAULT_FEATURE_VIEW)).toBe(false)
    expect(isFiltered({ query: '  ', cost: null })).toBe(false)
    expect(isFiltered({ query: 'notes', cost: null })).toBe(true)
    expect(isFiltered({ query: '', cost: 'network' })).toBe(true)
    expect(viewKeeps(DEFAULT_FEATURE_VIEW, notes, texts('notes'))).toBe(true)
  })

  it('keeps the lines that hold every word typed, in any order and at the start of a word, accents and case aside', () => {
    expect(viewKeeps({ query: 'NOTE', cost: null }, notes, ['Notes', 'Des notes courtes'])).toBe(true)
    expect(viewKeeps({ query: 'courtes des', cost: null }, notes, ['Notes', 'Des notes courtes'])).toBe(true)
    expect(viewKeeps({ query: 'notes réseau', cost: null }, notes, ['Notes', 'Des notes courtes'])).toBe(false)
    expect(viewKeeps({ query: 'ecran', cost: null }, notes, ['Écran partagé'])).toBe(true)
  })

  it('keeps the lines that carry the cost tag chosen, and both conditions together', () => {
    expect(viewKeeps({ query: '', cost: 'network' }, { cost: ['network', 'memory'] }, [])).toBe(true)
    expect(viewKeeps({ query: '', cost: 'disk' }, { cost: ['network', 'memory'] }, [])).toBe(false)
    expect(viewKeeps({ query: 'notes', cost: 'disk' }, { cost: ['network'] }, ['Notes'])).toBe(false)
    expect(viewKeeps({ query: 'notes', cost: 'network' }, { cost: ['network'] }, ['Notes'])).toBe(true)
  })
})
