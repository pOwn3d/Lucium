// The error page is written into the `chrome-error:` document with the language of the interface, so a screen reader reads it with the right voice.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { FakeContents, FakeCover, fakeHost } from './page-errors.test-support'
import { setLanguage } from '@shared/i18n'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub({ clipboard: { writeText: vi.fn() }, shell: { openExternal: vi.fn(async () => undefined) } }))
vi.mock('./page-cover', async () => ({ PageCover: (await import('./page-errors.test-support')).FakeCover }))

const { PageErrors } = await import('./error-pages')

afterEach(() => setLanguage('fr'))

describe('the language of the error page', () => {
  it.each(['fr', 'en', 'es'] as const)('writes lang="%s" when the interface is in that language', (language) => {
    setLanguage(language)
    const wc = new FakeContents()
    new PageErrors(wc as never, fakeHost() as never)
    wc.fail('https://down.example/', -105, 'ERR_NAME_NOT_RESOLVED')
    expect(FakeCover).toBeDefined()
    expect(wc.scripts.at(-1)).toContain(`document.documentElement.lang = "${language}"`)
  })
})
