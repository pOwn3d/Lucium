import { describe, expect, it } from 'vitest'
import { offerPass, passOfferedFromAddress } from './window-share-pass-offer'

describe('the passage mode in the command window', () => {
  const parts = () => [{ hidden: false }, { hidden: false }]

  it.each(['win32', 'linux'])('is left out on %s: every control of it is hidden', (platform) => {
    const controls = parts()
    offerPass(passOfferedFromAddress(`?lang=fr&platform=${platform}`), controls)
    expect(controls.map((control) => control.hidden)).toEqual([true, true])
  })

  // An address without the system is the macOS one, as for the other facts of the platform (shared/platform.ts).
  it.each(['?lang=fr&platform=darwin', '?lang=fr'])('is offered on macOS (%s)', (search) => {
    const controls = parts()
    offerPass(passOfferedFromAddress(search), controls)
    expect(controls.map((control) => control.hidden)).toEqual([false, false])
  })
})
