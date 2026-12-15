// @vitest-environment happy-dom
// In the results of a search, « Ouvrir dans … » is under the text of its row, never an item of the row: it put the button beside the label, which was
// left one word a line (the mini window shortcut, trials of 1.1.18).

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('./api', () => ({ api: () => new Proxy({}, { get: () => () => Promise.resolve(undefined) }), useSnapshot: () => null }))

import { defaultSettings } from '@shared/model'
import { PaneContext, SearchingContext, SettingsStateContext } from './settings-context'
import { Check, FeatureCheck } from './settings-parts'
import settingsCss from './settings.css?raw'

describe('a row, in the results of a search', () => {
  it('keeps « Ouvrir dans … » in the column of its text, and its label on the switch', () => {
    const row = createElement(Check, { settingKey: 'littleArcShortcut', label: 'Nom', hint: 'Aide', checked: true, onChange: () => undefined })
    const drawn = renderToStaticMarkup(
      createElement(SearchingContext.Provider, { value: { searching: true, jump: () => undefined } },
        createElement(PaneContext.Provider, { value: 'keyboard' as never },
          row))
    )
    expect(drawn).not.toContain('pref-illus-button')
    // Inside the column of the text, before the control; and no « Voir l’effet » button beside the switch (SPEC § 8.3).
    expect(drawn).toMatch(/<div class="pref-label">Nom.*<button type="button" class="pref-open">Ouvrir dans [^<]*<\/button><\/div><input type="checkbox"/)
  })
})

// The dot « modified » and the « i » follow the label on its line in every split row.
describe('the label of a split row', () => {
  const noop = (): void => undefined
  const modified = { ...defaultSettings(), littleArcShortcut: !defaultSettings().littleArcShortcut }

  /**
   * Draws a row under the sheet of the Settings and reads how its label is laid out, and what follows it on its line (§ 8.2: the label, its ⓘ when
   * it has a long help, then « Modifié »; the help itself is hidden until the ⓘ opens it).
   */
  function drawn(row: ReturnType<typeof createElement>): { display: string; dotFollows: boolean; learnFollows: boolean } {
    const style = document.head.appendChild(document.createElement('style'))
    style.textContent = settingsCss
    const host = document.body.appendChild(document.createElement('div'))
    host.innerHTML = renderToStaticMarkup(createElement(SettingsStateContext.Provider, { value: modified }, row))
    const label = host.querySelector('.pref-check-split label')!
    const shown = (element: Element | null): Element | null => (element && element.hasAttribute('hidden') ? shown(element.nextElementSibling) : element)
    const after = shown(label.nextElementSibling)
    const learn = after?.classList.contains('pref-learn') ? after : null
    const dot = learn ? shown(learn.nextElementSibling) : after
    const found = { display: getComputedStyle(label).display, dotFollows: dot?.className === 'pref-changed', learnFollows: learn !== null }
    host.remove()
    style.remove()
    return found
  }

  it('stays on the line of its « Modifié » in a row with « En savoir plus » (its ⓘ between them) and in a line of « Fonctions en option »', () => {
    const more = drawn(createElement(Check, { settingKey: 'littleArcShortcut', label: 'Nom', more: 'Long texte', checked: true, onChange: noop }))
    const feature = drawn(createElement(FeatureCheck, { settingKey: 'littleArcShortcut', label: 'Nom', hint: 'Aide', costs: ['Coût'], checked: true, onChange: noop }))
    expect(more.learnFollows).toBe(true)
    expect(feature.learnFollows).toBe(false)
    for (const row of [more, feature]) {
      expect(row.dotFollows).toBe(true)
      expect(row.display).not.toBe('block')
    }
  })
})
