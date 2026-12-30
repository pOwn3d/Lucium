import { describe, expect, it } from 'vitest'
import { defaultSettings } from '@shared/model'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { versionWaiting } from './update-mark'

const snapshot = (waiting?: string, privateWindow = false): Pick<UiSnapshot, 'state' | 'private'> =>
  ({ private: privateWindow, state: { settings: { ...defaultSettings(), updateNotices: { version: '', shown: 0, ...(waiting ? { waiting } : {}) } } } }) as unknown as UiSnapshot

describe('the mark of a version that waits', () => {
  it('names the version, and is nowhere when nothing waits or in a private window', () => {
    setLanguage('fr')
    expect(versionWaiting(snapshot('1.1.32'))).toEqual({ said: t('auto-update.lucium-version-est-disponible', { version: '1.1.32' }) })
    expect(versionWaiting(snapshot())).toBeNull()
    expect(versionWaiting(snapshot('1.1.32', true))).toBeNull()
  })
})
