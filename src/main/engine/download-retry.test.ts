import { describe, expect, it } from 'vitest'
import { DocumentMethods, DownloadRetries, addressToAskAgain } from './download-retry'

const LINK = 'https://files.example/sw/42'
const unseen = (): undefined => undefined

describe('the address to ask again', () => {
  it('is the first one, not the one a redirection gave', () => {
    expect(addressToAskAgain([LINK, 'https://cdn.example/?token=1'], () => 'GET', [])).toBe(LINK)
  })

  it('is none for the answer to a form, and for what is not on the web', () => {
    expect(addressToAskAgain([LINK], () => 'POST', [])).toBeNull()
    for (const url of ['blob:https://files.example/1', 'data:text/plain,a', 'file:///tmp/a']) expect(addressToAskAgain([url], unseen, [])).toBeNull()
    expect(addressToAskAgain([], unseen, [])).toBeNull()
  })

  it('is none for a file a worker of the site makes: no request went to the server for it', () => {
    expect(addressToAskAgain([LINK], unseen, ['https://files.example/sw/'])).toBeNull()
    // The worker let it through to the server, or it is another site's.
    expect(addressToAskAgain([LINK], () => 'GET', ['https://files.example/sw/'])).toBe(LINK)
    expect(addressToAskAgain([LINK], unseen, ['https://other.example/'])).toBe(LINK)
  })
})

describe('what is remembered', () => {
  it('is the last method of an address, by session, for a bounded number of them', () => {
    const [methods, one, two] = [new DocumentMethods(), {}, {}]
    methods.note(one, LINK, 'POST')
    methods.note(one, LINK, 'get')
    expect([methods.of(one, `${LINK}#part`), methods.of(two, LINK)]).toEqual(['GET', undefined])
    for (let i = 0; i < 64; i++) methods.note(one, `https://a.example/${i}`, 'GET')
    expect([methods.of(one, LINK), methods.of(one, 'https://a.example/63')]).toEqual([undefined, 'GET'])
    methods.forget(one)
    expect(methods.of(one, 'https://a.example/63')).toBeUndefined()
  })

  it('goes with the private window, and a click on the page is a download of its own', async () => {
    const retries = new DownloadRetries<{ downloadURL(url: string): void }>()
    const ses = { downloadURL: () => undefined }
    retries.keep('dl-1', ses, LINK)
    const asked = retries.ask('dl-1')
    expect(retries.take(ses, {}, [LINK])).toBeNull()
    expect(retries.take({ downloadURL: () => undefined }, null, [LINK])).toBeNull()
    retries.forgetSession(ses)
    expect([await asked, await retries.ask('dl-1')]).toEqual([false, false])
  })

  it('goes with its row, even while it is asked again: what begins then never takes the id of a row that was removed', async () => {
    const retries = new DownloadRetries<{ downloadURL(url: string): void }>()
    const ses = { downloadURL: () => undefined }
    retries.keep('dl-1', ses, LINK)
    const asked = retries.ask('dl-1')
    retries.forget('dl-1')
    expect(retries.take(ses, null, [LINK])).toBeNull()
    expect(await asked).toBe(false)
  })
})
