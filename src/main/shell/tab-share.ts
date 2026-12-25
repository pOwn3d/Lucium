// A tab shared with a call is captured without any sign from the system: the browser marks it (browser-media.ts, `tabShared`). The call ends the
// capture inside its own page and tells nobody, so the mark is taken away by looking, a few seconds apart, whether the page is still captured.

/** How long a capture has to begin once the answer was given. */
export const TAB_SHARE_START_MS = 5_000
export const TAB_SHARE_TICK_MS = 2_000

export function watchTabShare(share: { captured(): boolean; ended(): void }): void {
  const look = (): void => {
    if (share.captured()) setTimeout(look, TAB_SHARE_TICK_MS)
    else share.ended()
  }
  setTimeout(look, TAB_SHARE_START_MS)
}
