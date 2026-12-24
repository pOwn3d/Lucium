// Whether the command window of the annotated share shows the passage mode: the system it runs on comes in its address (main/shell/window-share.ts).

import { PLATFORM_FACTS, platformOf } from '@shared/platform'

export function passOfferedFromAddress(search: string): boolean {
  const platform = new URLSearchParams(search).get('platform')
  return platform === null || PLATFORM_FACTS[platformOf(platform)].sharePassThrough
}

/** Hides the controls of the passage mode (the choice of the mode, the switch of its shortcut and what is said about it) on a system that has none. */
export function offerPass(offered: boolean, controls: ReadonlyArray<Pick<HTMLElement, 'hidden'>>): void {
  for (const control of controls) control.hidden = !offered
}
