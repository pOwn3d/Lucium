// A mini window and an application window have no toast: their header says a message for a moment (`LittleState.notice`).

import type { LittleState } from '@shared/ipc'

export const HEADER_NOTICE_MS = 2000

/** Says `message` in the header of the window `find` still finds; `push` sends the state. A later message is not cut short by an earlier one. */
export function showHeaderNotice<W extends { state: LittleState }>(find: () => W | undefined, push: (window: W) => void, message: string, { copied, stays }: { copied?: true | undefined; stays?: true } = {}): void {
  const window = find()
  if (!window) return
  const notice = { text: message, ...(copied ? { copied } : {}) }
  window.state = { ...window.state, notice }
  push(window)
  // « Reading the text… » stays until the result takes its place.
  if (stays) return
  const timer = setTimeout(() => {
    const current = find()
    if (!current || current.state.notice !== notice) return
    const { notice: _gone, ...rest } = current.state
    current.state = rest
    push(current)
  }, HEADER_NOTICE_MS)
  timer.unref?.()
}
