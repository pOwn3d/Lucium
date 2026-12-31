// The command bar of the page annotation (page-annotate-command.html, page-annotate-command.ts). The script runs against the page as soon as it is loaded
// (no window here): what it shows is worked out in page-annotate-command-view.ts and tested as such. The page is read as a stylesheet: its rules are the
// contract of the layout of the bar, as stylesheets.test.ts does for the sheets of the interface.

import { BAR_EDGES } from '@shared/annotate-bar'
import { DEFAULT_AUTO_CLEAR_SECONDS } from '@shared/annotate-auto-clear'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setKeyPlatform, setLanguage, t } from '@shared/i18n'
import { languageFromAddress } from './document-language'
import { LASER_STYLES, type BarDrag } from '@shared/page-annotate'
import { barMetricVars } from '@shared/annotate-bar'
import html from './page-annotate-command.html?raw'
import script from './page-annotate-command.ts?raw'
import { annotateView, hintShown, EDIT_ICON, nameEdit, autoClearButton, autoClearChoices, barEdgeChoices, clearKeys, keyCapsules, letterKeysOf, hiddenSpan, strokedIcon, type ElementMaker, dismissesHint, gripDrag, gripKeyAction, laserChips, laserChoices, toolPressed, menuAnchorUnder, modeAfterChoice, modeButtonTitle, cursorKeys, popoverKey } from './page-annotate-command-view'
import { frenchSpaces } from '@shared/french-typography'

beforeEach(() => setLanguage('fr'))
afterEach(() => {
  setKeyPlatform(undefined)
  setLanguage('fr')
})

// Away from macOS the bar named ⌥⌘P and ⌥⌘⌫, keys that are not there (trials of 1.1.18).
describe('the keys the bar names', () => {
  const root = { lang: 'fr', hasAttribute: () => false }

  it.each(['linux', 'win32'])('are those of %s once the address says it, in the button, the tooltips and the sentences', async (platform) => {
    await languageFromAddress(root, `?lang=fr&platform=${platform}`)
    // Ctrl+Alt is AltGr on Windows: the press has Shift there.
    expect(cursorKeys()).toBe(platform === 'win32' ? 'Ctrl+Alt+Maj+P' : 'Ctrl+Alt+P')
    const said = [modeButtonTitle('draw'), modeButtonTitle('pass'), clearKeys(true).page.join(', '), clearKeys(false).all.join(', ')]
    for (const text of said) expect(text).not.toMatch(/[⌘⌥⇧⌃⌫]/)
    expect(clearKeys(true).page).toEqual([`Ctrl+Alt+${t('platform.retour-arriere')}`, 'E'])
  })

  it('stay those of macOS there', async () => {
    await languageFromAddress(root, '?lang=fr&platform=darwin')
    expect(cursorKeys()).toBe('⌥⌘P')
    expect(clearKeys(false).all).toEqual(['⇧⌥⌘⌫'])
  })

  it('are not written by hand in the script', async () => {
    const script = readFileSync(join(__dirname, 'page-annotate-command.ts'), 'utf8')
    expect(script).toContain("setTip(modeButton, t('page-annotate.curseur'), keyCapsules(cursorKeys()))")
  })

})

describe('the laser looks in the bar', () => {
  // Guard: the looks are listed, each with its preview (a dot class). Without the list, a look could be missing from the bar while the layer draws it.
  it('has one chip per look the layer draws, in the order of the list, each named', () => {
    const chips = laserChips()
    expect(chips.map((chip) => chip.style)).toEqual([...LASER_STYLES])
    for (const chip of chips) {
      expect(chip.label, chip.style).not.toBe('')
      expect(chip.dotClass.split(' ')).toEqual(['page-annotate-dot', `page-annotate-dot-${chip.style}`])
    }
    // The light look is for dark backgrounds only: its title says so.
    expect(chips.find((chip) => chip.style === 'lumiere')?.title).toBe(t('page-annotate.laser-lumiere-titre'))
  })

  // Guard: a look that the layer draws and the main process keeps (LASER_STYLES) has its preview styled in the page. Without the rule, the chip of a new
  // look is an empty button in the selector.
  it.each(LASER_STYLES)('the page styles the preview of the look %s', (look) => {
    expect(html).toMatch(new RegExp(`\\.page-annotate-dot-${look}\\s*\\{`))
  })

  // Guard: the looks are a menu beside the laser, each named, the one main keeps checked: the bar keeps its length whatever the tool.
  it('offers each look by name in its menu, and checks the one main keeps', () => {
    for (const look of LASER_STYLES) {
      const choices = laserChoices(look)
      expect(choices.map((c) => c.label)).toEqual(laserChips().map((chip) => chip.label))
      expect(choices.filter((c) => c.checked).map((c) => c.style)).toEqual([look])
    }
    expect(script).toContain("popoverButton(laser, 'laser')")
    expect(script).toContain('chooseLaser(style)\n        closePopover()')
    expect(html).not.toContain('page-annotate-styles')
  })
})

describe('one active tool', () => {
  // Guard: in Cursor mode the page has the pointer: no tool stays pressed beside the Cursor button.
  it('presses a tool only while drawing', () => {
    expect(toolPressed('draw', true)).toBe(true)
    expect(toolPressed('pass', true)).toBe(false)
    expect(toolPressed('draw', false)).toBe(false)
    expect(script).toContain("toolPressed(state.mode, button.dataset['value'] === state.brush.tool)")
    expect(script).toContain('toolPressed(state.mode, isPageShape(state.brush.tool))')
  })
})

describe('the eraser and the thickness', () => {
  // Guard: the tooltip says what the eraser takes, and names no key: E clears the whole page.
  it('says that the eraser takes a whole stroke, without a key, in the three languages', () => {
    expect(script).toContain("setTip(button, t('page-annotate.gomme-aide'))")
    expect(t('page-annotate.gomme-aide')).toBe(frenchSpaces('Gomme : efface un trait entier'))
    for (const language of ['en', 'es'] as const) {
      setLanguage(language)
      expect(t('page-annotate.gomme-aide')).not.toBe('page-annotate.gomme-aide')
      expect(t('page-annotate.gomme-aide')).not.toMatch(/\bE\b/)
    }
  })

  // Guard: the thickness in use is drawn on the colour button, under the dot in the column.
  it('shows the thickness with the colour', () => {
    expect(script).toContain('hiddenSpan(document, `page-annotate-line page-annotate-line-${state.brush.width}`)')
    expect(html).toMatch(/\[data-layout='column'\] \.page-annotate-group > #page-annotate-color \{\s*flex-direction: column;/)
  })
})

describe('the timer button of the automatic clearing', () => {
  // Guard: the button says its state in its accessible name and shows the delay beside its icon while the clearing is on; off, the icon is alone. Without
  // the name, a screen reader would read a bare icon whose meaning changes with each click.
  it('names its state in a whole sentence and shows the delay while on, in French and in English', () => {
    expect(autoClearButton(0)).toMatchObject({ on: false, text: '', label: t('page-annotate.effacement-auto-desactive') })
    const on = autoClearButton(5)
    expect(on).toMatchObject({ on: true, text: frenchSpaces('5 s'), label: 'Effacement automatique après 5 secondes sans activité' })
    expect(on.title.startsWith(`${on.label} · `)).toBe(true)
    setLanguage('en')
    expect(autoClearButton(0).label).toBe('Automatic clearing: off')
    expect(autoClearButton(30)).toMatchObject({ text: '30 s', label: 'Automatic clearing after 30 seconds without activity' })
  })

  // Guard: the delays are chosen from the options of the grip, which shows the delay while the clearing is on: a state never hidden in a closed menu.
  it('is chosen in the options, and shown on the grip while on', () => {
    expect(html).not.toContain('id="page-annotate-timer"')
    expect(script).toContain("void api.openPopover({ popover: 'timer', x: 0, y: 0 })")
    expect(script).toContain('void api.setAutoClear(value)')
    expect(script).toContain("grip.setAttribute('aria-description', clearing.label)")
    expect(script).toContain("grip.append(hiddenSpan(document, 'page-annotate-timer-delay', clearing.text))")
  })
})

describe('the menus of the timer and of the position', () => {
  const script = readFileSync(join(__dirname, 'page-annotate-command.ts'), 'utf8')

  // Guard: the menu offers off and every delay, checks the one in use (not the default), and tags the default the code defines.
  it('offers off and every delay, checks the one in use and tags the default', () => {
    const choices = autoClearChoices(20)
    expect(choices.map((c) => c.value)).toEqual([0, 3, 5, 10, 20, 30])
    expect(choices.filter((c) => c.checked).map((c) => c.value)).toEqual([20])
    expect(choices.filter((c) => c.tag).map((c) => [c.value, c.tag])).toEqual([[0, 'à l’installation'], [DEFAULT_AUTO_CLEAR_SECONDS, 'proposée à l’activation']])
    expect(choices.map((c) => c.label).slice(0, 3)).toEqual(['Désactivée', '3 secondes', '5 secondes'])
    setLanguage('es')
    expect(autoClearChoices(0)[0]).toMatchObject({ label: 'Desactivado', checked: true })
  })

  // Guard: the four edges in the order of the board, the one of the bar checked, none while it floats.
  it('offers the four edges, checks the one of the bar, and none while it floats', () => {
    const choices = barEdgeChoices('top')
    expect(choices.map((c) => c.edge)).toEqual(['bottom', 'top', 'left', 'right'])
    expect([...choices.map((c) => c.edge)].sort()).toEqual([...BAR_EDGES].sort())
    expect(choices.filter((c) => c.checked).map((c) => c.label)).toEqual(['En haut'])
    expect(barEdgeChoices(null).filter((c) => c.checked)).toEqual([])
    setLanguage('en')
    expect(barEdgeChoices(null)[2]!.label).toBe('On the left (vertical)')
  })

  // Guard: the positions are in the options of the grip; a choice goes to main and closes them, and a menu opens on the value in use.
  it('is wired: a choice goes to main and closes the menu', () => {
    expect(script).toContain('void api.setBarEdge(edge)\n        closePopover()')
    expect(script).toContain('chooseAutoClear(value)\n        closePopover()')
    expect(script).toContain('void api.share()\n        closePopover()')
    expect(script).toContain('(buttons[focused] ?? current ?? buttons[0])?.focus()')
  })
})

describe('the colours of the bar', () => {
  // Guard: the bar takes the hue of the space on screen in the annotated window: its accent (the pressed buttons, the hint) is the one of that window. The hue
  // goes on the root, where tokens.css works the accent out. Without it the bar keeps the blue the tokens start from on every space.
  it('sets the hue main tells it on the root, cleaned, each time it shows the state', () => {
    const script = readFileSync(join(__dirname, 'page-annotate-command.ts'), 'utf8')
    const render = script.slice(script.indexOf('function render(): void {'), script.indexOf("bar.setAttribute('aria-label'"))
    expect(render).toContain("document.documentElement.style.setProperty('--hue', String(barHue(state.hue)))")
    // The page writes no hue of its own over it, and its rules name roles of the tokens.
    expect(html).not.toMatch(/--hue\s*:/)
    expect(html).toContain('var(--accent)')
    const tokens = readFileSync(join(__dirname, 'tokens.css'), 'utf8')
    expect(tokens).toMatch(/\/\* The tokens that hold the hue[^\n]*\*\/\n:root,/)
  })
})

describe('the layout of the bar', () => {
  // Guard: every button of the bar has one size, a square of the column: the tools, the menus and the actions line up.
  it('gives every button one size', async () => {
    expect(html).toMatch(/\.page-annotate-bar \.page-annotate-group > button \{[^}]*width: var\(--pa-cell\);\s*height: var\(--pa-button-h\);/)
    expect(barMetricVars()['--pa-cell']).toBe('36px')
    expect(barMetricVars()['--pa-button-h']).toBe('36px')
  })

  // Guard: « Terminé » is the one primary button; the chosen tool is a soft ground with a line under it; the handle never takes the look of a choice.
  it('draws « Terminé » as the primary button and the chosen tool with a line under it', async () => {
    expect(html).toMatch(/\.page-annotate-done:hover:not\(:disabled\) \{\s*background: var\(--accent\);\s*color: var\(--on-accent\);/)
    expect(html).toMatch(/button\[aria-pressed='true'\] \{\s*background: var\(--accent-soft\);\s*color: var\(--accent-text\);\s*box-shadow: inset 0 -2px 0 var\(--accent\);/)
    expect(html).not.toMatch(/page-annotate-grip\[aria-pressed/)
  })

  // Guard: the reset of the buttons has no specificity, so that the classes of the bar (the font of the actions, their colour) apply. With the
  // reset at (0,1,1), `.page-annotate-text` and `.page-annotate-danger` lost.
  it('keeps the reset of the buttons below the classes of the bar', async () => {
    expect(html).toContain(':where(.page-annotate-bar) button {')
    expect(html).not.toMatch(/(^|\n)\s*\.page-annotate-bar button \{/)
  })

  // Guard: the column is centred, so that the spare height is shared, not gathered at the foot under Quitter; and `safe`, so that a window shorter than the
  // bar keeps its top in view (a plain `center` put half the overflow above the top, where no scrolling reaches: the grip and the first tools were lost).
  it('centres its groups in the column, and keeps the top in view when the window is shorter', () => {
    expect(html).toMatch(/\.page-annotate-bar \{[^}]*justify-content: safe center/)
    expect(html).toMatch(/\.page-annotate-bar \{[^}]*overflow-y: auto/)
  })
})

describe('the hint of the draw mode', () => {
  // Guard: the mode button says how to reach the page while drawing (Control or Command held), in the title of the button. Without the hint, the
  // hold is not discoverable.
  it('the title of the mode button gives the hold keys in draw mode, and not in pass mode', () => {
    expect(modeButtonTitle('draw')).toBe(`${t('page-annotate.curseur-titre')} (⌥⌘P) · ${t('page-annotate.aide-maintien')}`)
    expect(modeButtonTitle('pass')).toBe(`${t('page-annotate.curseur-actif')} (⌥⌘P)`)
  })
})

describe('the Cursor button of the bar', () => {
  it('gives the pointer back to the drawing when a tool is picked, not when a colour is', () => {
    expect(modeAfterChoice('pass', { tool: 'pen' })).toBe('draw')
    expect(modeAfterChoice('pass', { color: '#e5484d' } as { tool?: unknown })).toBe('pass')
    expect(modeAfterChoice('draw', { tool: 'arrow' })).toBe('draw')
  })
})

describe('the layouts of the bar', () => {
  // Guard: the page lays the bar out with the numbers the window was sized with (shared/annotate-bar.ts): the properties it declares are exactly those, and
  // with the same values. A width changed on one side only would cut the row (or leave it a gap), and nothing else would say.
  it('declares the sizes the window is made for, and nothing else', () => {
    const root = /:root \{([^}]*)\}/.exec(html)?.[1] ?? ''
    expect(Object.fromEntries([...root.matchAll(/(--pa-[a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]))).toEqual(barMetricVars())
  })

  it('uses every size it declares, and no other --pa- size', () => {
    const used = new Set([...html.matchAll(/var\((--pa-[a-z-]+)\)/g)].map((m) => m[1]!))
    const declared = Object.keys(barMetricVars())
    // The column's width, the head's height and the tool width are read by the model; the page sizes its squares with --pa-cell.
    for (const name of used) expect(declared).toContain(name)
    expect(declared.filter((name) => !used.has(name))).toEqual(['--pa-tool-w'])
  })

  it('starts as a column and styles the row', async () => {
    expect(html).toContain('data-layout="column"')
    expect(html).toContain(".page-annotate-bar[data-layout='row'] {")
  })

  // Guard: every button of the bar is in a group, which the row wraps whole and the model counts (shared/annotate-bar.ts rowGroups); the order is the board's.
  it('holds every button of the bar in its groups, in their order', () => {
    const nav = html.slice(html.indexOf('<nav'), html.indexOf('</nav>'))
    expect([...nav.matchAll(/id="(page-annotate-[a-z-]+)"/g)].map((m) => m[1])).toEqual(['page-annotate-bar', 'page-annotate-grip', 'page-annotate-pointing', 'page-annotate-mode', 'page-annotate-tools', 'page-annotate-color', 'page-annotate-undo', 'page-annotate-redo', 'page-annotate-stop', 'page-annotate-note'])
    expect(nav.match(/class="page-annotate-group/g)).toHaveLength(6)
    expect(barMetricVars()['--pa-head-h']).toBe('28px')
  })

  it('never scrolls in the row, and scrolls in the column only when the window is shorter', () => {
    expect(html).toMatch(/\.page-annotate-bar \{[^}]*overflow-y: auto/)
    expect(html).toMatch(/\.page-annotate-bar\[data-layout='row'\] \{[^}]*overflow: hidden/)
  })

  it('rules the groups apart, and gives the note a line of its own in the row', () => {
    expect(html).toMatch(/\[data-layout='column'\] \.page-annotate-group:not\(\.page-annotate-head\) \{[^}]*border-top: 1px solid var\(--line\)/)
    expect(html).toMatch(/\[data-layout='row'\] p \{[^}]*flex: 0 0 100%/)
  })
})

describe('the grip', () => {
  const key = (name: string, modifiers: Partial<{ shiftKey: boolean; metaKey: boolean; ctrlKey: boolean; altKey: boolean }> = {}) => ({ key: name, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, ...modifiers })

  // Guard: the grip is focusable (a button), has a name and a title that says what it does, and opens a menu.
  it('is a button at the head of the bar, named, and offering a menu', () => {
    expect(html).toContain('<button id="page-annotate-grip" type="button" class="page-annotate-grip" aria-haspopup="menu">')
    expect(html.indexOf('id="page-annotate-grip"')).toBeLessThan(html.indexOf('id="page-annotate-mode"'))
    expect(t('page-annotate.deplacer')).not.toBe('')
    expect(t('page-annotate.deplacer-titre')).toContain('options')
    expect(script).toContain("if (end === 'click' && onGrip) openBeside(grip, 'options')")
  })

  // Guard: the menu key and Shift + F10 (the keys of a control's menu) open the positions; Return and Space press the grip, which opens its options.
  it.each([[key('ContextMenu')], [key('F10', { shiftKey: true })]])('opens the menu with %j', (event) => {
    expect(gripKeyAction(event)).toEqual({ kind: 'menu' })
  })

  it.each([[key('Enter')], [key(' ')]])('opens the options with %j', (event) => {
    expect(gripKeyAction(event)).toEqual({ kind: 'options' })
  })

  it('does not open the menu with F10 alone', async () => {
    expect(gripKeyAction(key('F10'))).toBeNull()
  })

  // Guard: an arrow moves a floating bar a step, and with Shift a larger one.
  it.each([
    ['ArrowLeft', 'left'],
    ['ArrowRight', 'right'],
    ['ArrowUp', 'up'],
    ['ArrowDown', 'down']
  ] as const)('moves the bar with %s', (name, direction) => {
    expect(gripKeyAction(key(name))).toEqual({ kind: 'nudge', direction, large: false })
    expect(gripKeyAction(key(name, { shiftKey: true }))).toEqual({ kind: 'nudge', direction, large: true })
  })

  // Guard: a key with Command, Control or Alt is not the grip's (⌘Z and the other shortcuts of the bar keep their meaning), nor are other keys.
  it('leaves the keys with a modifier, and the other keys, alone', () => {
    for (const modifiers of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }]) {
      expect(gripKeyAction(key('ArrowLeft', modifiers))).toBeNull()
      expect(gripKeyAction(key('Enter', modifiers))).toBeNull()
    }
    for (const other of ['a', 'Tab', 'Escape', 'Home', 'constructor', '']) expect(gripKeyAction(key(other))).toBeNull()
  })
})

describe('the drag of the grip', () => {
  const pointer = (screenX: number, screenY: number, modifiers: Partial<{ button: number; ctrlKey: boolean }> = {}) => ({ button: 0, ctrlKey: false, screenX, screenY, ...modifiers })
  function grip(enabled = true) {
    const sent: BarDrag[] = []
    return { sent, drag: gripDrag((message) => sent.push(message), () => enabled) }
  }

  // Guard: a press, moves and a release tell main the phase and where the pointer is on the screen, in that order. Main moves the window with them.
  it('tells main where the pointer is: start, move, end', () => {
    const { sent, drag } = grip()
    expect(drag.down(pointer(100, 200))).toBe(true)
    drag.move(pointer(110, 205))
    drag.move(pointer(150, 260))
    expect(drag.up(pointer(150, 260))).toBe('drop')
    expect(sent).toEqual([
      { phase: 'start', x: 100, y: 200 },
      { phase: 'move', x: 110, y: 205 },
      { phase: 'move', x: 150, y: 260 },
      { phase: 'end', x: 150, y: 260 }
    ])
  })

  it('tells main when the pointer was taken away, and then says nothing more', () => {
    const { sent, drag } = grip()
    drag.down(pointer(1, 2))
    expect(drag.cancel(pointer(3, 4))).toBe(true)
    drag.move(pointer(5, 6))
    expect(drag.up(pointer(7, 8))).toBeNull()
    expect(sent).toEqual([
      { phase: 'start', x: 1, y: 2 },
      { phase: 'cancel', x: 3, y: 4 }
    ])
  })

  // Guard: only the primary button drags, and not with Control held (a right click on a Mac, which opens the menu): else the menu would open under a drag.
  it('is not started by another button, nor by a Control + click', () => {
    const { sent, drag } = grip()
    expect(drag.down(pointer(1, 1, { button: 2 }))).toBe(false)
    expect(drag.down(pointer(1, 1, { button: 1 }))).toBe(false)
    expect(drag.down(pointer(1, 1, { ctrlKey: true }))).toBe(false)
    drag.move(pointer(5, 5))
    expect(drag.up(pointer(5, 5))).toBeNull()
    expect(sent).toEqual([])
  })

  // Guard: a release where the press was is a click (it opens the options); a pointer that left, even to come back, dragged.
  it('tells a click from a drag', () => {
    const { drag } = grip()
    drag.down(pointer(100, 100))
    drag.move(pointer(102, 101))
    expect(drag.up(pointer(102, 101))).toBe('click')
    drag.down(pointer(100, 100))
    drag.move(pointer(160, 100))
    drag.move(pointer(100, 100))
    expect(drag.up(pointer(100, 100))).toBe('drop')
    drag.down(pointer(100, 100))
    expect(drag.up(pointer(104, 100))).toBe('drop')
  })

  // Guard: the grip does nothing while the annotation is off (the bar is then only closing).
  it('is not started while the annotation is off', async () => {
    const { sent, drag } = grip(false)
    expect(drag.down(pointer(1, 1))).toBe(false)
    expect(sent).toEqual([])
  })

  it('says nothing for a pointer that moves without having been pressed on the grip', async () => {
    const { sent, drag } = grip()
    drag.move(pointer(10, 10))
    expect(sent).toEqual([])
  })
})

/** The body of the rule of a selector, as written in the page ('' when there is none). */
const ruleOf = (selector: string): string => {
  const start = html.indexOf(`${selector} {`)
  return start < 0 ? '' : html.slice(start, html.indexOf('}', start))
}

describe('the grip as a handle', () => {
  // Guard: the grip says what it does where the pointer rests on it, in the language of the interface: « Glisser pour déplacer la barre · clic : plus d’options ».
  it('has a tooltip that says to drag it, and that a click gives more options, in both languages', () => {
    expect(t('page-annotate.deplacer-titre')).toBe(frenchSpaces('Glisser pour déplacer la barre · clic : plus d’options'))
    setLanguage('en')
    expect(t('page-annotate.deplacer-titre')).toBe('Drag to move the bar · click: more options')
  })

  // Guard: the handle looks like one: a tinted strip with a hand cursor, which closes while it is dragged, and a hover. Without them the bar is a plain panel again,
  // and where to take it is a mystery (« pas simple de comprendre où ou comment le faire »).
  it('shows a hand over it, a closed hand while it is dragged, and a hover', () => {
    expect(ruleOf('.page-annotate-grip')).toContain('cursor: grab')
    expect(html).toMatch(/\.page-annotate-dragging,\s*\.page-annotate-dragging \* \{\s*cursor: grabbing;/)
    expect(ruleOf('.page-annotate-bar .page-annotate-grip:hover')).toContain('background: var(--accent-soft)')
  })

  it('has dots that take their colour from the tokens, at rest and on the hover', () => {
    expect(ruleOf('.page-annotate-grip')).toContain('color: var(--text-2)')
    expect(ruleOf('.page-annotate-bar .page-annotate-grip:hover')).toContain('color: var(--accent-text)')
  })
})

describe('the menu of the positions, asked from the keyboard', () => {
  // Guard: the menu opens under the control that asked, in the coordinates of the window, whole and never negative (what main accepts).
  it('opens under the control, at a whole, non-negative place', () => {
    expect(menuAnchorUnder({ left: 50.4, bottom: 29.6 })).toEqual({ x: 50, y: 30 })
    expect(menuAnchorUnder({ left: -3, bottom: -1 })).toEqual({ x: 0, y: 0 })
  })
})

describe('the hint of the first use', () => {
  // Guard: the hint is in the page, hidden until the state asks for it, as a group named by its text, with a button « OK ».
  it('is a hidden group outside the bar, titled, with a « Compris » button', () => {
    expect(html).toContain('<div id="page-annotate-hint" class="page-annotate-hint" role="group" aria-labelledby="page-annotate-hint-title" aria-describedby="page-annotate-hint-text" hidden>')
    expect(html).toContain('<button id="page-annotate-hint-ok" type="button" class="page-annotate-hint-ok"></button>')
    expect(html.indexOf('id="page-annotate-hint"')).toBeLessThan(html.indexOf('<nav class="page-annotate-bar"'))
    expect(ruleOf('.page-annotate-hint[hidden]')).toContain('display: none;')
  })

  // Guard: the bubble has a window of its own: that window draws the bubble and not the bar, the bar's window the bar and never the bubble.
  it('is drawn by its own window, where the bar is not', () => {
    expect(annotateView('?lang=fr&view=hint')).toBe('hint')
    expect(annotateView('?lang=fr')).toBe('bar')
    expect(hintShown('hint', { on: true, hint: true })).toBe(true)
    expect(hintShown('bar', { on: true, hint: true })).toBe(false)
    expect(hintShown('hint', { on: true, hint: false })).toBe(false)
    expect(hintShown('hint', { on: false, hint: true })).toBe(false)
    expect(ruleOf("body[data-view='hint'] .page-annotate-bar")).toContain('display: none;')
  })

  it('says to drag the grip, in both languages, with a « Compris »', () => {
    expect(t('page-annotate.astuce-titre')).toBe('Astuce')
    expect(t('page-annotate.astuce')).toBe('Glissez la poignée pour placer la barre où vous voulez.')
    expect(t('page-annotate.astuce-ok')).toBe('Compris')
    setLanguage('en')
    expect(t('page-annotate.astuce-titre')).toBe('Tip')
    expect(t('page-annotate.astuce')).toBe('Drag the grip to put the bar wherever you like.')
    expect(t('page-annotate.astuce-ok')).toBe('Got it')
  })

  // Guard: only Escape alone dismisses it; Escape with a modifier, and every other key, leave it (a letter, Return, a shortcut of the bar are not « OK »).
  it('is dismissed by Escape alone', async () => {
    const key = (name: string, modifiers: Partial<{ shiftKey: boolean; metaKey: boolean; ctrlKey: boolean; altKey: boolean }> = {}) => ({ key: name, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, ...modifiers })
    expect(dismissesHint(key('Escape'))).toBe(true)
    for (const modifiers of [{ shiftKey: true }, { metaKey: true }, { ctrlKey: true }, { altKey: true }]) expect(dismissesHint(key('Escape', modifiers))).toBe(false)
    for (const other of ['Enter', ' ', 'Esc', 'e', 'Tab', 'q']) expect(dismissesHint(key(other)), other).toBe(false)
  })

  // Guard: reduced motion is respected: the bubble has an animation, and the system's wish removes it, as it removes the transitions and the shrink of the buttons.
  it('appears with a short fade, and at once when the system asks for less motion', () => {
    expect(ruleOf('.page-annotate-hint')).toMatch(/animation: page-annotate-hint-in \d+ms/)
    const reduced = /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n      \}\n/.exec(html)?.[0] ?? ''
    expect(reduced).toMatch(/\.page-annotate-hint \{\s*animation: none;/)
    expect(reduced).toMatch(/:where\(\.page-annotate-bar\) button \{\s*transition: none;/)
    expect(reduced).toMatch(/button:active:not\(:disabled\) \{\s*transform: none;/)
  })
})

describe('the elements of the buttons of the bar', () => {
  /** An element that records what it is given, in place of the DOM (no window here). */
  interface Fake {
    name: string
    namespace: string | null
    attributes: Record<string, string>
    children: Fake[]
    className: string
    textContent: string
    setAttribute(name: string, value: string): void
    append(...nodes: Fake[]): void
  }
  const fake = (name: string, namespace: string | null): Fake => ({
    name,
    namespace,
    attributes: {},
    children: [],
    className: '',
    textContent: '',
    setAttribute(key, value) {
      this.attributes[key] = value
    },
    append(...nodes) {
      this.children.push(...nodes)
    }
  })
  const maker = { createElement: (name: string) => fake(name, null), createElementNS: (namespace: string, name: string) => fake(name, namespace) } as unknown as ElementMaker

  it('draws an icon as an SVG element with its path, hidden from the screen reader', () => {
    const svg = strokedIcon(maker, 'M4 4l16 16') as unknown as Fake
    expect([svg.name, svg.namespace]).toEqual(['svg', 'http://www.w3.org/2000/svg'])
    expect(svg.attributes).toEqual({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'aria-hidden': 'true' })
    expect(svg.children.map((child) => [child.name, child.namespace, child.attributes])).toEqual([['path', 'http://www.w3.org/2000/svg', { d: 'M4 4l16 16' }]])
  })

  // A label of the catalogue of texts is text: a « < » in a translation must be read, never parsed.
  it('puts a label in as text, whatever it holds', () => {
    const span = hiddenSpan(maker, 'page-annotate-letter', '<img src=x onerror=alert(1)> ⌥⌘P') as unknown as Fake
    expect(span.name).toBe('span')
    expect(span.className).toBe('page-annotate-letter')
    expect(span.attributes).toEqual({ 'aria-hidden': 'true' })
    expect(span.textContent).toBe('<img src=x onerror=alert(1)> ⌥⌘P')
    expect(span.children).toEqual([])
  })

  it('is how the bar is built: no script of the interface writes markup', async () => {
    const scripts = (readdirSync(__dirname, { recursive: true }) as string[]).filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
    expect(scripts.length).toBeGreaterThan(100)
    const writing = scripts.filter((file) => /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|dangerouslySetInnerHTML|document\.write/.test(readFileSync(join(__dirname, file), 'utf8')))
    expect(writing).toEqual([])
  })
})

describe('the letters of the keys, in the bar', () => {
  it('names the letter of a tool while the keys of one letter act, and not otherwise', () => {
    expect(letterKeysOf('P', true)).toEqual(['P'])
    expect(letterKeysOf('P', false)).toEqual([])
    expect(letterKeysOf(undefined, true)).toEqual([])
  })

  // Guard: a capsule of the tooltip holds one key: « ⌥⌘P » in one would overflow it.
  it('cuts a shortcut in one capsule for each key', async () => {
    expect(keyCapsules('⌥⌘P')).toEqual(['⌥', '⌘', 'P'])
    expect(keyCapsules('Ctrl+Alt+P')).toEqual(['Ctrl', 'Alt', 'P'])
    expect(keyCapsules('⌘Z')).toEqual(['⌘', 'Z'])
  })

  it('names E and X with the two ways to clear while they act, and keeps the keys with ⌘ and ⌥ always', () => {
    expect(clearKeys(true)).toEqual({ page: ['⌥⌘⌫', 'E'], all: ['⇧⌥⌘⌫', 'X'] })
    expect(clearKeys(false)).toEqual({ page: ['⌥⌘⌫'], all: ['⇧⌥⌘⌫'] })
  })

  it('is read from the state the main process sends, for the tools and for the two ways to clear', () => {
    expect(script).toContain('letterKeysOf(pageToolLetter(tool, getLanguage()), state.letterKeys)')
    expect(script).toContain('clearKeys(state.letterKeys)')
  })
})

describe('the column of the bar', () => {
  it('draws « Terminé » as an icon, and writes it in the row', () => {
    expect(html).toMatch(/\[data-layout='column'\] :is\(\.page-annotate-label, \.page-annotate-chevron\) \{\s*display: none;/)
    expect(html).toMatch(/\[data-layout='row'\] \.page-annotate-text svg \{\s*display: none;/)
  })
})

describe('the popovers and the tooltips', () => {
  const script = readFileSync(join(__dirname, 'page-annotate-command.ts'), 'utf8')

  it('is told apart by the address: each popover, the hint, else the bar', () => {
    for (const view of ['hint', 'shapes', 'colors', 'options', 'laser', 'timer'] as const) expect(annotateView(`?lang=fr&view=${view}`)).toBe(view)
    expect(annotateView('?view=other')).toBe('bar')
  })

  // Guard: « Effacer toutes les annotations » clears at once and offers to take it back; the offer gives every page back.
  it('clears every page, then offers to undo it', () => {
    const item = script.slice(script.indexOf("menuItem(t('page-annotate.effacer-tout')"), script.indexOf("'page-annotate-item page-annotate-danger'"))
    expect(item).toContain('clearEverywhere')
    expect(script).toContain("edit('clear-all')\n  cleared = true")
    expect(script).toContain("menuItem(t('page-annotate.annuler'), keyCapsules(historyKeys().undo), restoreEverywhere)")
    expect(script).toContain("edit('restore-all')")
  })

  const press = (key: string, popover: 'shapes' | 'colors' | 'options', modifiers: Partial<{ shiftKey: boolean; metaKey: boolean; ctrlKey: boolean; altKey: boolean }> = {}, letterKeys = true) => {
    const done: unknown[] = []
    const taken = popoverKey({ key, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, ...modifiers }, popover, letterKeys, {
      choose: (next) => done.push(next),
      edit: (command) => done.push(command),
      clearEverywhere: () => done.push('everywhere'),
      close: () => done.push('close')
    })
    return { taken, done }
  }

  // Guard: a popover names keys and has the keyboard, where main hears nothing: without this they do nothing while it is open.
  it('acts on the keys it names, then closes', () => {
    expect(press('2', 'colors').done).toEqual([{ color: '#fdd835' }, 'close'])
    expect(press('r', 'shapes').done).toEqual([{ tool: 'rectangle' }, 'close'])
    expect(press('O', 'shapes').done).toEqual([{ tool: 'ellipse' }, 'close'])
    expect(press('e', 'options').done).toEqual(['clear', 'close'])
    expect(press('Backspace', 'options', { metaKey: true, altKey: true }).done).toEqual(['clear', 'close'])
  })

  // Guard: the letters follow the language of the interface, as the bar names them: L is the diamond in French and the line in English.
  it('takes the letters of the language on screen', () => {
    expect(press('l', 'shapes').done).toEqual([{ tool: 'diamond' }, 'close'])
    expect(press('f', 'shapes').done).toEqual([{ tool: 'arrow' }, 'close'])
    setLanguage('en')
    expect(press('l', 'shapes').done).toEqual([{ tool: 'line' }, 'close'])
    expect(press('f', 'shapes')).toEqual({ taken: false, done: [] })
  })

  it('clears every page from the options with the offer to undo, not by closing them', async () => {
    expect(press('x', 'options')).toEqual({ taken: true, done: ['everywhere'] })
    expect(press('Backspace', 'options', { metaKey: true, altKey: true, shiftKey: true }).done).toEqual(['everywhere'])
    // Elsewhere the key is not named: it does what it does in the page.
    expect(press('x', 'colors').done).toEqual(['clear-all', 'close'])
  })

  it('leaves the popover open for undo, takes no letter while they are off, and leaves the other keys alone', () => {
    expect(press('z', 'colors', { metaKey: true }).done).toEqual(['undo'])
    for (const key of ['2', 'r', 'e', 'x']) expect(press(key, 'options', {}, false), key).toEqual({ taken: false, done: [] })
    for (const key of ['Escape', 'Enter', 'Tab', ' ']) expect(press(key, 'options'), key).toEqual({ taken: false, done: [] })
  })

  it('reads the keys of the system away from macOS', async () => {
    setKeyPlatform('win32')
    expect(press('Backspace', 'options', { ctrlKey: true, altKey: true }).done).toEqual(['clear', 'close'])
  })

  it('is wired to the keyboard of the popover, not while it offers to undo', () => {
    expect(script).toContain("view !== 'bar' && view !== 'hint' && state.on && !cleared && popoverKey(event, view, state.letterKeys, { choose, edit, clearEverywhere, close: closePopover })")
  })

  // Guard: the column hides the chevrons: without a mark, « Formes » reads as the rectangle tool and the colour as a plain button.
  it('marks the buttons that open a menu in the column', async () => {
    expect(ruleOf(".page-annotate-bar[data-layout='column'] .page-annotate-group > button[aria-haspopup='true']::after")).toContain('border-bottom: 5px solid currentColor')
  })

  it('names what they say in the three languages', async () => {
    for (const language of ['fr', 'en', 'es'] as const) {
      setLanguage(language)
      for (const key of ['formes', 'couleur-epaisseur', 'couleur-noir', 'effacer-page', 'termine', 'tout-efface', 'gomme-aide'] as const) expect(t(`page-annotate.${key}`), `${language} ${key}`).not.toBe(`page-annotate.${key}`)
    }
  })
})

describe('the buttons of the edits', () => {
  // The column shows the icons alone: without the name and the title a button says nothing, to a screen reader or under the pointer.
  it('are named by their words, which the row writes beside the icon', () => {
    const made = (name: string) => ({ name, children: [] as unknown[], className: '', textContent: '', attributes: {} as Record<string, string>, setAttribute(key: string, value: string) { this.attributes[key] = value }, append(...nodes: unknown[]) { this.children.push(...nodes) } })
    const maker = { createElement: made, createElementNS: (_: string, name: string) => made(name) } as unknown as ElementMaker
    const button = { ...made('button'), replaceChildren(...nodes: unknown[]) { this.children = nodes } }
    nameEdit(maker, button as unknown as HTMLButtonElement, EDIT_ICON.clear, 'Effacer')
    expect(button.attributes['aria-label']).toBe('Effacer')
    expect((button.children[1] as { textContent: string }).textContent).toBe('Effacer')
  })
})

describe('the notes and the chosen entry of the popovers', () => {
  const read = (name: string): string => readFileSync(new URL(name, import.meta.url), 'utf8')

  it('marks the chosen entry with a check mark, not with the accent', async () => {
    const rules = [...read('./page-annotate-command.html').matchAll(/([^{}]*\.page-annotate-item\[aria-pressed='true'\][^{}]*)\{([^}]*)\}/g)]
    expect(rules.map((rule) => rule[2]).join()).not.toContain('--accent')
    expect(rules.some((rule) => rule[1]!.includes('::after') && rule[2]!.includes('rotate(45deg)'))).toBe(true)
  })
})

describe('the badge of the timer of the bar', () => {
  it('draws the delay as a badge at the bottom right of the grip, in the accent', () => {
    const rule = /\.page-annotate-timer-delay \{([^}]*)\}/.exec(html)?.[1] ?? ''
    expect(rule).toMatch(/position:\s*absolute/)
    // Never past the side of the grip: an overhang widens its scroll box, which the end-to-end check reads as a cut label.
    expect(rule).toMatch(/right:\s*0;/)
    expect(rule).toMatch(/bottom:/)
    expect(rule).toMatch(/background:\s*var\(--accent-soft\)/)
    expect(rule).toMatch(/color:\s*var\(--accent-text\)/)
  })
})

describe('the colour button of the row', () => {
  // Its three marks are wider than the button: the line gives way, not the dot (an oval) nor the turned chevron, whose corner passed the edge.
  it('keeps its dot round and its chevron inside', () => {
    const rule = /\.page-annotate-bar\[data-layout='row'\] #page-annotate-color \.page-annotate-dot-color,\s*\.page-annotate-bar\[data-layout='row'\] #page-annotate-color \.page-annotate-chevron \{([^}]*)\}/.exec(html)?.[1] ?? ''
    expect(rule).toMatch(/flex:\s*none;/)
    expect(html).toMatch(/\[data-layout='row'\] #page-annotate-color \.page-annotate-chevron \{\s*margin-right:\s*2px;/)
  })
})

describe('the menu of the clearings', () => {
  it('says that ⌘Z takes a clearing back, under the two entries', () => {
    const script = readFileSync(join(__dirname, 'page-annotate-command.ts'), 'utf8')
    const all = script.indexOf("menuItem(t('page-annotate.effacer-tout')")
    const note = script.indexOf("menuNote(box, t('page-annotate.effacer-annulable', { keys: historyKeys().undo }))")
    expect(note).toBeGreaterThan(all)
    expect(note).toBeLessThan(script.indexOf('menuItem(autoClearButton(', all))
    for (const language of ['fr', 'en', 'es'] as const) {
      setLanguage(language)
      expect(t('page-annotate.effacer-annulable', { keys: '⌘Z' })).toContain('⌘Z')
    }
    setLanguage('fr')
  })
})
