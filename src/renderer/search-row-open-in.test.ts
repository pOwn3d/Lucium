// In the results of a search, « Ouvrir dans … » is under the text of its row, never an item of the row: a row with « Voir l’effet » and no long text put the
// button beside the label, which was left one word a line (the mini window shortcut, trials of 1.1.18).

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('./api', () => ({ api: () => new Proxy({}, { get: () => () => Promise.resolve(undefined) }), useSnapshot: () => null }))

import { IllustrationContext, PaneContext, SearchingContext } from './settings-context'
import { Check } from './settings-parts'

describe('a row with « Voir l’effet », in the results of a search', () => {
  it('keeps « Ouvrir dans … » in the column of its text, and its label on the switch', () => {
    const row = createElement(Check, { settingKey: 'littleArcShortcut', label: 'Nom', hint: 'Aide', checked: true, onChange: () => undefined })
    const drawn = renderToStaticMarkup(
      createElement(SearchingContext.Provider, { value: { searching: true, jump: () => undefined } },
        createElement(PaneContext.Provider, { value: 'keyboard' as never },
          createElement(IllustrationContext.Provider, { value: { open: null, toggle: () => undefined } }, row)))
    )
    expect(drawn).toContain('pref-illus-button')
    const column = /<div class="pref-label"><label for="([^"]+)">.*?<\/label><button type="button" class="pref-open">.*?<\/button><\/div><div class="pref-control">/.exec(drawn)
    expect(column, drawn).not.toBeNull()
    expect(drawn).toContain(`<input id="${column![1]}" type="checkbox"`)
  })
})
