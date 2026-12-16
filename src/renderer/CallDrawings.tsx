// Refonte A03, two drawings that nothing mounts yet: the line « Appel en cours » at the head of the sidebar when the call is in another tab or another
// space, and the row of the call's own commands (microphone, camera, share, hang up) under the call. Both need what Lucium does not do today (knowing
// where a call is from the sidebar, passing these commands to the site): only their drawing is here.

import { t } from '@shared/i18n'
import { Icon } from './ui/Icon'
import './call-drawings.css'

export function CallElsewhereLine({ space, site, onReturn }: { space: string; site: string; onReturn: () => void }) {
  return (
    <div className="call-line" role="status">
      <span className="call-dot" aria-hidden="true" />
      <span className="call-line-text">
        <b>{t('call-window.en-cours')}</b>
        <small>{t('call-window.dans-l-espace', { space, site })}</small>
      </span>
      <button type="button" className="call-return" onClick={onReturn}>
        {t('call-window.revenir')}
      </button>
    </div>
  )
}

export interface CallCommand {
  kind: 'mic' | 'camera' | 'share' | 'hangup'
  /** The microphone or the camera is cut, or the screen is being shared. */
  on?: boolean
}

const LABELS = { mic: 'call-window.micro', camera: 'call-window.camera', share: 'call-window.partager', hangup: 'call-window.raccrocher' } as const
const ICONS = { mic: 'mic', camera: 'video', share: 'screen-share', hangup: 'close' } as const

/** Only the commands the site offers are drawn; hang up is the one coloured button, wider, on the right. */
export function CallControls({ commands, onCommand }: { commands: readonly CallCommand[]; onCommand: (kind: CallCommand['kind']) => void }) {
  return (
    <div className="call-controls" role="group" aria-label={t('call-window.commandes')}>
      {[...commands]
        .sort((a, b) => Number(a.kind === 'hangup') - Number(b.kind === 'hangup'))
        .map(({ kind, on }) => (
          <button key={kind} type="button" className={`call-command${kind === 'hangup' ? ' hangup' : ''}${on ? ' on' : ''}`} aria-label={t(LABELS[kind])} title={t(LABELS[kind])} aria-pressed={kind === 'hangup' ? undefined : on === true} onClick={() => onCommand(kind)}>
            <Icon name={ICONS[kind]} />
          </button>
        ))}
    </div>
  )
}
