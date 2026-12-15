// The place of the page of a call that is out (CallAway.tsx) against the design handoff (docs/refonte/SPEC.md § 4.13 and § 14). Read as files, in the node
// environment: the page's stylesheets and the handoff are not in the DOM of the component test (call-window.test.ts).

import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { setLanguage, t } from '@shared/i18n'

afterEach(() => setLanguage('fr'))

// Design handoff § 4.13 and § 14: the tab whose call is out shows the empty state with the words of the handoff (textes.csv, rows `empty.callMoved.*`):
// a title in 15/600 that fits its room of 40 characters, one sentence of 60 at most, and the two buttons.
describe('the place of the page of a call that is out, against the handoff', () => {
  const handoff = readFileSync(new URL('../../docs/refonte/textes/textes.csv', import.meta.url), 'utf8')
  /** The apostrophe of the handoff is the straight one; the catalogue writes the typographic one. */
  const straight = (text: string): string => text.replace(/’/g, "'")

  it('says the title and the sentence of the handoff, in French, and keeps both within their room in every language', () => {
    for (const language of ['fr', 'en', 'es'] as const) {
      setLanguage(language)
      expect(t('call-window.dans-la-mini-fenetre').length, `${language} title`).toBeLessThanOrEqual(40)
      expect(t('call-window.sous-titre').length, `${language} sentence`).toBeLessThanOrEqual(60)
    }
    setLanguage('fr')
    expect(handoff).toContain(`empty.callMoved.title,Onglet dont l'appel est sorti,${straight(t('call-window.dans-la-mini-fenetre'))},`)
    expect(handoff).toContain(`"${straight(t('call-window.sous-titre'))}"`)
  })

  it('draws its two buttons with the rules of the buttons of the interface: the old rules of the shell do not reach them, and a narrow window wraps them', () => {
    const shell = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
    // `.floating-away-actions button { border… }` would out-weigh `.lu-btn` and turn the main button's hover into a grey one.
    const reaching = [...shell.matchAll(/(\.floating-away-actions\s+button[^{]*)\{/g)].map((match) => match[1]!.trim()).filter((selector) => !selector.includes(':not(.lu-btn)'))
    expect(reaching).toEqual([])
    expect(readFileSync(new URL('./call-away.css', import.meta.url), 'utf8')).toMatch(/\.floating-away-actions\s*\{[^}]*flex-wrap:\s*wrap/)
  })
})

