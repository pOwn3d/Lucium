// A question of Lucium itself (⌘Q, « Tout effacer », the cache of a site), drawn as a dialog of the window instead of the box of the system. The main process writes it and
// keeps the box of the system for the cases where no window can show it; no page ever writes a word of it.

import { cleanClearChoice, type ClearChoice, type ClearSheet } from './clear-all'

/** The question as it is drawn: the words and the buttons, in the order of the box of the system they stand for. */
export interface AskSheetContent {
  /** A stable name for the checks that drive the window (the words change with the language). */
  name: 'quit' | 'clear-all' | 'clear-cache' | 'unsent'
  /** `destroy`: a red tile and a red main button. `question`: the accent. */
  tone: 'question' | 'destroy'
  /** An icon of src/renderer/ui/icons. */
  icon: string
  title: string
  lines: string[]
  /** The lines as a list of bullets rather than paragraphs. */
  bullets: boolean
  buttons: string[]
  cancelId: number
  /** The button that has the focus: Return answers it. */
  defaultId: number
  /** The cancel is the safe answer and the main button: it goes to the right, as « Rester sur la page » does. */
  safeLast?: boolean
  /** The label of the box to tick, when the question has one. */
  check?: string
  /** « Effacer les données de navigation »: a period and boxes to tick, with their quantities. */
  clear?: ClearSheet
}

export interface AskSheetRequest extends AskSheetContent {
  id: string
}

export interface AskSheetAnswer {
  /** The index of the button in `buttons`. */
  response: number
  checked: boolean
  /** What was ticked, on a sheet with `clear` answered by another button than the cancel. */
  choice?: ClearChoice
}

/** What the box of the system was asked with: its paragraphs are separated by a blank line. */
export interface AskBox {
  buttons: string[]
  cancelId?: number
  defaultId?: number
  message: string
  detail?: string
  checkboxLabel?: string
}

export function askSheetOf(box: AskBox, look: Pick<AskSheetContent, 'name' | 'tone' | 'icon' | 'bullets'>): AskSheetContent {
  return {
    ...look,
    title: box.message,
    lines: (box.detail ?? '').split('\n\n').filter((line) => line !== ''),
    buttons: [...box.buttons],
    cancelId: box.cancelId ?? box.buttons.length - 1,
    defaultId: box.defaultId ?? 0,
    ...(box.checkboxLabel ? { check: box.checkboxLabel } : {})
  }
}

/**
 * The answer the interface sent, when it is one the question offers: a button that exists, and a tick only where there is a box. Null otherwise: the
 * interface is not trusted.
 */
export function askSheetAnswer(content: AskSheetContent, response: unknown, checked: unknown, choice?: unknown): AskSheetAnswer | null {
  if (typeof response !== 'number' || !Number.isInteger(response) || response < 0 || response >= content.buttons.length) return null
  const answer = { response, checked: content.check !== undefined && checked === true }
  if (!content.clear || response === content.cancelId) return answer
  const picked = cleanClearChoice(
    choice,
    content.clear.scopes.map((scope) => scope.scope),
    content.clear.scopes.filter((scope) => scope.settingSites !== null).map((scope) => scope.scope)
  )
  return picked && { ...answer, choice: picked }
}

/** The buttons as the foot draws them, left to right: the cancel first, the main one (the first of `buttons`) last; the other way round with `safeLast`. */
export function askSheetOrder(content: Pick<AskSheetContent, 'buttons' | 'cancelId' | 'safeLast'>): number[] {
  const order = [content.cancelId, ...content.buttons.map((_, index) => index).filter((index) => index !== content.cancelId).reverse()]
  return content.safeLast ? order.reverse() : order
}
