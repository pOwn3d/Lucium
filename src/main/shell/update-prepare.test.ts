import { describe, expect, it } from 'vitest'
import { createUpdatePreparation, type UpdatePrepareDeps } from './update-prepare'

function make(over: Partial<UpdatePrepareDeps> = {}) {
  const calls: string[] = []
  const deps: UpdatePrepareDeps = {
    copyOn: () => true,
    flush: async () => void calls.push('flush'),
    copy: async () => {
      calls.push('copy')
      return { kind: 'copied', folder: '/x', bytes: 1, missing: [] }
    },
    files: () => ({ dataDir: '/d', copiesDir: '/c', version: '1.1.17' }),
    takeIconOff: async () => void calls.push('icon'),
    log: (line) => calls.push(`log:${line.slice(0, 20)}`),
    ...over
  }
  return { calls, run: createUpdatePreparation(deps) }
}

describe('update preparation', () => {
  it('flushes, copies the profile, then takes the icon off', async () => {
    const { calls, run } = make()
    await run()
    expect(calls).toEqual(['flush', 'copy', 'icon'])
  })

  it('makes no copy when the setting is off, and still takes the icon off', async () => {
    const { calls, run } = make({ copyOn: () => false })
    await run()
    expect(calls).toEqual(['icon'])
  })

  it('goes on to the copy when the flush fails, and to the icon when the copy fails', async () => {
    const { calls, run } = make({
      flush: async () => {
        throw new Error('flush broke')
      },
      copy: async () => {
        throw new Error('disk full')
      }
    })
    await run()
    expect(calls.filter((c) => !c.startsWith('log:'))).toEqual(['icon'])
    expect(calls.filter((c) => c.startsWith('log:'))).toHaveLength(2)
  })
})
