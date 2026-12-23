import { describe, expect, it } from 'vitest'
import type { RawProcess } from './processes'
import { resourceSnapshotName, resourceSnapshotText, type ResourceSnapshotInput } from './resource-snapshot'
import { parseResourceAction } from './resources'

const AT = new Date('2026-12-21T20:30:45.123Z')
const input = (patch: Partial<ResourceSnapshotInput> = {}): ResourceSnapshotInput => ({
  takenAt: AT,
  version: '1.1.26',
  platform: 'darwin',
  processes: [{ pid: 9, type: 'Tab', cpu: 7.44, memoryKb: 2048 }],
  tabs: { open: 12, awake: 3 },
  totalMemoryMb: 16384,
  memoryPressure: false,
  addresses: [],
  ...patch
})

describe('the file of « Enregistrer l’état »', () => {
  it('holds the version, the number of tabs and the memory of each process', () => {
    expect(JSON.parse(resourceSnapshotText(input()))).toEqual({
      takenAt: '2026-12-21T20:30:45.123Z',
      lucium: '1.1.26',
      platform: 'darwin',
      totalMemoryMb: 16384,
      memoryPressure: false,
      tabs: { open: 12, awake: 3 },
      domains: [],
      processes: [{ pid: 9, type: 'Tab', cpuPercentOfOneCore: 7.4, memoryKb: 2048 }]
    })
  })

  it('writes no title, address or anything else a measure or a count would carry', () => {
    const leaky = { pid: 9, type: 'Tab', cpu: 1, memoryKb: 10, name: 'Secret title', url: 'https://secret.example/?token=abc' } as RawProcess
    const tabs = { open: 1, awake: 1, titles: ['Secret title'] }
    const text = resourceSnapshotText(input({ processes: [leaky], tabs }))
    expect(text).not.toMatch(/secret|token|title|url|name/i)
  })

  it('keeps of each open tab its domain only, once, never a path, a query or a whole address', () => {
    const addresses = [
      'https://user:pass@mail.example.co.uk:8443/inbox/42?token=abc#frag',
      'https://www.example.co.uk/other',
      'http://docs.other.org/a',
      'file:///Users/someone/private.pdf',
      'data:text/html,hello',
      'about:blank',
      'not an address'
    ]
    const text = resourceSnapshotText(input({ addresses }))
    expect(JSON.parse(text).domains).toEqual(['example.co.uk', 'other.org'])
    expect(text).not.toMatch(/https?:|inbox|token|frag|pass|private|someone|mail|docs|hello/)
  })

  it('is named after its date, with no character a file system refuses', () => {
    // Local time, as the person reads it on their clock.
    const local = new Date(2026, 11, 21, 9, 5, 45)
    expect(resourceSnapshotName(local)).toBe('lucium-releve-2026-12-21-0905.json')
    expect(resourceSnapshotName(local, 2)).toBe('lucium-releve-2026-12-21-0905-2.json')
  })

  it('is an action the panel may ask for', () => {
    expect(parseResourceAction({ kind: 'save-state', path: '/etc/passwd' })).toEqual({ kind: 'save-state' })
    expect(parseResourceAction({ kind: 'save-state-elsewhere', path: '/etc' })).toEqual({ kind: 'save-state-elsewhere' })
    expect(parseResourceAction({ kind: 'reveal-state', path: '/etc/passwd' })).toEqual({ kind: 'reveal-state' })
  })
})
