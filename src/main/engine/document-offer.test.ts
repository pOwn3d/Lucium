import { describe, expect, it, vi } from 'vitest'
import { offerFor, type OfferPage } from './document-offer'

function page(url: string, over: Partial<OfferPage> = {}) {
  const run = vi.fn(async (_world: number, _scripts: { code: string }[]): Promise<unknown> => '# Titre')
  const wc: OfferPage = { isDestroyed: () => false, getURL: () => url, on: () => undefined, executeJavaScriptInIsolatedWorld: run, insertCSS: vi.fn(async () => ''), ...over }
  return { wc, run }
}

describe('the band of a raw file, laid by the engine', () => {
  it('runs nothing in a page whose address is no such file', async () => {
    const { wc, run } = page('https://a.test/page')
    await offerFor(wc, false)
    expect(run).not.toHaveBeenCalled()
    expect(wc.insertCSS).not.toHaveBeenCalled()
  })

  it('probes a Markdown file, then lays the band', async () => {
    const { wc, run } = page('https://a.test/notes.md')
    await offerFor(wc, false)
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('lays nothing when the page went elsewhere while it was read', async () => {
    let url = 'https://a.test/notes.md'
    const { wc, run } = page(url, { getURL: () => url })
    run.mockImplementationOnce(async () => ((url = 'https://b.test/'), '# Titre'))
    await offerFor(wc, false)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('says in the log that the band could not be laid', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { wc } = page('https://a.test/d.json', { insertCSS: async () => Promise.reject(new Error('refused')) })
    await offerFor(wc, false)
    expect(warn).toHaveBeenCalledWith('[document offer] the band could not be laid:', 'refused')
    warn.mockRestore()
  })
})
