// @vitest-environment happy-dom
// The scripts the engine suites run in a window to read and to drive a drop-down of the interface (smoke-kit.ts, dropDownValueOf and chooseInDropDown),
// run here on a document drawn as renderer/ui/Select.tsx draws one, and held to that component's source: the suites cannot be run without a real window,
// so this is what keeps them from reading a markup the component no longer has.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { chooseInDropDown, dropDownValueOf } from './smoke-kit'

/** Runs a script as the window does: an expression whose value is the answer. */
const run = <T>(script: string): T => (0, eval)(script) as T

const BUTTON = '[role="combobox"][aria-label="Mode de veille"]'

/**
 * One drop-down as the component draws it (the list is in the page, hidden, while it is closed), and what its options do when clicked: the real one
 * calls `onChange` and draws the new value, which is what the stand-in does with `data-value`.
 */
function dropDown({ disabled = false, offOption = false }: { disabled?: boolean; offOption?: boolean } = {}): { chosen: string[] } {
  document.body.innerHTML = `
    <div class="lu lu-select">
      <button type="button" role="combobox" aria-label="Mode de veille" aria-controls="list" aria-expanded="false" data-value="discard"${disabled ? ' aria-disabled="true"' : ''}>Libérer la mémoire</button>
      <div id="list" role="listbox" aria-label="Mode de veille" hidden>
        <div role="option" data-value="discard" aria-selected="true">Libérer la mémoire</div>
        <div role="option" data-value="freeze" aria-selected="false"${offOption ? ' aria-disabled="true"' : ''}>Geler</div>
      </div>
    </div>`
  const chosen: string[] = []
  for (const option of document.querySelectorAll<HTMLElement>('[role="option"]')) {
    option.addEventListener('click', () => {
      chosen.push(option.dataset.value!)
      document.querySelector<HTMLElement>(BUTTON)!.dataset.value = option.dataset.value
    })
  }
  return { chosen }
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('the script that reads a drop-down of the interface', () => {
  it('answers the value it shows, and null where the page has no such drop-down', () => {
    expect(run(dropDownValueOf(BUTTON))).toBeNull()
    dropDown()
    expect(run(dropDownValueOf(BUTTON))).toBe('discard')
    expect(run(dropDownValueOf('[role="combobox"][aria-label="Autre"]'))).toBeNull()
  })
})

describe('the script that chooses an option of a drop-down of the interface', () => {
  // Guard: the option is clicked in a list that is closed, as the component takes it; a script that opened the list first, or set a value on the button, chose nothing.
  it('clicks the option of that value in its closed list, and the value shown follows', () => {
    const { chosen } = dropDown()
    expect(run(chooseInDropDown(BUTTON, 'freeze'))).toBe('ok')
    expect(chosen).toEqual(['freeze'])
    expect(run(dropDownValueOf(BUTTON))).toBe('freeze')
  })

  it('says why nothing was chosen: no such drop-down, one that is off, no such option, an option that is off', () => {
    expect(run(chooseInDropDown(BUTTON, 'freeze'))).toBe('missing')
    const off = dropDown({ disabled: true })
    expect(run(chooseInDropDown(BUTTON, 'freeze'))).toBe('disabled')
    expect(off.chosen).toEqual([])
    const plain = dropDown()
    expect(run(chooseInDropDown(BUTTON, 'never'))).toBe('no such option')
    expect(plain.chosen).toEqual([])
    const greyed = dropDown({ offOption: true })
    expect(run(chooseInDropDown(BUTTON, 'freeze'))).toBe('option disabled')
    expect(greyed.chosen).toEqual([])
  })

  it('takes the value as it is, quotes and brackets included', () => {
    document.body.innerHTML = `<button role="combobox" aria-label="x" aria-controls="l" data-value=""></button><div id="l" role="listbox" hidden><div role="option" data-value="a&quot;]b">A</div></div>`
    const chosen: string[] = []
    document.querySelector('[role="option"]')!.addEventListener('click', () => chosen.push('a"]b'))
    expect(run(chooseInDropDown('[role="combobox"]', 'a"]b'))).toBe('ok')
    expect(chosen).toEqual(['a"]b'])
  })
})

describe('the markup the scripts rely on', () => {
  // The scripts read what the component draws: if it stops drawing one of these, the suites would find no drop-down and no option.
  const component = readFileSync(join(__dirname, '../renderer/ui/Select.tsx'), 'utf8')

  it.each(['role="combobox"', 'role="listbox"', 'role="option"', 'aria-controls={listId}', 'id={listId}', 'data-value={String(value)}', 'data-value={String(option.value)}', "aria-disabled={disabled || undefined}", "aria-disabled={option.disabled || undefined}"])('is still in Select.tsx: %s', (fragment) => {
    expect(component).toContain(fragment)
  })
})
