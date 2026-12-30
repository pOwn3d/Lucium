// A reload of the answer to a form. Chromium asks before it sends the form again and Electron has no such question, so nothing happened: the page now says so.
// The real ElectronPage over a fake web contents, and the rule on its own.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { makePage } from './electron-page.test-support'
import { FormAnswers, formAnswers } from './form-answers'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

afterEach(() => vi.restoreAllMocks())

describe('which pages are the answer to a form', () => {
  it('takes the last request of the document: a form answered by a redirect ends on a GET, and reloads as any page', () => {
    const answers = new FormAnswers()
    answers.requested(1, 'POST')
    expect(answers.has(1)).toBe(false)
    answers.settled(1)
    expect(answers.has(1)).toBe(true)
    answers.requested(1, 'POST')
    answers.requested(1, 'GET')
    answers.settled(1)
    expect(answers.has(1)).toBe(false)
  })

  it('forgets it with another document (one from the cache makes no request), an address given without a load, or the page', () => {
    const answers = new FormAnswers()
    const posted = () => {
      answers.requested(1, 'POST')
      answers.settled(1)
    }
    posted()
    answers.settled(1)
    expect(answers.has(1)).toBe(false)
    posted()
    answers.movedInPage(1)
    expect(answers.has(1)).toBe(false)
    posted()
    answers.forget(1)
    expect(answers.has(1)).toBe(false)
    answers.requested(undefined, 'POST')
    answers.settled(1)
    expect(answers.has(1)).toBe(false)
  })
})

describe('a page asked to reload', () => {
  const posted = async (formKept = vi.fn()) => {
    const made = await makePage({ events: { formKept } })
    formAnswers.requested(made.wc.id, 'POST')
    made.wc.emit('did-navigate', {}, 'https://site.example/pay', 200)
    return { ...made, formKept }
  }

  it('says that the form is not sent again, with the way back when there is one', async () => {
    const { page, wc, formKept } = await posted()
    expect(page.tellFormKept()).toBe(true)
    expect(formKept).toHaveBeenLastCalledWith(null)
    vi.spyOn(wc.navigationHistory, 'canGoBack').mockReturnValue(true)
    page.tellFormKept()
    const back = formKept.mock.lastCall?.[0] as () => void
    back()
    expect(wc.navigationHistory.goBack).toHaveBeenCalled()
  })

  it('knows a form whose load failed, not one given up for another load', async () => {
    const { page, wc } = await makePage({ events: { formKept: vi.fn() } })
    formAnswers.requested(wc.id, 'POST')
    wc.emit('did-fail-load', {}, -3, '', 'https://site.example/pay', true)
    expect(page.tellFormKept()).toBe(false)
    wc.emit('did-fail-load', {}, -106, '', 'https://site.example/pay', false)
    expect(page.tellFormKept()).toBe(false)
    wc.emit('did-fail-load', {}, -106, '', 'https://site.example/pay', true)
    expect(page.tellFormKept()).toBe(true)
  })

  it('reloads any other page, and one whose shell has nowhere to say it', async () => {
    const { page, wc } = await posted()
    wc.emit('did-navigate-in-page', {}, 'https://site.example/pay#a', false)
    expect(page.tellFormKept()).toBe(true)
    wc.emit('did-navigate-in-page', {}, 'https://site.example/pay#a', true)
    expect(page.tellFormKept()).toBe(false)
    const mute = await makePage()
    formAnswers.requested(mute.wc.id, 'POST')
    mute.wc.emit('did-navigate', {}, 'https://site.example/pay', 200)
    expect(mute.page.tellFormKept()).toBe(false)
  })

  it('forgets a page that is gone', async () => {
    const { wc } = await posted()
    const { id } = wc
    wc.emit('destroyed')
    expect(formAnswers.has(id)).toBe(false)
  })
})
