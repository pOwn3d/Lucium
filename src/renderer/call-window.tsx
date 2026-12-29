// The surface of the call mini window: its band, above the page of the call (shell/call-window.ts). The language and the accessibility preferences
// are the interface's (the first snapshot); the window comes and goes with the call.

import { mountRoot } from './root'
import { api, useSnapshot } from './api'
import { CallWindowBand } from './CallWindowBand'
import type { CallWindowCommand } from '@shared/call-window'
import './roles.css'
import './call-window.css'
import './call-drawings.css'
import './forced-colors.css'
import { lockDocumentDrops } from './surface'

lockDocumentDrops()

const act = (command: CallWindowCommand): void => api().callWindowAction(command)

/** The band once the snapshot has set the language of the interface: before it, every text would be read in French. */
function CallWindowPage() {
  const snapshot = useSnapshot()
  if (!snapshot) return null
  return <CallWindowBand act={act} />
}

mountRoot(<CallWindowPage />)
