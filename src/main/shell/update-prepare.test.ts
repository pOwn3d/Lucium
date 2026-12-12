import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PageIndexBook } from '../page-index'
import { copyProfile } from '../profile-copy'
import { tempDir } from '../temp-dir'
import { createUpdatePreparation, flushForCopy, type CopyFlushDeps, type UpdatePrepareDeps } from './update-prepare'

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

describe('what is written before the copy', () => {
  function writes(over: Partial<CopyFlushDeps> = {}) {
    const calls: string[] = []
    const logged: string[] = []
    const deps: CopyFlushDeps = {
      state: () => calls.push('state') > 0,
      history: () => calls.push('history') > 0,
      pageIndex: () => calls.push('index') > 0,
      cookies: async () => void calls.push('cookies'),
      storage: () => void calls.push('storage'),
      log: (line) => logged.push(line),
      ...over
    }
    return { calls, logged, deps }
  }

  it('writes the state and the history, then what the engine holds, all before the copy', async () => {
    const { calls, logged, deps } = writes()
    const { calls: order, run } = make({
      flush: () => flushForCopy(deps),
      copy: async () => {
        calls.push('copy')
        return { kind: 'copied', folder: '/x', bytes: 1, missing: [] }
      }
    })
    await run()
    expect(calls).toEqual(['state', 'history', 'index', 'cookies', 'storage', 'copy'])
    expect(order).toEqual(['icon'])
    expect(logged).toEqual([])
  })

  it('writes the state and the history even when the engine fails', async () => {
    const { calls, deps } = writes({ cookies: async () => Promise.reject(new Error('cookies broke')) })
    await expect(flushForCopy(deps)).rejects.toThrow('cookies broke')
    expect(calls).toEqual(['state', 'history', 'index'])
  })

  it('says a state or a history that could not be written, and goes on', async () => {
    const { calls, logged, deps } = writes({ state: () => false, history: () => false })
    await flushForCopy(deps)
    expect(calls).toEqual(['index', 'cookies', 'storage'])
    expect(logged).toHaveLength(2)
    expect(logged[0]).toContain('state.json')
    expect(logged[1]).toContain('history')
  })
})

describe('the page index and the copy of the profile', () => {
  it('copies the pages indexed a moment ago, before their timed write', async () => {
    const root = tempDir('lucium-update-index-')
    const dataDir = join(root, 'Lucium')
    const copiesDir = join(root, 'copies')
    mkdirSync(dataDir)
    const book = new PageIndexBook(dataDir)
    book.of('default').add({ url: 'https://late.example/', title: 'Late', text: 'the text of a page read just before the update', at: 1 })
    await createUpdatePreparation({
      copyOn: () => true,
      flush: () => flushForCopy({ state: () => true, history: () => true, pageIndex: () => book.flush(), cookies: async () => {}, storage: () => {}, log: () => {} }),
      copy: copyProfile,
      files: () => ({ dataDir, copiesDir, version: '1.1.20', freeBytes: async () => 1e12 }),
      takeIconOff: async () => {},
      log: () => {}
    })()
    const [copy] = readdirSync(copiesDir)
    expect(readFileSync(join(copiesDir, copy!, 'page-index.json'), 'utf8')).toContain('https://late.example/')
  })

  it('says in the log that the index could not be written, and goes on', async () => {
    const logged: string[] = []
    const calls: string[] = []
    await flushForCopy({ state: () => true, history: () => true, pageIndex: () => false, cookies: async () => void calls.push('cookies'), storage: () => {}, log: (line) => logged.push(line) })
    expect(calls).toEqual(['cookies'])
    expect(logged).toEqual([expect.stringContaining('page index')])
  })
})
