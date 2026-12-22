// Loaded into the main frame of web pages only while « offer my recent files » is on (main/engine/electron-engine-preloads.ts). Every click on a
// file field that would open the system's chooser is held back and handed to the window, which shows its own sheet or has the chooser opened.
// The click is taken whatever the field accepts and whatever files there are: the page can see that its click was cancelled, so that must say
// nothing about the person's files. Left alone: a field that is not in the document, `showPicker()`, `showOpenFilePicker()`, a folder field, a
// frame. The page is given no way to the channel.

import { ipcRenderer } from 'electron'
import { FILE_OFFER } from '../shared/file-offer'

/** The field whose chooser is held back, until the window's answer. */
let held: HTMLInputElement | null = null
// In the bubble phase of the window, after the page's own handlers on the way: a click they cancelled is left alone.
window.addEventListener('click', (event) => {
  // A click that cannot be cancelled opens the system's chooser whatever we do: a sheet on top of it would be a second question.
  if (event.defaultPrevented || !event.cancelable) return
  const field = event.composedPath()[0]
  if (!(field instanceof HTMLInputElement) || field.type !== 'file' || field.disabled || field.webkitdirectory) return
  // As the system's chooser: without a gesture of the user nothing opens, and a hidden page asks nothing.
  if (!navigator.userActivation?.isActive || document.visibilityState !== 'visible') return
  // A field already waits for its answer: it stays the one that gets the file, and this click asks for nothing. A field that left the
  // document can get nothing, so it does not count.
  if (held?.isConnected) return void event.preventDefault()
  try {
    ipcRenderer.send(FILE_OFFER.wanted, field.accept, field.multiple)
  } catch (error) {
    console.warn('[lucium] the recent files could not be asked for, the system chooser opens:', error instanceof Error ? error.message : String(error))
    return
  }
  event.preventDefault()
  held = field
})

const isolated = window as unknown as Record<string, unknown>

/**
 * Opens the chooser of the held field, once: the system's, or the one the main process intercepts to put a file in. `showPicker` and not `click`:
 * the page's own click handlers have run already and must not run twice.
 */
isolated[FILE_OFFER.reopen] = (): boolean => {
  const field = held
  held = null
  if (!field) return false
  try {
    field.showPicker()
  } catch (error) {
    console.warn('[lucium] the chooser of the field could not be opened:', error instanceof Error ? error.message : String(error))
    return false
  }
  return true
}

/** The sheet was closed with nothing chosen: a page that waits for `cancel`, as after the system's chooser, gets one. */
isolated[FILE_OFFER.cancel] = (): void => {
  const field = held
  held = null
  field?.dispatchEvent(new Event('cancel', { bubbles: true }))
}
