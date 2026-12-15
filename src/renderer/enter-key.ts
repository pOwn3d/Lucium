import type { KeyboardEvent } from 'react'

/**
 * Enter typed in a text field of a group that is not a `<form>` (the sheet around it already is one, and a form inside a form is not valid HTML).
 * It does what the submit button of that group does, and only while that button could be pressed.
 */
export const enterRuns = (ready: boolean, run: () => void) => (event: KeyboardEvent): void => {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing || !(event.target instanceof HTMLInputElement)) return
  event.preventDefault()
  event.stopPropagation()
  if (ready) run()
}
