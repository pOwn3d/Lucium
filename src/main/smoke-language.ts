// Engine check of the change of language while Lucium runs: the main process reads the catalogue of the language when it is asked for, the window
// loads its own before it draws the next state (main/catalogues.ts, renderer/catalogues.ts). No unit test sees the two bundles do it.

import { tIn, type Language } from '@shared/i18n'
import type { SmokeContext } from './smoke'
import { waiterOf } from './smoke-kit'

const waitFor = waiterOf(6000, 60)

export async function smokeLanguage({ browser, store, win }: SmokeContext, check: (name: string, ok: boolean, detail?: string) => void): Promise<void> {
  const { interfaceTranslated, language } = store.get().settings
  const shown = (): Promise<string> => win.webContents.executeJavaScript(`document.documentElement.lang + ' ' + (document.querySelector('.new-tab-label')?.textContent ?? '')`) as Promise<string>
  try {
    for (const wanted of ['fr', 'en', 'es', 'fr'] as const satisfies readonly Language[]) {
      browser.dispatch({ type: 'settings/update', patch: { interfaceTranslated: true, language: wanted } })
      const expected = `${wanted} ${tIn(wanted, 'sidebar.nouvel-onglet')}`
      await waitFor(async () => (await shown()) === expected)
      const found = await shown()
      check(`the window reads "${wanted}" after the change of language`, found === expected, found)
    }
  } finally {
    browser.dispatch({ type: 'settings/update', patch: { interfaceTranslated, language } })
  }
}
