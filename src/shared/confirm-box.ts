// The rule of every box that asks before something is lost (erased, deleted, replaced, interrupted): the way out is the default button, so that a
// Return typed by habit, or held down, or meant for another window, leaves things as they are. Pure; the native boxes (main process) take their
// decision from here (the boxes drawn by the interface get the same rule from the shared Dialog).

/** The buttons of a two-choice native box (`dialog.showMessageBox*`), the confirmation first and the way out last, as macOS lays them out. */
export interface ConfirmButtons {
  buttons: [string, string]
  /** The button Return presses. */
  defaultId: number
  /** The button Escape (and a closed sheet) answers. */
  cancelId: number
}

/**
 * The two buttons of a question. When confirming `destroys` something, Cancel is the default button; otherwise the confirmation is (a question
 * whose answer costs nothing, like "Export?", is answered by Return as usual).
 */
export function confirmButtons(confirm: string, cancel: string, destroys: boolean): ConfirmButtons {
  return { buttons: [confirm, cancel], defaultId: destroys ? 1 : 0, cancelId: 1 }
}

/** What a key handler of a drawn box needs of a keyboard event (a DOM `KeyboardEvent` has all of it). */
export interface KeyEventLike {
  key: string
  repeat: boolean
  shiftKey?: boolean
  preventDefault(): void
  stopImmediatePropagation(): void
}
