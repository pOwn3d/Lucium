// The command bar of the page annotation (docs/design/annotation-partage-fenetre.md, section « Annotation directe dans la page »): a bar that stands
// where the user put it (an edge of the page on screen, or a place of its own: « Position de la barre »), in a column or in a row, with the tools (their keys in
// their tooltips), the colour, the edits and the end. The shapes, the colour with the thickness, the looks of the laser and the options of the grip (clearing, automatic clearing, position, share) open in a popover: the same
// document in a small window of its own (`?view=`). It is a window of its own, outside the browser window: sharing the browser window
// does not share it. Its calls go through
// `window.luciumPageAnnotate` (preload) and nothing else. The keys of the page are read by main, not here (shell/page-annotate.ts).

import './styles.css'
import './settings.css'
import './forced-colors.css'
import { t } from '@shared/i18n'
import { languageFromAddress } from './document-language'
import type { BarPopover, LaserStyle, PageAnnotateApi, PageAnnotateState, PageBrush, PageColor, PageEdit, PageNote, PageTool } from '@shared/page-annotate'
import { DEFAULT_BAR_HUE, DEFAULT_LASER_STYLE, DEFAULT_PAGE_BRUSH, PAGE_COLORS, PAGE_SHAPES, isPageShape, barHue } from '@shared/page-annotate'
import { DRAW_WIDTHS, type DrawWidth } from '@shared/window-share-draw'
import { TOOLTIP } from '@shared/ipc'
import type { AutoClear } from '@shared/annotate-auto-clear'
import { lockDocumentDrops } from './surface'
import { annotateView, hintShown, EDIT_ICON, nameEdit, autoClearButton, autoClearChoices, barEdgeChoices, clearKeys, historyKeys, keyCapsules, letterKeysOf, cursorKeys, dismissesHint, gripDrag, gripKeyAction, hiddenSpan, laserChoices, toolPressed, menuAnchorUnder, modeAfterChoice, modeButtonTitle, popoverKey, strokedIcon } from './page-annotate-command-view'

lockDocumentDrops()
// Awaited here: this page asks the main process for what it shows, so nothing sent to it is lost meanwhile.
await languageFromAddress(document.documentElement, location.search)
document.title = t('page-annotate.titre-commande')
const view = annotateView(location.search)
document.body.dataset['view'] = view

const api = (window as unknown as { luciumPageAnnotate: PageAnnotateApi }).luciumPageAnnotate
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T
const bar = $<HTMLElement>('page-annotate-bar')
const grip = $<HTMLButtonElement>('page-annotate-grip')
const hint = $<HTMLDivElement>('page-annotate-hint')
const hintText = $<HTMLSpanElement>('page-annotate-hint-text')
const hintOk = $<HTMLButtonElement>('page-annotate-hint-ok')
const modeButton = $<HTMLButtonElement>('page-annotate-mode')
const toolsBox = $<HTMLDivElement>('page-annotate-tools')
const colorButton = $<HTMLButtonElement>('page-annotate-color')
const undo = $<HTMLButtonElement>('page-annotate-undo')
const redo = $<HTMLButtonElement>('page-annotate-redo')
const note = $<HTMLParagraphElement>('page-annotate-note')
const stop = $<HTMLButtonElement>('page-annotate-stop')

/** The state the main process holds. The window only shows it and asks for changes. */
let state: PageAnnotateState = { on: false, mode: 'draw', brush: DEFAULT_PAGE_BRUSH, note: null, laser: DEFAULT_LASER_STYLE, layout: 'row', hint: false, hue: DEFAULT_BAR_HUE, autoClear: 0, edge: 'top', letterKeys: true }

/** The icons of the tools (24 px grid, thin strokes), and the letter of each shortcut. */
const TOOL_ICON: Record<PageTool, string> = {
  pen: 'M4 20l4-1L19 8l-3-3L5 16z',
  highlighter: 'M4 20h16M7 16l8-8 3 3-8 8H7z',
  rectangle: 'M4 6h16v12H4z',
  diamond: 'M12 3l9 9-9 9-9-9z',
  ellipse: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0',
  arrow: 'M4 12h15m-5-5l5 5-5 5',
  line: 'M4 12h16',
  eraser: 'M4 16l8-10 8 6-6 6H8z',
  laser: 'M5 19l7-7M14 6a2 2 0 1 1 0 4a2 2 0 1 1 0-4',
  pointer: 'M20 12a8 8 0 1 1-16 0a8 8 0 1 1 16 0M12 9v6M9 12h6'
}
/** The letter of each shortcut of a tool. The eraser has none. */
const TOOL_LETTER: Partial<Record<PageTool, string>> = { pen: 'P', highlighter: 'H', rectangle: 'R', diamond: 'D', ellipse: 'O', arrow: 'A', line: 'L', laser: 'K', pointer: 'Q' }

const TOOL_LABEL: Record<PageTool, () => string> = {
  pen: () => t('page-annotate.outil-crayon'),
  highlighter: () => t('page-annotate.outil-surligneur'),
  rectangle: () => t('page-annotate.outil-rectangle'),
  diamond: () => t('page-annotate.outil-losange'),
  ellipse: () => t('page-annotate.outil-ellipse'),
  arrow: () => t('page-annotate.outil-fleche'),
  line: () => t('page-annotate.outil-ligne'),
  eraser: () => t('page-annotate.outil-effacer'),
  laser: () => t('page-annotate.outil-laser'),
  pointer: () => t('page-annotate.outil-pointeur')
}

const COLOR_LABEL: Record<PageColor, () => string> = {
  '#e53935': () => t('page-annotate.couleur-rouge'),
  '#fdd835': () => t('page-annotate.couleur-jaune'),
  '#43a047': () => t('page-annotate.couleur-vert'),
  '#1e88e5': () => t('page-annotate.couleur-bleu'),
  '#ffffff': () => t('page-annotate.couleur-blanc'),
  '#1b1a24': () => t('page-annotate.couleur-noir')
}

const WIDTH_LABEL: Record<DrawWidth, () => string> = {
  2: () => t('page-annotate.epaisseur-fine'),
  5: () => t('page-annotate.epaisseur-moyenne'),
  10: () => t('page-annotate.epaisseur-forte')
}

/** The shape the button of the shapes shows: the last one chosen. */
let lastShape: PageTool = 'rectangle'

const NOTE: Record<NonNullable<PageNote>, () => string> = {
  refused: () => t('page-annotate.note-refusee'),
  shortcut: () => t('page-annotate.note-raccourci'),
  'shortcut-own': () => t('page-annotate.note-raccourci-partage'),
  'shortcut-wayland': () => t('page-annotate.note-raccourci-wayland')
}

/** The brush the window sends: a change keeps the others. The main process checks it against the palette. */
function choose(next: Partial<PageBrush>): void {
  const brush = { ...state.brush, ...next }
  const mode = modeAfterChoice(state.mode, next)
  const backToDraw = mode !== state.mode
  state = { ...state, brush, mode }
  draw()
  void api.setBrush(brush)
  if (backToDraw) void api.setMode(mode)
}

/** The look of the laser: kept by main for the session; the window shows it at once. */
function chooseLaser(style: LaserStyle): void {
  state = { ...state, laser: style }
  render()
  void api.setLaser(style)
}

/** The arrow of the Cursor button: the page takes the pointer. */
const CURSOR_ICON = 'M6 3.5 L6 18.5 L10 14.6 L12.8 20.5 L15.2 19.4 L12.4 13.6 L18 13.6 Z'

/** A choice of the menu of the timer: a delay of the automatic clearing, or off. Main writes it in the settings; the window shows it at once. */
function chooseAutoClear(value: AutoClear): void {
  state = { ...state, autoClear: value }
  void api.setAutoClear(value)
}

function toggleMode(): void {
  const mode = state.mode === 'draw' ? 'pass' : 'draw'
  state = { ...state, mode }
  render()
  void api.setMode(mode)
}

function edit(command: PageEdit): void {
  if (state.on) void api.edit(command)
}

/**
 * The tooltip of a button: its words and its keys, shown by main in a capsule of its own after the pointer rested on it (the window of the bar is only as wide
 * as the bar). The words are kept on the button, so that they are read at the moment they are shown.
 */
function setTip(button: HTMLElement, text: string, keys: string[] = []): void {
  button.dataset['tip'] = text
  button.dataset['keys'] = keys.join(' ')
  // The keys are read as well as shown.
  if (keys.length > 0) button.setAttribute('aria-description', `${text} (${keys.join(' ')})`)
  else button.removeAttribute('aria-description')
}

let tipTimer: ReturnType<typeof setTimeout> | undefined
function hideTip(): void {
  clearTimeout(tipTimer)
  api.showTip(null)
}

function buildTips(): void {
  for (const button of bar.querySelectorAll<HTMLButtonElement>('button')) {
    button.addEventListener('pointerenter', (event) => {
      const at = { x: event.clientX, y: event.clientY }
      clearTimeout(tipTimer)
      tipTimer = setTimeout(() => {
        const text = button.dataset['tip']
        if (text) api.showTip({ text, keys: (button.dataset['keys'] ?? '').split(' ').filter(Boolean), ...at })
      }, TOOLTIP.delayMs)
    })
    button.addEventListener('pointerleave', hideTip)
    button.addEventListener('pointerdown', hideTip)
  }
}

/** The button of a tool: its icon; its name and key are its tooltip. */
function nameTool(button: HTMLButtonElement, tool: PageTool): void {
  setTip(button, TOOL_LABEL[tool](), letterKeysOf(TOOL_LETTER[tool], state.letterKeys))
  button.setAttribute('aria-label', TOOL_LABEL[tool]())
  button.replaceChildren(strokedIcon(document, TOOL_ICON[tool]))
}

function toolButton(tool: PageTool): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'page-annotate-tool'
  button.dataset['value'] = tool
  button.addEventListener('click', () => choose({ tool }))
  return button
}

/** Opens (or closes) a popover beside the button, at its middle. */
function openBeside(button: HTMLElement, popover: BarPopover): void {
  const box = button.getBoundingClientRect()
  void api.openPopover({ popover, x: Math.max(0, Math.round(box.left + box.width / 2)), y: Math.max(0, Math.round(box.top + box.height / 2)) })
}

function popoverButton(button: HTMLElement, popover: BarPopover): void {
  button.setAttribute('aria-haspopup', 'true')
  button.addEventListener('click', () => openBeside(button, popover))
}

function buildTools(): void {
  $('page-annotate-pointing').append(toolButton('pointer'))
  const shapes = document.createElement('button')
  shapes.type = 'button'
  shapes.id = 'page-annotate-shapes'
  shapes.className = 'page-annotate-menu'
  popoverButton(shapes, 'shapes')
  const laser = toolButton('laser')
  // The laser is chosen by its click, and its looks open beside it, by name.
  popoverButton(laser, 'laser')
  toolsBox.append(toolButton('pen'), toolButton('highlighter'), shapes, toolButton('eraser'), laser)
  popoverButton(colorButton, 'colors')
  modeButton.addEventListener('click', toggleMode)
  undo.addEventListener('click', () => edit('undo'))
  redo.addEventListener('click', () => edit('redo'))
  stop.addEventListener('click', () => void api.stop())
}

/** A choice of the popover: it goes to main, and the popover closes (the colour and the thickness stay open, one is often chosen after the other). */
function choiceButton(className: string, label: string, pressed: boolean, pick: () => void): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = className
  button.setAttribute('aria-label', label)
  button.title = label
  button.setAttribute('aria-pressed', String(pressed))
  button.addEventListener('click', pick)
  return button
}

function popoverGroup(box: HTMLElement, title: string, buttons: HTMLElement[]): void {
  const name = document.createElement('b')
  name.textContent = title
  const group = document.createElement('div')
  group.setAttribute('role', 'group')
  group.setAttribute('aria-label', title)
  group.append(...buttons)
  box.append(name, group)
}

function menuItem(label: string, keys: string[], pick: () => void, className = 'page-annotate-item'): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = className
  const words = document.createElement('span')
  words.textContent = label
  button.append(words, ...keys.map((key) => hiddenSpan(document, 'page-annotate-keycap', key)))
  button.addEventListener('click', pick)
  return button
}

const closePopover = (): void => void api.openPopover(null)

/** Every page was just cleared from the options: the popover offers to take it back, instead of asking before. */
let cleared = false

function clearEverywhere(): void {
  edit('clear-all')
  cleared = true
  renderPopover('options')
}

function restoreEverywhere(): void {
  edit('restore-all')
  closePopover()
}

function menuTitle(box: HTMLElement, title: string): void {
  const name = document.createElement('b')
  name.textContent = title
  box.append(name)
}

function menuNote(box: HTMLElement, text: string): void {
  const note = document.createElement('p')
  note.className = 'page-annotate-footnote'
  note.textContent = text
  box.append(note)
}

function renderPopover(kind: BarPopover): void {
  const box = $<HTMLDivElement>('page-annotate-popover')
  box.hidden = false
  document.documentElement.style.setProperty('--hue', String(barHue(state.hue)))
  const focused = [...box.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement)
  box.replaceChildren()
  if (kind === 'shapes') {
    for (const shape of PAGE_SHAPES) {
      const item = menuItem(TOOL_LABEL[shape](), letterKeysOf(TOOL_LETTER[shape], state.letterKeys), () => {
        choose({ tool: shape })
        closePopover()
      })
      item.setAttribute('aria-pressed', String(state.brush.tool === shape))
      item.prepend(strokedIcon(document, TOOL_ICON[shape]))
      box.append(item)
    }
  } else if (kind === 'colors') {
    popoverGroup(box, t('page-annotate.couleur'), PAGE_COLORS.map((color) => {
      const swatch = choiceButton('page-annotate-swatch', COLOR_LABEL[color](), state.brush.color === color, () => choose({ color }))
      swatch.style.background = color
      return swatch
    }))
    popoverGroup(box, t('page-annotate.epaisseur'), DRAW_WIDTHS.map((width) => {
      const button = choiceButton('page-annotate-width', WIDTH_LABEL[width](), state.brush.width === width, () => choose({ width }))
      button.append(hiddenSpan(document, `page-annotate-line page-annotate-line-${width}`))
      return button
    }))
    if (state.letterKeys) {
      const help = document.createElement('p')
      help.textContent = t('page-annotate.couleur-touches')
      box.append(help)
    }
  } else if (kind === 'laser') {
    for (const { style, title, label, dotClass, checked } of laserChoices(state.laser)) {
      const item = menuItem(label, [], () => {
        chooseLaser(style)
        closePopover()
      })
      item.title = title
      item.setAttribute('aria-pressed', String(checked))
      item.prepend(hiddenSpan(document, dotClass))
      box.append(item)
    }
  } else if (kind === 'timer') {
    menuTitle(box, t('page-annotate.minuterie-titre'))
    for (const { value, label, tag, checked } of autoClearChoices(state.autoClear)) {
      const item = menuItem(label, [], () => {
        chooseAutoClear(value)
        closePopover()
      })
      item.setAttribute('aria-pressed', String(checked))
      if (tag) {
        const mark = document.createElement('small')
        mark.className = 'page-annotate-keycap'
        mark.textContent = tag
        item.append(mark)
      }
      box.append(item)
    }
    menuNote(box, t('page-annotate.minuterie-note'))
  } else if (cleared) {
    const done = document.createElement('p')
    done.setAttribute('role', 'status')
    done.textContent = t('page-annotate.tout-efface')
    const back = menuItem(t('page-annotate.annuler'), keyCapsules(historyKeys().undo), restoreEverywhere)
    box.append(done, back)
    back.focus()
    return
  } else {
    const keys = clearKeys(state.letterKeys)
    box.append(
      menuItem(t('page-annotate.effacer-page'), keys.page, () => {
        edit('clear')
        closePopover()
      }),
      menuItem(t('page-annotate.effacer-tout'), keys.all, clearEverywhere, 'page-annotate-item page-annotate-danger')
    )
    menuNote(box, t('page-annotate.effacer-annulable', { keys: historyKeys().undo }))
    box.append(
      menuItem(autoClearButton(state.autoClear).label, [], () => void api.openPopover({ popover: 'timer', x: 0, y: 0 }), 'page-annotate-item page-annotate-separated'),
      menuItem(t('menu.partager'), [], () => {
        void api.share()
        closePopover()
      })
    )
    menuTitle(box, t('page-annotate.position-titre'))
    for (const { edge, label, checked } of barEdgeChoices(state.edge)) {
      const item = menuItem(label, [], () => {
        void api.setBarEdge(edge)
        closePopover()
      })
      item.setAttribute('aria-pressed', String(checked))
      box.append(item)
    }
    menuNote(box, t('page-annotate.position-menu-note'))
  }
  const buttons = box.querySelectorAll('button')
  // A menu with a value in use opens on it.
  const current = kind === 'timer' || kind === 'laser' ? box.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') : null
  ;(buttons[focused] ?? current ?? buttons[0])?.focus()
}

/**
 * The grip at the head of the bar. A press and a drag with the primary button move the bar: this page only tells main where the pointer is on the screen
 * (the bar is a window of its own, which only main can move), and main follows it, shows where it would land near an edge, and keeps the place on the drop.
 * The bar is taken the same way by its own ground, between the buttons. A click on the grip, Return or Space open its options; a right click and the menu
 * key open the menu of the positions; the arrow keys move a floating bar.
 */
function buildGrip(): void {
  grip.setAttribute('aria-label', t('page-annotate.deplacer'))
  grip.setAttribute('aria-haspopup', 'true')
  const drag = gripDrag((message) => api.dragBar(message), () => state.on)
  // Whether the press was on the grip itself: a click on the bare ground of the bar opens nothing.
  let onGrip = false
  const release = (event: PointerEvent): void => {
    document.body.classList.remove('page-annotate-dragging')
    if (bar.hasPointerCapture(event.pointerId)) bar.releasePointerCapture(event.pointerId)
  }
  bar.addEventListener('pointerdown', (event) => {
    const button = (event.target as HTMLElement).closest('button')
    if (button && button !== grip) return
    if (!drag.down(event)) return
    onGrip = button === grip
    bar.setPointerCapture(event.pointerId)
    document.body.classList.add('page-annotate-dragging')
  })
  bar.addEventListener('pointermove', (event) => drag.move(event))
  bar.addEventListener('pointerup', (event) => {
    const end = drag.up(event)
    if (!end) return
    release(event)
    if (end === 'click' && onGrip) openBeside(grip, 'options')
  })
  // The pointer was taken away (the system took it, or the capture was lost): the bar goes back where it was.
  for (const name of ['pointercancel', 'lostpointercapture'] as const) {
    bar.addEventListener(name, (event) => {
      if (drag.cancel(event)) release(event)
    })
  }
  // A click with no pointer behind it (a screen reader's press): the pointer's own clicks are told apart above.
  grip.addEventListener('click', (event) => {
    if (event.detail === 0) openBeside(grip, 'options')
  })
  grip.addEventListener('contextmenu', (event) => {
    event.preventDefault()
    void api.openBarMenu(null)
  })
  grip.addEventListener('keydown', (event) => {
    const action = gripKeyAction(event)
    if (!action) return
    event.preventDefault()
    if (action.kind === 'nudge') void api.nudgeBar(action.direction, action.large)
    else if (action.kind === 'options') openBeside(grip, 'options')
    // Opened from the keyboard, the menu stands under the grip.
    else void api.openBarMenu(menuAnchorUnder(grip.getBoundingClientRect()))
  })
}

/** The first-use hint: « Compris » dismisses it, and so does Escape (the page takes the key, and the annotation does not end with it). Main keeps that it was seen. */
function dismissHint(): void {
  if (!state.hint) return
  state = { ...state, hint: false }
  render()
  void api.dismissHint()
}

function buildHint(): void {
  $('page-annotate-hint-title').textContent = t('page-annotate.astuce-titre')
  hintText.textContent = t('page-annotate.astuce')
  hintOk.textContent = t('page-annotate.astuce-ok')
  hintOk.addEventListener('click', dismissHint)
}

/** The buttons show the choice in use. The tools and the edits are disabled while the annotation is off. */
function render(): void {
  // The layout main sized the window for: a column on a side edge, a row on the top or bottom one (the page's styles do the rest).
  bar.dataset['layout'] = state.layout
  // The accent of the bar is the one of the space on screen in the annotated window: the tokens work it out from the hue set on the root.
  document.documentElement.style.setProperty('--hue', String(barHue(state.hue)))
  for (const button of bar.querySelectorAll<HTMLButtonElement>('button.page-annotate-tool')) {
    button.setAttribute('aria-pressed', String(toolPressed(state.mode, button.dataset['value'] === state.brush.tool)))
    button.disabled = !state.on
    nameTool(button, button.dataset['value'] as PageTool)
    // The eraser says what it takes: a whole stroke. It has no key.
    if (button.dataset['value'] === 'eraser') setTip(button, t('page-annotate.gomme-aide'))
  }
  // The button of the shapes shows the last shape chosen, and is the pressed one while a shape is the tool.
  if (isPageShape(state.brush.tool)) lastShape = state.brush.tool
  const shapes = $<HTMLButtonElement>('page-annotate-shapes')
  shapes.setAttribute('aria-pressed', String(toolPressed(state.mode, isPageShape(state.brush.tool))))
  shapes.setAttribute('aria-label', `${t('page-annotate.formes')} : ${TOOL_LABEL[lastShape]()}`)
  setTip(shapes, t('page-annotate.formes'))
  shapes.replaceChildren(strokedIcon(document, TOOL_ICON[lastShape]), hiddenSpan(document, 'page-annotate-chevron'))
  shapes.disabled = !state.on
  colorButton.setAttribute('aria-label', `${t('page-annotate.couleur-epaisseur')} : ${COLOR_LABEL[state.brush.color]()}`)
  setTip(colorButton, t('page-annotate.couleur-epaisseur'))
  const dot = hiddenSpan(document, 'page-annotate-dot-color')
  dot.style.background = state.brush.color
  colorButton.replaceChildren(dot, hiddenSpan(document, `page-annotate-line page-annotate-line-${state.brush.width}`), hiddenSpan(document, 'page-annotate-chevron'))
  colorButton.disabled = !state.on
  modeButton.setAttribute('aria-pressed', String(state.mode === 'pass'))
  modeButton.disabled = !state.on
  // A tool of its own, pressed while the page gets the pointer: the drawing stays on show, the clicks and the scrolling go to the page.
  setTip(modeButton, t('page-annotate.curseur'), keyCapsules(cursorKeys()))
  // What the capsule has no room for (the hold keys, the way back) is the button's description.
  modeButton.setAttribute('aria-description', modeButtonTitle(state.mode))
  modeButton.setAttribute('aria-label', t('page-annotate.curseur'))
  modeButton.replaceChildren(strokedIcon(document, CURSOR_ICON))
  // The automatic clearing is chosen in the options: while it is on, the grip shows the delay, and says it.
  const clearing = autoClearButton(state.autoClear)
  grip.dataset['on'] = String(clearing.on)
  setTip(grip, t('page-annotate.deplacer-titre'))
  grip.setAttribute('aria-description', clearing.label)
  grip.querySelector('.page-annotate-timer-delay')?.remove()
  if (clearing.text) grip.append(hiddenSpan(document, 'page-annotate-timer-delay', clearing.text))
  undo.disabled = !state.on
  redo.disabled = !state.on
  note.textContent = state.note ? NOTE[state.note]() : ''
  stop.disabled = !state.on
  hint.hidden = !hintShown(view, state)
}

/** The bar, and its first-use hint in its own window. */
function startBar(): void {
  bar.setAttribute('aria-label', t('page-annotate.barre'))
  const history = historyKeys()
  for (const [button, label, key, icon] of [[undo, t('page-annotate.annuler'), history.undo, EDIT_ICON.undo], [redo, t('page-annotate.retablir'), history.redo, EDIT_ICON.redo]] as const) {
    button.setAttribute('aria-label', label)
    setTip(button, label, keyCapsules(key))
    button.replaceChildren(strokedIcon(document, icon))
  }
  nameEdit(document, stop, EDIT_ICON.stop, t('page-annotate.termine'))
  setTip(stop, t('page-annotate.arreter'), ['⎋'])
  buildTools()
  buildGrip()
  buildHint()
  buildTips()
}

const draw = view === 'bar' || view === 'hint' ? render : () => renderPopover(view)
if (view === 'bar' || view === 'hint') startBar()
api.onState((next) => {
  state = next
  draw()
})
document.addEventListener('keydown', (event) => {
  if (view !== 'bar' && view !== 'hint' && dismissesHint(event)) {
    event.preventDefault()
    closePopover()
    return
  }
  if (state.hint && dismissesHint(event)) {
    event.preventDefault()
    dismissHint()
    return
  }
  // The keys a popover names act in it. None while it asks to confirm: the answer is a button.
  // Just after every page was cleared, ⌘Z takes it all back.
  if (cleared && (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    restoreEverywhere()
    return
  }
  if (view !== 'bar' && view !== 'hint' && state.on && !cleared && popoverKey(event, view, state.letterKeys, { choose, edit, clearEverywhere, close: closePopover })) {
    event.preventDefault()
    return
  }
  // ⌘Z and ⇧⌘Z edit the drawing from this window too, as in the view of the window share.
  if (!state.on || !(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== 'z') return
  event.preventDefault()
  edit(event.shiftKey ? 'redo' : 'undo')
})
void api.getState().then((next) => {
  state = next
  draw()
})
if (view === 'bar' || view === 'hint') render()
