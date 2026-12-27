// The profile in the title bar of the Settings window, said once for every page: the rows a profile keeps on its own show the values of the profile of
// the space on screen. Its menu leads to « Profils », on the profile picked, where the values of each one are set.

import { createContext } from 'react'
import { t } from '@shared/i18n'
import { knownProfiles, profileLabel } from '@shared/profiles'
import type { UiSnapshot } from '@shared/ipc'
import { MenuButton } from './ui/MenuButton'

/** A profile picked in the title bar; `turn` grows with each pick, so that the same one picked again counts. */
export interface ProfilePick {
  id: string
  turn: number
}

export const ProfilePickContext = createContext<ProfilePick | null>(null)

const MANAGE = ''

export function ProfileSelector({ state, current, onPick }: { state: UiSnapshot['state']; current: string; onPick: (id: string | null) => void }) {
  const name = profileLabel(state.settings, current)
  return (
    <MenuButton
      className="settings-profile"
      variant="text"
      end
      buttonLabel={t('settings.profile-note', { name })}
      entries={[...knownProfiles(state).map((id) => ({ id: `profile:${id}`, type: 'radio' as const, label: profileLabel(state.settings, id), checked: id === current })), { id: 'separator', type: 'separator' as const }, { id: MANAGE, label: t('settings.profile-note-change') }]}
      onChoose={(id) => onPick(id === MANAGE ? null : id.slice('profile:'.length))}
    >
      {name}
    </MenuButton>
  )
}
