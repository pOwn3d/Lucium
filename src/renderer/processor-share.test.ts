import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatProcessor } from '@shared/resources'
import { resourcesLine } from '@shared/hover-card'
import { setLanguage } from '@shared/i18n'

// The processor is read as a share of the whole machine: the measures stay in % of one core, the figures shown are divided by the logical cores.
const spaces = (text: string): string => text.replace(/[\u00a0\u202f]/g, ' ')

describe('the processor shown as a share of the whole machine', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 14 })
    setLanguage('fr')
  })
  afterEach(() => vi.unstubAllGlobals())

  it('divides a figure in % of one core by the logical cores', () => {
    expect(spaces(formatProcessor(79))).toBe('5,6 %')
    expect(spaces(formatProcessor(1400))).toBe('100 %')
    expect(spaces(formatProcessor(0))).toBe('0 %')
  })

  it('gives the card of a tab the same figure', () => {
    const line = resourcesLine({ state: 'read', measures: 2, resources: { memoryMb: 100, cpu: 79, shared: false } })
    expect(spaces(line)).toBe('Mémoire 100 Mo · Processeur 5,6 %')
  })
})
