// « Effacer les données de ce profil »: the id the interface names is checked before anything is erased, and a refusal quotes a short piece of it only
// (a message of 100 Mo as an id must not become a message of 100 Mo in the answer and in the journal). The real `clearProfile` runs on a stand-in.

import { describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import { t } from '@shared/i18n'
import { errorJournal } from '../error-journal'
import { errorLog } from '../error-log'
import { setOfflineCopies } from '../offline-copies'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

describe('Browser.clearProfile', () => {
  it('refuses an id that is no profile name, erases nothing, and quotes a short piece of it', async () => {
    const fake = fakeBrowser()
    const error = await (shell.clearProfile as (id: string) => Promise<void>).call(fake.self, `../${'x'.repeat(1_000_000)}`).then(
      () => null,
      (reason: Error) => reason
    )
    expect(error).toBeInstanceOf(Error)
    expect(error!.message.length).toBeLessThan(100)
    expect(fake.names()).toEqual([])
  })
})

describe('Browser.clearEverything with the choice of the sheet', () => {
  const run = (choice: Record<string, unknown>) => {
    const fake = fakeBrowser({
      isPrivate: () => false,
      store: { get: () => createInitialState({ now: 1, newId: () => 'x' }) },
      clearProfile: async (...args: unknown[]) => void fake.calls.push({ name: 'clearProfile', args }),
      forgetHistoryRange: (...args: unknown[]) => void fake.calls.push({ name: 'forgetHistoryRange', args })
    })
    const done = (shell.clearEverything as (...args: unknown[]) => Promise<number>).call(fake.self, 'profile', undefined, choice)
    return done.then(() => fake.calls.filter((call) => call.name === 'clearProfile' || call.name === 'forgetHistoryRange'))
  }

  it('forgets only the pages of the period, counted from the moment the sheet showed them: no session is touched', async () => {
    expect(await run({ scope: 'profile', period: 'hour', history: true, siteData: false, cache: false, siteSettings: false, now: 5000 })).toEqual([{ name: 'forgetHistoryRange', args: ['hour', 'default', 5000] }])
  })

  it('hands the ticked boxes to the erasure when the whole of it is asked', async () => {
    const [call] = await run({ scope: 'profile', period: 'all', history: false, siteData: false, cache: true, siteSettings: false, now: 5000 })
    expect(call!.args[4]).toEqual({ history: false, siteData: false, cache: true, siteSettings: false })
  })
})

describe('« Tout effacer » and the error journal', () => {
  const erasure = (choice?: Record<string, unknown>) => {
    const fake = fakeBrowser({
      isPrivate: () => false,
      store: { get: () => createInitialState({ now: 1, newId: () => 'x' }) },
      clearProfile: async () => undefined,
      forgetClosedTabs: () => {},
      forgetSettingsOfSites: () => true,
      forgetHistoryRange: () => {}
    })
    return (shell.clearEverything as (...args: unknown[]) => Promise<number>).call(fake.self, 'profile', undefined, choice)
  }
  const spies = () => {
    errorLog.clear()
    errorLog.add(['[site] shop.example'])
    return vi.spyOn(errorJournal, 'erase').mockImplementation(() => {})
  }

  it('removes the journal and the lines in memory with the history', async () => {
    const erase = spies()
    await erasure()
    expect(erase).toHaveBeenCalledOnce()
    expect(errorLog.lines()).toEqual([])
    erase.mockRestore()
  })

  it('leaves them when the history is not asked, or for a period of it', async () => {
    const erase = spies()
    await erasure({ scope: 'profile', period: 'all', history: false, siteData: false, cache: true, siteSettings: false, now: 5 })
    await erasure({ scope: 'profile', period: 'hour', history: true, siteData: false, cache: false, siteSettings: false, now: 5 })
    expect(erase).not.toHaveBeenCalled()
    expect(errorLog.lines()).toHaveLength(1)
    erase.mockRestore()
  })

  it('says it when the file could not be removed, after the rest is erased', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const erase = vi.spyOn(errorJournal, 'erase').mockImplementation(() => {
      throw new Error('EPERM')
    })
    await expect(erasure()).rejects.toThrow(t('clear-all.journal-non-efface'))
    expect(error).toHaveBeenCalled()
    erase.mockRestore()
    error.mockRestore()
  })
})

describe('the profiles handed to the erasure', () => {
  const state = () => {
    let n = 0
    const base = createInitialState({ now: 1, newId: () => `id${++n}` })
    return { ...base, activeSpaceId: 'work-space', spaces: [...base.spaces, { ...base.spaces[0]!, id: 'work-space', profileId: 'travail' }] }
  }
  const make = () => {
    const erased: unknown[] = []
    const counted: unknown[] = []
    const fake = fakeBrowser({
      isPrivate: () => false,
      store: { get: state },
      clearProfile: async (id: string) => void erased.push(id),
      clearEverything: shell.clearEverything,
      forgetSettingsOfSites: shell.forgetSettingsOfSites,
      takesSharedContainers: () => false,
      history: { of: (id: string) => (counted.push(id), { size: () => 2, between: () => [] }) },
      engine: { countProfileData: async () => ({ cookieSites: [], cacheBytes: 0 }) }
    })
    return { fake, erased, counted }
  }
  const call = (name: string, self: unknown, ...args: unknown[]) => (shell[name] as (...all: unknown[]) => Promise<unknown>).call(self, ...args)

  it('are the ones « Tout effacer » goes over, not the one of the space now in front', async () => {
    const { fake, erased } = make()
    await call('clearEverything', fake.self, 'profile', undefined, undefined, ['default'])
    expect(erased).toEqual(['default'])
  })

  it('are the ones « Nouvelle identité » goes over', async () => {
    const { fake, erased } = make()
    await call('newIdentity', fake.self, 'profile', undefined, ['default'])
    expect(erased).toEqual(['default'])
  })

  it('are the ones counted', async () => {
    const { fake, counted } = make()
    await call('clearCounts', fake.self, ['default'], 5000)
    expect(counted).toEqual(['default'])
  })
})

describe('Browser.clearProfile with one box alone', () => {
  const only = async (box: 'history' | 'siteData' | 'cache') => {
    const done: unknown[] = []
    setOfflineCopies({ removeProfile: () => (done.push('copies'), true) } as never)
    const state = createInitialState({ now: 1, newId: () => 'x' })
    const fake = fakeBrowser({
      store: { get: () => state },
      group: new Set(),
      takesSharedContainers: () => false,
      engine: { clearProfileData: async (_id: string, _keep: unknown, _shared: unknown, what: unknown) => void done.push({ engine: what }) },
      eraseHistory: () => (done.push('history'), true)
    })
    await (shell.clearProfile as (...args: unknown[]) => Promise<void>).call(fake.self, 'default', [], ['default'], undefined, { history: false, siteData: false, cache: false, [box]: true })
    setOfflineCopies(null)
    return done
  }

  it('« Historique »: the history, neither the session nor the copies', async () => {
    expect(await only('history')).toEqual(['history'])
  })

  it('« Cookies et données »: the copies and the site data, not the history', async () => {
    expect(await only('siteData')).toEqual(['copies', { engine: { siteData: true, cache: false } }])
  })

  it('« Cache »: the cache alone', async () => {
    expect(await only('cache')).toEqual([{ engine: { siteData: false, cache: true } }])
  })
})

describe('forgetting a period counted when the sheet opened', () => {
  it('keeps a page visited after that moment', () => {
    const opened = Date.now() - 60_000
    let pages = [opened - 1000, opened + 30_000]
    const log = {
      between: (from: number, to: number) => pages.filter((at) => at >= from && at < to).map((at) => ({ url: `https://exemple.org/${at}` })),
      removeBetween: (from: number, to: number) => {
        const before = pages.length
        pages = pages.filter((at) => at < from || at >= to)
        return before - pages.length
      }
    }
    const state = createInitialState({ now: 1, newId: () => 'x' })
    const fake = fakeBrowser({ store: { get: () => state }, history: { of: () => log }, dispatch: () => undefined, isPrivate: () => true })
    expect((shell.forgetHistoryRange as (...args: unknown[]) => number).call(fake.self, 'hour', 'default', opened)).toBe(1)
    expect(pages).toEqual([opened + 30_000])
  })
})
