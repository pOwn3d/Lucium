import { describe, expect, it } from 'vitest'
import type { SidebarState } from './model'
import { INTERFACE_ACTION_TYPES } from './ipc-dispatch-classes'
import { MAIN_ONLY_ACTION_TYPES } from './ipc-policy'
import { redactForLock } from './lock'
import { createInitialState, parseSavedState, reduce, type Action, type Ctx } from './sidebar'

const ctx: Ctx = { now: 1_000_000, newId: () => 'id' }
const run = (state: SidebarState, action: Action): SidebarState => reduce(state, action, ctx)
const entry = { site: 'intranet.example', fingerprint: 'a', name: 'Ada' }
const kept = (): SidebarState => run(createInitialState(ctx), { type: 'client-certificate/remember', ...entry })

describe('the kept certificates in the state', () => {
  it('are remembered and forgotten by their actions', () => {
    expect(kept().clientCertificates).toEqual([entry])
    expect(run(kept(), { type: 'client-certificate/forget', site: entry.site }).clientCertificates).toEqual([])
  })

  it('are read again from the file, without what is ill-formed', () => {
    const file = { ...kept(), clientCertificates: [entry, { site: 'x' }] }
    expect(parseSavedState(JSON.stringify(file)).clientCertificates).toEqual([entry])
  })

  // A file from elsewhere must not choose the identity this machine presents, nor wipe the choices made here.
  it('are those of this installation after a backup is restored, whatever the file holds', () => {
    const fromFile = run(createInitialState(ctx), { type: 'client-certificate/remember', site: 'evil.example', fingerprint: 'a', name: 'Ada' })
    expect(run(kept(), { type: 'state/restore', state: fromFile }).clientCertificates).toEqual([entry])
  })

  it('are not shown while the application is locked', () => {
    expect(JSON.stringify(redactForLock(kept(), { appLocked: true, lockedSpaces: [] }))).not.toContain(entry.site)
  })

  it('cannot be written by the interface, which may only forget', () => {
    expect(MAIN_ONLY_ACTION_TYPES).toContain('client-certificate/remember')
    expect(INTERFACE_ACTION_TYPES).not.toContain('client-certificate/remember')
    expect(INTERFACE_ACTION_TYPES).toContain('client-certificate/forget')
  })
})
