// A form with `method=post target=_blank`: what was typed goes to the new tab with the address. The real handler of the page runs over fakes.

import { describe, expect, it, vi } from 'vitest'
import { postReplayOf } from '@shared/popup'
import { makePage } from './electron-page.test-support'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const data = [{ type: 'rawData', bytes: Buffer.from('mois=12') }]
const postBody = { contentType: 'application/x-www-form-urlencoded', data }
const from = (url: string) => ({ url, policy: 'strict-origin-when-cross-origin' })

describe('a form sent to a new tab', () => {
  it('hands the shell what it sends, with the address', async () => {
    const { wc, events } = await makePage()
    wc.url = 'https://banque.example/comptes'
    wc.click()
    expect(wc.open('https://banque.example/releve', { postBody, referrer: from('https://banque.example/comptes') })).toEqual({ action: 'deny' })
    expect(events.openWindow).toHaveBeenCalledExactlyOnceWith('https://banque.example/releve', 'foreground', true, 'foreground-tab', '', {
      data,
      headers: 'content-type: application/x-www-form-urlencoded',
      referrer: from('https://banque.example/comptes')
    })
  })

  it('keeps the boundary of a form with files', () => {
    const post = postReplayOf({ url: 'https://a.example/x', referrer: from('https://a.example/'), postBody: { contentType: 'multipart/form-data', boundary: '----WebKitFormBoundaryAb1', data } })
    expect(post?.headers).toBe('content-type: multipart/form-data; boundary=----WebKitFormBoundaryAb1')
  })

  it.each([
    ['another site', 'https://ailleurs.example/', postBody],
    ['the same site over http', 'http://banque.example/', postBody],
    ['a page that sends no referrer', '', postBody],
    ['a content type that would start another header', 'https://banque.example/', { ...postBody, contentType: 'text/plain\r\nCookie: a=b' }],
    ['a boundary that would start another header', 'https://banque.example/', { ...postBody, boundary: 'x\r\nCookie: a=b' }]
  ])('is opened by its address alone when it comes from %s', (_what, referrer, body) => {
    expect(postReplayOf({ url: 'https://banque.example/releve', referrer: from(referrer), postBody: body })).toBeUndefined()
  })
})

describe('the load of the new tab', () => {
  it('sends the form as Electron takes it', async () => {
    const { page, wc } = await makePage()
    const loadURL = vi.fn(async () => undefined)
    Object.assign(wc, { loadURL })
    const post = { data, headers: 'content-type: application/x-www-form-urlencoded', referrer: from('https://banque.example/') }
    page.loadURL('https://banque.example/releve', post)
    await vi.waitFor(() => expect(loadURL).toHaveBeenCalledWith('https://banque.example/releve', { postData: data, extraHeaders: post.headers, httpReferrer: post.referrer }))
  })
})
