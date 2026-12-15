// @vitest-environment happy-dom
// In the results of a search, « Ouvrir dans … » is under the text of its row, never an item of the row: a row with « Voir l’effet » and no long text put the
// button beside the label, which was left one word a line (the mini window shortcut, trials of 1.1.18).

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('./api', () => ({ api: () => new Proxy({}, { get: () => () => Promise.resolve(undefined) }), useSnapshot: () => null }))

import { defaultSettings } from '@shared/model'
import { IllustrationContext, PaneContext, SearchingContext, SettingsStateContext } from './settings-context'
import { Check, FeatureCheck } from './settings-parts'
import settingsCss from './settings.css?raw'

describe('a row with « Voir l’effet », in the results of a search', () => {
  it('keeps « Ouvrir dans … » in the column of its text, and its label on the switch', () => {
    const row = createElement(Check, { settingKey: 'littleArcShortcut', label: 'Nom', hint: 'Aide', checked: true, onChange: () => undefined })
    const drawn = renderToStaticMarkup(
      createElement(SearchingContext.Provider, { value: { searching: true, jump: () => undefined } },
        createElement(PaneContext.Provider, { value: 'keyboard' as never },
          createElement(IllustrationContext.Provider, { value: { open: null, toggle: () => undefined } }, row)))
    )
    expect(drawn).toContain('pref-illus-button')
    const column = /<div class="pref-label"><label class="pref-label-fill" for="([^"]+)">.*?<\/label><button type="button" class="pref-open">.*?<\/button><\/div><div class="pref-control">/.exec(drawn)
    expect(column, drawn).not.toBeNull()
    expect(drawn).toContain(`<input id="${column![1]}" type="checkbox"`)
  })
})

// The style that fills the column is for that row alone. Given to every split row, it sent the dot « modified » and the « i » of 106 rows under the name.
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
    host.innerHTML = renderToStaticMarkup(createElement(SettingsStateContext.Provider, { value: modified }, createElement(IllustrationContext.Provider, { value: { open: null, toggle: noop } }, row)))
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

  it('fills its column in a row with « Voir l’effet » and no long text, where the dot is inside it', () => {
    expect(drawn(createElement(Check, { settingKey: 'littleArcShortcut', label: 'Nom', hint: 'Aide', checked: true, onChange: noop })).display).toBe('block')
  })
})
