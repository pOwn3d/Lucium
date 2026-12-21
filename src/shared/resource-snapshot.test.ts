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
      processes: [{ pid: 9, type: 'Tab', cpuPercentOfOneCore: 7.4, memoryKb: 2048 }]
    })
  })

  it('writes no title, address or anything else a measure or a count would carry', () => {
    const leaky = { pid: 9, type: 'Tab', cpu: 1, memoryKb: 10, name: 'Secret title', url: 'https://secret.example/?token=abc' } as RawProcess
    const tabs = { open: 1, awake: 1, titles: ['Secret title'] }
    const text = resourceSnapshotText(input({ processes: [leaky], tabs }))
    expect(text).not.toMatch(/secret|token|title|url|name/i)
  })

  it('is named after its date, with no character a file system refuses', () => {
    expect(resourceSnapshotName(AT)).toBe('lucium-etat-2026-12-21T20-30-45.json')
  })

  it('is an action the panel may ask for', () => {
    expect(parseResourceAction({ kind: 'save-state', path: '/etc/passwd' })).toEqual({ kind: 'save-state' })
  })
})
