// The generic time zone and language of the strict mode (engine/generic-locale.ts): the commands one session is sent, how its answer is read, and
// the coordinator that asks a process again when the session that held it leaves. Stand-in sessions; that Chromium obeys them is the study's
// measure (docs/etude-mode-strict-fuseau-langue.md) and the engine test's to say again.

import { describe, expect, it, vi } from 'vitest'
import { applyGenericLocale, clearGenericLocale, GENERIC_LOCALE, ProcessLocales, type LocaleAnswer } from './generic-locale'
import { settle } from './protocol.test-support'

const REFUSAL = new Error('Another locale override is already in effect')

/** A session: what it was sent, and how its locale command answers. */
function sessionAnswering(locale: () => unknown = () => ({})) {
  const sent: Array<[string, object]> = []
  const send = vi.fn((method: string, params: object): Promise<unknown> => {
    sent.push([method, params])
    if (method !== 'Emulation.setLocaleOverride') return Promise.resolve({})
    try {
      return Promise.resolve(locale())
    } catch (error) {
      return Promise.reject(error)
    }
  })
  return { send, sent }
}

describe('the commands of one session', () => {
  it('sends the time zone, the locale and the language at once, in this order, and leaves the user agent as it is', () => {
    const { send, sent } = sessionAnswering()
    void applyGenericLocale(send, vi.fn())
    // All three are on the wire before any answer: what is sent after them on the session (letting a worker go) comes after.
    expect(sent).toEqual([
      ['Emulation.setTimezoneOverride', { timezoneId: 'UTC' }],
      ['Emulation.setLocaleOverride', { locale: 'en-US' }],
      ['Emulation.setUserAgentOverride', { userAgent: '', acceptLanguage: 'en-US,en' }]
    ])
    expect(GENERIC_LOCALE).toEqual({ timezoneId: 'UTC', locale: 'en-US', acceptLanguage: 'en-US,en' })
  })

  it('reads the answer of the locale: held when it took, refused (and not a failure) when another session of the process holds it', async () => {
    const failure = vi.fn()
    expect(await applyGenericLocale(sessionAnswering().send, failure)).toBe('held')
    const refused = sessionAnswering(() => {
      throw REFUSAL
    })
    expect(await applyGenericLocale(refused.send, failure)).toBe('refused')
    expect(failure).not.toHaveBeenCalled()
  })

  it('tells any other failure, and answers failed', async () => {
    const failure = vi.fn()
    const broken = sessionAnswering(() => {
      throw new Error('No target available')
    })
    expect(await applyGenericLocale(broken.send, failure)).toBe('failed')
    expect(failure).toHaveBeenCalledWith('Emulation.setLocaleOverride', expect.objectContaining({ message: 'No target available' }))

    const zone = vi.fn()
    const send = vi.fn((method: string): Promise<unknown> => (method === 'Emulation.setTimezoneOverride' ? Promise.reject(new Error('bad zone')) : Promise.resolve({})))
    expect(await applyGenericLocale(send, zone)).toBe('failed')
    expect(zone).toHaveBeenCalledWith('Emulation.setTimezoneOverride', expect.any(Error))
  })

  it('takes the three back with the commands the study measured', async () => {
    const { send, sent } = sessionAnswering()
    const failure = vi.fn()
    await clearGenericLocale(send, failure)
    expect(sent).toEqual([
      ['Emulation.setTimezoneOverride', { timezoneId: '' }],
      ['Emulation.setLocaleOverride', {}],
      ['Emulation.setUserAgentOverride', { userAgent: '', acceptLanguage: '' }]
    ])
    const refusing = vi.fn((): Promise<unknown> => Promise.reject(new Error('gone')))
    await clearGenericLocale(refusing, failure)
    expect(failure).toHaveBeenCalledTimes(3)
  })
})

/** A member of the coordinator whose answers are scripted, and the order in which members were asked. */
function members() {
  const asked: string[] = []
  const make = (id: string, process: string | null, page: boolean, answers: LocaleAnswer[]) => ({
    process,
    page,
    ask: (): Promise<LocaleAnswer> => {
      asked.push(id)
      return Promise.resolve(answers.shift() ?? 'refused')
    }
  })
  return { asked, make }
}

describe('the coordinator of the processes', () => {
  it('knows who holds a process from its answer', async () => {
    const locales = new ProcessLocales()
    const { make } = members()
    expect(await locales.join('a:', make('a:', '7', true, ['held']))).toBe('held')
    expect(await locales.join('b:', make('b:', '7', true, ['refused']))).toBe('refused')
    expect([locales.holds('a:'), locales.holds('b:')]).toEqual([true, false])
  })

  it('asks the process again when its holder leaves: the pages first, and nobody more once one holds', async () => {
    const locales = new ProcessLocales()
    const { asked, make } = members()
    await locales.join('a:', make('a:', '7', true, ['held']))
    await locales.join('a:W1', make('a:W1', '7', false, ['refused']))
    await locales.join('b:', make('b:', '7', true, ['refused', 'held']))
    await locales.join('b:W1', make('b:W1', '7', false, ['refused']))
    await locales.join('c:', make('c:', '9', true, ['held']))
    asked.length = 0
    locales.leave('a:')
    await settle()
    // The worker of page a joined before page b, and is still asked after it; the page of another process is not asked at all.
    expect(asked).toEqual(['b:'])
    expect(locales.holds('b:')).toBe(true)
  })

  it('asks the next one when the first asked does not take it, and asks a member of an unknown process whatever happens', async () => {
    const locales = new ProcessLocales()
    const { asked, make } = members()
    await locales.join('a:', make('a:', '7', true, ['held']))
    await locales.join('b:W1', make('b:W1', '7', false, ['refused', 'held']))
    await locales.join('b:F1', make('b:F1', null, false, ['held', 'refused']))
    await locales.join('d:', make('d:', '7', true, ['refused', 'failed']))
    asked.length = 0
    locales.leave('a:')
    await settle()
    expect(asked).toEqual(['d:', 'b:W1'])
    // A frame of another site may share any process: when it held one and leaves, every member that is not known to hold its own is asked.
    asked.length = 0
    locales.leave('b:F1')
    await settle()
    expect(asked).toEqual(['d:'])
  })

  it('asks nothing when a member that did not hold leaves', async () => {
    const locales = new ProcessLocales()
    const { asked, make } = members()
    await locales.join('a:', make('a:', '7', true, ['held']))
    await locales.join('a:W1', make('a:W1', '7', false, ['refused']))
    asked.length = 0
    locales.leave('a:W1')
    locales.leave('unknown')
    await settle()
    expect(asked).toEqual([])
    expect(locales.size).toBe(1)
  })

  it('lets a page and everything inside it leave at once: none of them is asked, the others of its process are', async () => {
    const locales = new ProcessLocales()
    const { asked, make } = members()
    await locales.join('page1:', make('page1:', '7', true, ['held']))
    await locales.join('page1:W1', make('page1:W1', '7', false, ['refused']))
    // A frame of the page in an unknown process would be asked whatever happens, if it were still there when the page leaves.
    await locales.join('page1:F1', make('page1:F1', null, false, ['refused']))
    await locales.join('page12:', make('page12:', '7', true, ['refused', 'held']))
    asked.length = 0
    locales.leaveAll('page1:')
    await settle()
    expect(asked).toEqual(['page12:'])
    // The prefix of a page is never the start of another page's: `page1:` does not take `page12:` with it.
    expect(locales.size).toBe(1)
  })

  it('asks the old process again when its holder moves to another one (a page that navigated to another process)', async () => {
    const locales = new ProcessLocales()
    const { asked, make } = members()
    await locales.join('a:', make('a:', '7', true, ['held', 'held']))
    await locales.join('b:', make('b:', '7', true, ['refused', 'held']))
    asked.length = 0
    await locales.join('a:', make('a:', '8', true, ['held']))
    await settle()
    expect(asked.sort()).toEqual(['a:', 'b:'])
    expect([locales.holds('a:'), locales.holds('b:')]).toEqual([true, true])
  })

  it('does not count a member that left before it answered', async () => {
    const locales = new ProcessLocales()
    let answer: (value: LocaleAnswer) => void = () => {}
    const slow = { process: '7', page: true, ask: () => new Promise<LocaleAnswer>((resolve) => (answer = resolve)) }
    const asked = locales.join('a:', slow)
    locales.leave('a:')
    answer('held')
    expect(await asked).toBe('held')
    expect([locales.holds('a:'), locales.size]).toEqual([false, 0])
  })
})
