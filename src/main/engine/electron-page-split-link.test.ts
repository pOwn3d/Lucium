// « Open in a split view » in the menu of a link: offered where the shell can do it (a tab), for a web link only. What the shell then does:
// shell/split-link.test.ts.

import { describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { itemLabelled, makePage } from './electron-page.test-support'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const LINK = 'https://autre.example/article'
const label = (): string => t('engine.ouvrir-le-lien-dans-une-vue-scindee')

describe('the split view entry of the menu of a link', () => {
  it('asks the shell to open the link beside the page', async () => {
    const { wc, events } = await makePage({ events: { canOpenInSplit: () => true } })
    itemLabelled(wc.rightClick({ linkURL: LINK }), label())!.click!()
    expect(events.openWindow).toHaveBeenLastCalledWith(LINK, 'split')
  })

  it('is not offered for a link that is not a web one', async () => {
    const { wc } = await makePage({ events: { canOpenInSplit: () => true } })
    for (const linkURL of ['mailto:a@exemple.fr', 'file:///etc/hosts', 'javascript:void(0)']) expect(itemLabelled(wc.rightClick({ linkURL }), label()), linkURL).toBeUndefined()
  })

  it('is not offered where the page has no split view (a preview, a mini window)', async () => {
    const { wc } = await makePage()
    expect(itemLabelled(wc.rightClick({ linkURL: LINK }), label())).toBeUndefined()
  })
})
